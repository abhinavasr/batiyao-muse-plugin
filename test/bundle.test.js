// Runs the built dist/plugin.js in a vm sandbox that has only what spec 1.1
// gives a plugin (no eval, crypto.getRandomValues only), against the fake
// gateway, and talks MCP to it. Run `npm run build` first.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fakeMuse } from "./fake-muse.js";

function load(config, fake) {
  let handler = null;
  const sandbox = {
    batiyao: { plugin: { serve: (h) => { handler = h; }, config: Object.freeze(config) } },
    fetch: fake.fetch, WebSocket: fake.WebSocket,
    TextEncoder, TextDecoder, URL, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask,
    crypto: { getRandomValues: (a) => crypto.getRandomValues(a) },
    console: { log: () => {} },
  };
  vm.createContext(sandbox, { codeGeneration: { strings: false, wasm: true } });
  vm.runInContext(readFileSync(new URL("../dist/plugin.js", import.meta.url), "utf8"), sandbox);
  let id = 1;
  return (method, params) => handler({ jsonrpc: "2.0", id: id++, method, params });
}

test("the bundle serves MCP and answers a tool from the fake gateway", async () => {
  const fake = fakeMuse({ routes: { "GET /api/feed": () => [200, { days: [{ local_date: "2026-12-17", editions: [{ kind: "morning", units: [{ unit_id: "u1", title: "Rain today" }] }] }] }] } });
  const send = load({ session: "hatch_sess=good" }, fake);
  const init = await send("initialize", { protocolVersion: "2025-11-25", capabilities: {} });
  assert.equal(init.result.protocolVersion, "2025-11-25");
  const list = await send("tools/list", {});
  assert.equal(list.result.tools.length, 17);
  const call = await send("tools/call", { name: "list_feed", arguments: { limit: 5 } });
  assert.deepEqual(JSON.parse(JSON.stringify(call.result.structuredContent)), { stories: [{ unit_id: "u1", title: "Rain today", date: "2026-12-17", edition: "morning" }] });
  assert.equal(fake.log.requests[0].path, "/api/feed?limit=5");
});

test("the bundle answers a refused login with isError", async () => {
  const send = load({ session: "bad" }, fakeMuse());
  const call = await send("tools/call", { name: "list_goals", arguments: {} });
  assert.equal(call.result.isError, true);
  assert.match(call.result.content[0].text, /session cookie/);
});
