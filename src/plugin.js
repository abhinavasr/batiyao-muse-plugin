// Batiyao AI plugin entry point (spec 1.1, developer.batiyao.com/ai-plugins):
// serves MCP over batiyao.plugin.serve and answers each tool from the
// person's muse.ai agent through one Gateway kept while the plugin is on.
import { Gateway, AuthError, GatewayError, TimeoutError } from "./gateway.js";
import { TOOL_DEFS } from "./tool-defs.js";
import { HANDLERS, UserError } from "./tools.js";

const SERVER_INFO = { name: "muse-agent", version: "0.4.0" };
const log = (msg) => console.log(msg);

let gateway = null;
function gatewayFor(config) {
  const cookie = config?.session;
  if (!gateway || gateway.source !== cookie) {
    gateway?.close();
    gateway = new Gateway({ cookie, log });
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

// notifications/progress for this call's token; each one gives the call
// more time (spec 1.1), and the app shows the message.
function progressFor(token) {
  if (token === undefined || typeof batiyao.plugin.notify !== "function") return null;
  return (message, progress) => {
    try {
      batiyao.plugin.notify({ jsonrpc: "2.0", method: "notifications/progress", params: { progressToken: token, progress, message } });
    } catch { /* the app may not take notifications */ }
  };
}

const textResult = (text, isError = false) => ({ content: [{ type: "text", text }], ...(isError ? { isError: true } : {}) });

async function callTool(name, args, meta) {
  const handler = HANDLERS[name];
  if (!handler) return null;
  try {
    const gw = gatewayFor(batiyao.plugin.config);
    const progress = progressFor(meta?.progressToken);
    // Spec 1.3: files handed to the app; an older app has none.
    const files = typeof batiyao.plugin.files?.open === "function" ? batiyao.plugin.files : null;
    const ctx = { progress, longCalls: Boolean(progress), nodeId, files };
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
