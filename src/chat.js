// Sending to Muse and waiting for what comes back, as muse-cli's `send`:
// read the newest history seq first, open chat.stream, then poll
// chat.history for a genuine reply (and, for media, for the files that
// arrive as separate events after it). Polling is deliberate; see
// muse-cli docs/PROTOCOL.md.
import { GatewayError, TimeoutError, mediaPath } from "./gateway.js";
import { UserError, eventFiles, fromBase64, messageRow, sniffMime, toBase64 } from "./format.js";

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

// `attachments` are chat.stream items from attachment(); like muse.ai's web
// app, they go before the text.
export async function sendText(gw, { text, sessionId, replyTo, nodeId, attachments = [] }) {
  const baseline = await newestSeq(gw, sessionId); // never send without it
  const body = { items: [...attachments, { type: "text", text }], node_id: nodeId, capabilities: {}, ...scopeOf(sessionId) };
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
// Files Muse made, as answer content. Small pictures and sounds go inline
// as image/audio content. Anything bigger is handed to the app (spec 1.3,
// batiyao.plugin.files) piece by piece as it arrives from Muse, and the
// answer links to it. Without that, files fit in `budget` go inline and the
// rest are listed with a note saying why.
const SMALL_BYTES = 3 * 1024 * 1024;
const HANDOFF = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/quicktime", "video/webm",
  "audio/mpeg", "audio/mp4", "audio/aac", "audio/wav", "audio/ogg", "application/pdf", "text/plain"]);
const HANDOFF_FILE_MAX = 100 * 1024 * 1024, HANDOFF_CALL_MAX = 200 * 1024 * 1024, HANDOFF_COUNT_MAX = 10;

export async function filesAsContent(gw, files, { budget = MAX_INLINE_BYTES, appFiles = null, longCall = false } = {}) {
  const content = [], skipped = [];
  let handed = 0, handedBytes = 0;
  const skip = (f, reason, bytes) => skipped.push({ path: f.path, kind: kindWord(f), reason, ...(bytes ? { bytes } : {}) });
  for (const f of files) {
    const name = decodeURIComponent(f.path.split("?")[0].split("/").pop() || "file");
    const guess = sniffMime(new Uint8Array(0), name, f.mime);
    const smallKind = guess.startsWith("image/") || guess.startsWith("audio/");
    const canHand = appFiles && HANDOFF.has(guess) && handed < HANDOFF_COUNT_MAX
      && !(f.bytes > HANDOFF_FILE_MAX) && !(f.bytes && handedBytes + f.bytes > HANDOFF_CALL_MAX);
    if (canHand && !(smallKind && f.bytes && f.bytes <= SMALL_BYTES)) {
      const got = await handOver(gw, appFiles, f.path, guess, name, longCall);
      if (got.uri) {
        handed++; handedBytes += got.bytes;
        content.push({ type: "resource_link", uri: got.uri, mimeType: guess, name });
        continue;
      }
      if (got.bytes === undefined) { skip(f, "unavailable"); continue; }
      // refused by the app (a limit, or a kind it wouldn't take): fall back below
    }
    if (f.bytes && f.bytes > budget) { skip(f, "too_big", f.bytes); continue; }
    let bytes;
    try { bytes = await gw.downloadFile(f.path); } catch { skip(f, "unavailable"); continue; }
    if (bytes.length > budget) { skip(f, "too_big", bytes.length); continue; }
    budget -= bytes.length;
    const mimeType = sniffMime(bytes, name, f.mime);
    const data = toBase64(bytes);
    content.push(mimeType.startsWith("image/") ? { type: "image", data, mimeType }
      : mimeType.startsWith("audio/") ? { type: "audio", data, mimeType }
      : { type: "resource", resource: { uri: f.path, mimeType, blob: data } });
  }
  return { content, skipped, note: skippedNote(skipped) };
}

// Streams one file from Muse into a file the app keeps. { uri, bytes } when
// handed over; { bytes } when the app refused it; {} when Muse didn't send it.
async function handOver(gw, appFiles, path, mimeType, name, longCall) {
  let file;
  try { file = await appFiles.open({ mimeType, name }); } catch { return { bytes: 0 }; }
  let written = 0, writes = Promise.resolve(), refused = null;
  const sink = (chunk) => {
    const piece = chunk.slice(); // the tunnel reuses nothing, but the app may keep it
    written += piece.length;
    writes = writes.then(() => (refused ? undefined : file.write(piece))).catch((e) => { refused ??= e; });
  };
  try {
    await gw.downloadFile(path, longCall ? 240_000 : 50_000, { sink, longCall });
    await writes;
  } catch {
    await writes;
    try { await file.abort(); } catch { /* already gone */ }
    return {};
  }
  if (refused) { try { await file.abort(); } catch { /* already gone */ } return { bytes: written }; }
  try { return { uri: await file.close(), bytes: written }; } catch { return { bytes: written }; }
}

