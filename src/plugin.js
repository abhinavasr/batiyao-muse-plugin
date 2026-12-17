// Batiyao AI plugin entry point (spec 1.1, developer.batiyao.com/ai-plugins):
// serves MCP over batiyao.plugin.serve and answers each tool from the
// person's muse.ai agent through one Gateway kept while the plugin is on.
import { Gateway, AuthError, GatewayError, TimeoutError } from "./gateway.js";
import { TOOL_DEFS } from "./tool-defs.js";
import { HANDLERS, UserError } from "./tools.js";

const SERVER_INFO = { name: "muse-agent", version: "0.1.0" };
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

const textResult = (text, isError = false) => ({ content: [{ type: "text", text }], ...(isError ? { isError: true } : {}) });

async function callTool(name, args) {
  const handler = HANDLERS[name];
  if (!handler) return null;
  try {
    const gw = gatewayFor(batiyao.plugin.config);
    const out = await handler(gw, args && typeof args === "object" ? args : {});
    if (out?.$content) return { content: out.$content };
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
      const result = await callTool(params?.name, params?.arguments);
      return result ? ok(result) : fail(-32602, `Unknown tool: ${params?.name}`);
    }
    default:
      return fail(-32601, `Method not found: ${method}`);
  }
}

batiyao.plugin.serve(handle);
