// Sending to Muse and waiting for what comes back, as muse-cli's `send`:
// read the newest history seq first, open chat.stream, then poll
// chat.history for a genuine reply (and, for media, for the files that
// arrive as separate events after it). Polling is deliberate; see
// muse-cli docs/PROTOCOL.md.
import { GatewayError, TimeoutError, concatBytes, mediaPath } from "./gateway.js";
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
  // Not the person's own messages: a picture they sent isn't one Muse made.
  for (const e of evs) if (e.event_name !== "message.user") for (const f of eventFiles(e)) if (!files.some((x) => x.path === f.path)) files.push(f);
  return { reply: reply ? messageRow(reply) : null, files, lastSeq: Math.max(baseline, ...evs.map((e) => e.seq ?? 0)) };
}

// Waits until there is a reply (and, with wantFiles, a file and a quiet
// thread), or the time is up. progress(text) keeps a long call alive.
export async function waitFor(gw, { sessionId, baseline, waitMs, wantFiles, made, progress }) {
  const start = Date.now();
  const deadline = start + waitMs;
  // `made` ("image" or "video"): the kind of file the wait is for.
  const enough = (files) => files.some((f) => !made || mediaKind(f) === made);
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
      ? enough(state.files) && Date.now() - quietSince >= TIMING.settle
      : state.reply !== null;
    if (done) return { ...state, finished: true };
    if (Date.now() - lastProgress >= TIMING.progressEvery) {
      lastProgress = Date.now();
      progress?.(state.reply ? "Muse answered; waiting for the files" : "Waiting for Muse");
    }
    await sleep(Math.min(TIMING.poll, Math.max(0, deadline - Date.now())));
  }
  return { ...state, finished: wantFiles ? enough(state.files) : state.reply !== null };
}

// Files Muse made, as answer content. Small pictures and sounds go inline
// as image/audio content. Anything bigger is handed to the app (spec 1.3,
// batiyao.plugin.files) piece by piece as it arrives from Muse, and the
// answer links to it. Without that, files fit in `budget` go inline and the
// rest are listed with a note saying why.
const SMALL_BYTES = 3 * 1024 * 1024;
const HANDOFF = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/quicktime", "video/webm",
  "audio/mpeg", "audio/mp4", "audio/aac", "audio/wav", "audio/ogg", "application/pdf", "text/plain"]);
const HANDOFF_CALL_FILES = 10;
// Everything comes over the WebSocket, and Batiyao closes it past
// plugin_ws_receive_max_bytes_per_call (50 MB) in one tools/call: that, not
// the 100 MB file limit, is what bounds a file. The rest is for the chat.
export const RECEIVE_MAX = 46 * 1024 * 1024;
class TooBig extends Error {}

export async function filesAsContent(gw, files, { budget = MAX_INLINE_BYTES, appFiles = null, longCall = false, deadline = 0, progress } = {}) {
  const content = [], skipped = [];
  let handed = 0, left = RECEIVE_MAX;
  const skip = (f, reason, bytes) => skipped.push({ path: f.path, kind: kindWord(f), reason, ...(bytes ? { bytes } : {}) });
  // One file from Muse, at most `max` bytes, in pieces.
  const fetchFile = async (path, max, onChunk) => {
    const timeout = Math.min(longCall ? 240_000 : 50_000, deadline ? deadline - Date.now() : Infinity);
    if (timeout < 1000) throw new TimeoutError("No time left to fetch the file.");
    let got = 0;
    await gw.downloadFile(path, timeout, { longCall, sink: (chunk) => {
      got += chunk.length;
      left -= chunk.length;
      if (got > max) throw new TooBig();
      onChunk(chunk);
    } });
  };
  for (const f of files) {
    const name = nameOf(f.path);
    const guess = sniffMime(new Uint8Array(0), name, f.mime);
    const smallKind = guess.startsWith("image/") || guess.startsWith("audio/");
    if (f.bytes && f.bytes > left) { skip(f, "too_big", f.bytes); continue; }
    if (left <= 0) { skip(f, "unavailable"); continue; }
    progress?.(`Bringing the ${kindWord(f)} over from Muse`);
    try {
      if (appFiles && HANDOFF.has(guess) && handed < HANDOFF_CALL_FILES && !(smallKind && f.bytes && f.bytes <= SMALL_BYTES)) {
        const link = await handOver(appFiles, name, f.mime, (onChunk) => fetchFile(f.path, left, onChunk));
        if (link) { handed++; content.push(link); continue; }
        // the app wouldn't take it: inline below, if it fits
      }
      const max = Math.min(budget, left);
      if (f.bytes && f.bytes > max) { skip(f, "too_big", f.bytes); continue; }
      const parts = [];
      await fetchFile(f.path, max, (c) => parts.push(c));
      const bytes = concatBytes(parts);
      budget -= bytes.length;
      const mimeType = sniffMime(bytes, name, f.mime);
      const data = toBase64(bytes);
      content.push(mimeType.startsWith("image/") ? { type: "image", data, mimeType }
        : mimeType.startsWith("audio/") ? { type: "audio", data, mimeType }
        : { type: "resource", resource: { uri: f.path, mimeType, blob: data } });
    } catch (e) {
      if (e instanceof TooBig) skip(f, "too_big", f.bytes); else skip(f, "unavailable");
    }
  }
  return { content, skipped, note: skippedNote(skipped) };
}

// Streams one file into a file the app keeps, and returns the link to it, or
// null when the app refused it. Throws what the download throws. The kind is
// read from the first bytes, because the app checks them.
async function handOver(appFiles, name, mime, download) {
  let opened = null, mimeType, writes = Promise.resolve(), refused = null;
  const abort = async () => { try { await (await opened)?.abort(); } catch { /* already gone */ } };
  const onChunk = (chunk) => {
    if (!opened) {
      mimeType = sniffMime(chunk, name, mime);
      opened = Promise.resolve(appFiles.open({ mimeType, name }));
      opened.catch(() => {}); // seen by the first write
    }
    writes = writes.then(async () => { if (!refused) await (await opened).write(chunk.slice()); }).catch((e) => { refused ??= e; });
  };
  try { await download(onChunk); } catch (e) { await writes; await abort(); throw e; }
  await writes;
  if (!opened) return null;
  if (refused) { await abort(); return null; }
  try { return { type: "resource_link", uri: await (await opened).close(), mimeType, name }; } catch { return null; }
}

function nameOf(path) {
  const last = path.split("?")[0].split("/").pop() || "file";
  try { return decodeURIComponent(last); } catch { return last; }
}

// "image", "video", "audio" or "application"..., from the file's type or name.
export function mediaKind(f) {
  return (f.mime || sniffMime(new Uint8Array(0), f.path.split("?")[0], undefined)).split("/")[0];
}
const kindWord = (f) => ({ image: "picture", video: "video", audio: "sound" })[mediaKind(f)] ?? "file";

// One plain sentence per file Batiyao couldn't be given, for the phone's AI
// to pass on. muse.ai has no public link to a file, so it points to the app.
function skippedNote(skipped) {
  if (!skipped.length) return undefined;
  return skipped.map((s) => s.reason === "too_big"
    ? `The ${s.kind} is ${s.bytes ? `${(s.bytes / 1048576).toFixed(1)} MB, ` : ""}more than Batiyao can bring in here; open it in the Muse app or at muse.ai, where it's in your chat and files.`
    : `The ${s.kind} couldn't be fetched from Muse just now; open it in the Muse app or at muse.ai, or try get_reply again.`).join(" ");
}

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
