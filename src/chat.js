// Sending to Muse and waiting for what comes back, as muse-cli's `send`:
// read the newest history seq first, open chat.stream, then poll
// chat.history for a genuine reply (and, for media, for the files that
// arrive as separate events after it). Polling is deliberate; see
// muse-cli docs/PROTOCOL.md.
import { GatewayError, TimeoutError, mediaPath } from "./gateway.js";
import { UserError, eventFiles, messageRow, sniffMime, toBase64 } from "./format.js";

// Media arrives ~20 s after the text, so a media wait ends only once the
// chat has been quiet for `settle`. Exported so tests can shorten them.
export const TIMING = { poll: 1500, settle: 15_000, progressEvery: 10_000 };
const MAX_INLINE_BYTES = 11 * 1024 * 1024;
const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A genuine assistant reply: not a proactive push (which quotes itself),
// has text, and is finished (a reply still being written has no status).
export function isReply(ev, baseline) {
  if (ev.event_name !== "message.assistant" || (ev.seq ?? 0) <= baseline) return false;
  const p = obj(ev.payload);
  const target = ev.reply_to_message_id || p.reply_to_message_id;
  const mid = p.message_id || ev.message_id;
  if (target && target === mid) return false;
  if (!(p.display_text || p.content)) return false;
  return Boolean(p.status);
}

const scopeOf = (sessionId) => (sessionId ? { session_id: sessionId } : {});

async function history(gw, sessionId, limit) {
  const d = await gw.callJson("chat.history", { body: { limit, ...scopeOf(sessionId) } });
  return (d.chat_events ?? []).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
}

export async function newestSeq(gw, sessionId) {
  const evs = await history(gw, sessionId, 1);
  return Math.max(0, ...evs.map((e) => e.seq ?? 0));
}

export async function sendText(gw, { text, sessionId, replyTo, nodeId }) {
  const baseline = await newestSeq(gw, sessionId); // never send without it
  const body = { items: [{ type: "text", text }], node_id: nodeId, capabilities: {}, ...scopeOf(sessionId) };
  if (replyTo) body.in_reply_to = replyTo;
  await gw.request("chat.stream", { body, untilHeaders: true, timeoutMs: 30_000 });
  return baseline;
}

// What has come back since `baseline`: the first genuine reply, every file,
// and the newest seq. Errors from one poll are retried by the caller.
export async function since(gw, sessionId, baseline, limit = 20) {
  const evs = (await history(gw, sessionId, limit)).filter((e) => (e.seq ?? 0) > baseline);
  const reply = evs.find((e) => isReply(e, baseline));
  const files = [];
  for (const e of evs) for (const f of eventFiles(e)) if (!files.some((x) => x.path === f.path)) files.push(f);
  return { reply: reply ? messageRow(reply) : null, files, lastSeq: Math.max(baseline, ...evs.map((e) => e.seq ?? 0)) };
}

// Waits until there is a reply (and, with wantFiles, a file and a quiet
// thread), or the time is up. progress(text) keeps a long call alive.
export async function waitFor(gw, { sessionId, baseline, waitMs, wantFiles, progress }) {
  const start = Date.now();
  const deadline = start + waitMs;
  let state = { reply: null, files: [], lastSeq: baseline };
  let quietSince = Date.now(), lastProgress = start;
  while (Date.now() < deadline) {
    try {
      const next = await since(gw, sessionId, baseline);
      if (next.lastSeq > state.lastSeq) quietSince = Date.now();
      state = next;
    } catch (e) {
      if (!(e instanceof GatewayError || e instanceof TimeoutError)) throw e;
    }
    const done = wantFiles
      ? state.files.length > 0 && Date.now() - quietSince >= TIMING.settle
      : state.reply !== null;
    if (done) return { ...state, finished: true };
    if (Date.now() - lastProgress >= TIMING.progressEvery) {
      lastProgress = Date.now();
      progress?.(state.reply ? "Muse answered; waiting for the files" : "Waiting for Muse", Math.round((Date.now() - start) / 1000));
    }
    await sleep(Math.min(TIMING.poll, Math.max(0, deadline - Date.now())));
  }
  return { ...state, finished: wantFiles ? state.files.length > 0 : state.reply !== null };
}

// Downloads files and turns them into MCP content: images and sounds as
// such, anything else (video) as an embedded resource. Stays under the
// answer limit; files that don't fit are listed by path instead.
export async function filesAsContent(gw, files, budget = MAX_INLINE_BYTES) {
  const content = [], skipped = [];
  for (const f of files) {
    if (f.bytes && f.bytes > budget) { skipped.push(f.path); continue; }
    let bytes;
    try { bytes = await gw.downloadFile(f.path); } catch { skipped.push(f.path); continue; }
    if (bytes.length > budget) { skipped.push(f.path); continue; }
    budget -= bytes.length;
    const name = decodeURIComponent(f.path.split("/").pop() || "file");
    const mimeType = sniffMime(bytes, name, f.mime);
    const data = toBase64(bytes);
    content.push(mimeType.startsWith("image/") ? { type: "image", data, mimeType }
      : mimeType.startsWith("audio/") ? { type: "audio", data, mimeType }
      : { type: "resource", resource: { uri: f.path, mimeType, blob: data } });
  }
  return { content, skipped };
}

// The text a transform sends: the request plus the source file's address in
// the agent's own workspace, where Muse can open it.
export function withSource(instruction, path, kind) {
  try { mediaPath(path); } catch {
    throw new UserError(`That isn't a file in Muse: ${path}. Use a sandbox://workspace/... path from read_chat_history or a make_ tool.`);
  }
  const address = path.startsWith("sandbox://") ? path : `sandbox://${mediaPath(path).slice("/media/raw/".length)}`;
  return `${instruction}\n\nThe ${kind} to use is in your workspace: ${address}`;
}
