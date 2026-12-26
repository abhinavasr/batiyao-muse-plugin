// Batiyao AI plugin entry point (spec 1.3, developer.batiyao.com/ai-plugins):
// serves MCP over batiyao.plugin.serve and answers each tool from the
// person's muse.ai agent through one Gateway kept while the plugin is on.
import { sha256 } from "@noble/hashes/sha2.js";
import { Gateway, AuthError, GatewayError, TimeoutError } from "./gateway.js";
import { TOOL_DEFS } from "./tool-defs.js";
import { HANDLERS, UserError } from "./tools.js";

const SERVER_INFO = { name: "muse-agent", version: "0.6.2" };
const log = (msg) => console.log(msg);

// The cookie muse.ai last refreshed, in the plugin's own secure storage. It
// belongs to the pasted one it came from (by hash), so a newly pasted cookie
// is always used instead.
function savedSession(pasted) {
  const of = Array.from(sha256(new TextEncoder().encode(String(pasted ?? ""))), (b) => b.toString(16).padStart(2, "0")).join("");
  const store = () => batiyao.plugin.storage;
  return {
    async load() {
      try { const s = JSON.parse(await store().get("session")); return s?.of === of ? s.cookie : null; } catch { return null; }
    },
    async save(cookie) { try { await store().set("session", JSON.stringify({ of, cookie })); } catch { /* kept in memory */ } },
    async clear() { try { await store().delete("session"); } catch { /* nothing kept */ } },
  };
}

let gateway = null;
function gatewayFor(config) {
  const cookie = config?.session;
  if (!gateway || gateway.source !== cookie) {
    gateway?.close();
    gateway = new Gateway({ cookie, log, saved: savedSession(cookie) });
    gateway.source = cookie;
  }
  return gateway;
}

// A device id for chat.stream's node_id, kept across restarts like muse-cli's
// config.json. Falls back to one for this session if storage is unavailable.
let nodeIdPromise = null;
function nodeId() {
  nodeIdPromise ??= (async () => {
    const fresh = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
    try {
      const store = batiyao.plugin.storage;
      const saved = await store.get("node_id");
      if (saved) return saved;
      await store.set("node_id", fresh);
    } catch { /* no storage: use this session's id */ }
    return fresh;
  })();
  return nodeIdPromise;
}

// notifications/progress for this call's token. Each one gives the call
// another 60 s, up to 300 s in all, and the app shows the message. The last
// one is repeated, so a slow sign-in or download doesn't end the call.
const PROGRESS_EVERY_MS = 15_000, CALL_MS = 55_000, LONG_CALL_MS = 285_000;
function progressFor(token, started) {
  if (token === undefined || token === null || typeof batiyao.plugin.notify !== "function") return null;
  let last = "Connecting to Muse";
  const send = (message = last) => {
    last = message;
    try {
      batiyao.plugin.notify({ jsonrpc: "2.0", method: "notifications/progress",
        params: { progressToken: token, progress: Math.round((Date.now() - started) / 100) / 10, message } });
    } catch { /* the app may not take notifications */ }
  };
  const timer = setInterval(() => send(), PROGRESS_EVERY_MS);
  return { send, stop: () => clearInterval(timer) };
}

const textResult = (text, isError = false) => ({ content: [{ type: "text", text }], ...(isError ? { isError: true } : {}) });

async function callTool(name, args, meta) {
  const handler = HANDLERS[name];
  if (!handler) return null;
  const started = Date.now();
  const progress = progressFor(meta?.progressToken, started);
  try {
    const gw = gatewayFor(batiyao.plugin.config);
    // Spec 1.3: files handed to the app; an older app has none.
    const files = typeof batiyao.plugin.files?.open === "function" ? batiyao.plugin.files : null;
    const ctx = {
      progress: progress?.send, longCalls: Boolean(progress), nodeId, files,
      deadline: started + (progress ? LONG_CALL_MS : CALL_MS), // answer before the app gives up
    };
    const out = await handler(gw, args && typeof args === "object" ? args : {}, ctx);
    if (out?.$content) return { content: out.$content, ...(out.$structured ? { structuredContent: out.$structured } : {}) };
    return { content: [{ type: "text", text: JSON.stringify(out, null, 1) }], structuredContent: out };
  } catch (e) {
    if (e instanceof AuthError) gateway = null; // sign in from scratch next time
    if (e instanceof AuthError || e instanceof GatewayError || e instanceof TimeoutError || e instanceof UserError) {
      return textResult(e.message, true);
    }
    log(`muse tool ${name} failed: ${e?.stack ?? e}`);
    return textResult(`Something went wrong talking to Muse: ${e?.message ?? e}`, true);
  } finally {
    progress?.stop();
  }
}

async function handle(message) {
  const { id, method, params } = message;
  if (id === undefined) return null; // notifications need no answer
  const ok = (result) => ({ jsonrpc: "2.0", id, result });
  const fail = (code, msg) => ({ jsonrpc: "2.0", id, error: { code, message: msg } });
  switch (method) {
    case "initialize":
      return ok({ protocolVersion: params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: SERVER_INFO });
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: TOOL_DEFS });
    case "tools/call": {
      const result = await callTool(params?.name, params?.arguments, params?._meta);
      return result ? ok(result) : fail(-32602, `Unknown tool: ${params?.name}`);
    }
    default:
      return fail(-32601, `Method not found: ${method}`);
  }
}

batiyao.plugin.serve(handle);