function kindWord(f) {
  const t = f.mime || sniffMime(new Uint8Array(0), f.path.split("?")[0], undefined);
  return t.startsWith("image/") ? "picture" : t.startsWith("video/") ? "video" : t.startsWith("audio/") ? "sound" : "file";
}

// One plain sentence per file Batiyao couldn't be given, for the phone's AI
// to pass on. muse.ai has no public link to a file, so it points to the app.
function skippedNote(skipped) {
  if (!skipped.length) return undefined;
  return skipped.map((s) => s.reason === "too_big"
    ? `The ${s.kind} is ${(s.bytes / 1048576).toFixed(1)} MB, more than Batiyao can bring in here; open it in the Muse app or at muse.ai, where it's in your chat and files.`
    : `The ${s.kind} couldn't be fetched from Muse just now; open it in the Muse app or at muse.ai, or try get_reply again.`).join(" ");
}

// The text a transform sends: the request plus the source file's address in
// the agent's own workspace, where Muse can open it.
// A file for Muse, as a chat.stream item shaped as muse.ai's web app sends
// attachments:
// - from the phone (base64): a picture as {type:"image"}, anything else as
//   {type:"file"}, inline. The web app sends files under 10 MB inline and
//   writes bigger ones to the workspace first; Batiyao's phone files are at
//   most 8 MB, so inline always fits.
// - already in Muse (a sandbox://workspace/... path): {type:"file_ref"}.
// `kind` is "image", "video" or "any": what this tool needs.
export const MAX_ATTACH_BYTES = 10 * 1024 * 1024 - 1;
const WORD = { image: "picture", video: "video", any: "file" };

export function attachment({ data, path, filename, mimeType }, kind, field) {
  // Both: the file the person just attached wins (a model may also guess an id).
  if (data) {
    const { bytes, declared } = fromBase64(data);
    if (bytes.length > MAX_ATTACH_BYTES) throw new UserError(`That ${WORD[kind]} is over 10 MB; send a smaller one.`);
    const name = safeName(filename, bytes, declared ?? mimeType);
    const mime = sniffMime(bytes, name, declared ?? mimeType);
    checkKind(mime, kind, name);
    const isImage = mime.startsWith("image/");
    return { type: isImage ? "image" : "file", mime_type: mime, data_base64: toBase64(bytes), filename: name };
  }
  if (path) {
    let rel;
    try { rel = mediaPath(path).slice("/media/raw/".length).split("/").map(decodeURIComponent).join("/"); }
    catch { rel = null; }
    if (!rel || !rel.startsWith("workspace/")) {
      throw new UserError(`That isn't a file in Muse: ${path}. Use a sandbox://workspace/... path from read_chat_history or a make_ tool.`);
    }
    const name = rel.split("/").pop();
    const mime = sniffMime(new Uint8Array(0), name, mimeType);
    checkKind(mime, kind, name);
    return { type: "file_ref", mime_type: mime, path: rel, filename: name };
  }
  throw new UserError(kind === "any" ? "No file given." : `Send the ${WORD[kind]} (as ${field}) or give its path in Muse.`);
}

function checkKind(mime, kind, name) {
  if (kind === "any" || mime === "application/octet-stream") return;
  if (!mime.startsWith(`${kind}/`)) throw new UserError(`${name} isn't a ${WORD[kind]} (it's ${mime}).`);
}

// The web app's own rule for upload names: letters, digits, . _ - only.
function safeName(filename, bytes, mime) {
  const given = typeof filename === "string" ? filename.split(/[\\/]/).pop().trim() : "";
  const cleaned = given.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100);
  if (cleaned && cleaned.includes(".")) return cleaned;
  const type = sniffMime(bytes, "", mime);
  const ext = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/heic": "heic",
    "image/avif": "avif", "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" }[type] ?? "bin";
  return `${cleaned || (type.split("/")[0] === "application" ? "file" : type.split("/")[0])}.${ext}`;
}
