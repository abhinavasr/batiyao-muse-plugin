// Runs the built dist/plugin.js in a vm sandbox that has only what spec 1.1
// gives a plugin (no eval, crypto.getRandomValues only), against the fake
// gateway, and talks MCP to it. Run `npm run build` first.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fakeMuse } from "./fake-muse.js";

function load(config, fake, plugin = {}) {
  let handler = null;
  const sandbox = {
    batiyao: { plugin: { serve: (h) => { handler = h; }, config: Object.freeze(config), ...plugin } },
    fetch: fake.fetch, WebSocket: fake.WebSocket,
    // exactly the globals spec 1.1 lists, nothing more
    TextEncoder, TextDecoder, URL, setTimeout, clearTimeout, setInterval, clearInterval, AbortController, WebAssembly,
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
  assert.equal(list.result.tools.length, 37);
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

test("the bundle sends with a saved device id and reports progress", async () => {
  const events = [];
  const streams = [];
  const fake = fakeMuse({ routes: {
    "GET /chat/history": () => [200, { chat_events: [...events].reverse() }],
    "POST /chat/stream": ({ body }) => {
      streams.push(JSON.parse(body));
      events.push({ seq: 1, event_name: "message.user", payload: { message_id: "u1", display_text: "hi" } });
      events.push({ seq: 2, event_name: "message.assistant", payload: { message_id: "a1", display_text: "Hello!", status: "completed" } });
      return [200, {}];
    },
  } });
  const store = new Map([["node_id", "saved-node"]]);
  const notes = [];
  const send = load({ session: "hatch_sess=good" }, fake, {
    storage: { get: async (k) => store.get(k) ?? null, set: async (k, v) => { store.set(k, v); }, delete: async (k) => { store.delete(k); }, keys: async () => [...store.keys()] },
    notify: (n) => notes.push(JSON.parse(JSON.stringify(n))),
  });
  const call = await send("tools/call", { name: "send_message", arguments: { text: "hi" }, _meta: { progressToken: "p1" } });
  assert.equal(call.result.structuredContent.reply, "Hello!");
  assert.equal(streams[0].node_id, "saved-node");
  assert.deepEqual(notes[0], { jsonrpc: "2.0", method: "notifications/progress", params: { progressToken: "p1", progress: notes[0].params.progress, message: "Sent to Muse" } });
});

test("a cookie muse.ai refreshed survives a restart, and a refused one falls back to the pasted one", async () => {
  const store = new Map();
  const storage = { get: async (k) => store.get(k) ?? null, set: async (k, v) => { store.set(k, v); }, delete: async (k) => { store.delete(k); }, keys: async () => [...store.keys()] };
  const run = async (setting, { rotateTo, refuse } = {}) => {
    const fake = fakeMuse({ routes: { "GET /api/feed": () => [200, { days: [] }] } });
    const inner = fake.fetch;
    const cookies = [];
    fake.fetch = async (url, init) => {
      cookies.push(init.headers.Cookie);
      if (refuse && init.headers.Cookie.includes(refuse)) return new Response("{}", { status: 401 });
      const res = await inner(url, init);
      if (rotateTo && url.endsWith("/api/session")) res.headers.append("Set-Cookie", `hatch_sess=${rotateTo}; Path=/; HttpOnly`);
      return res;
    };
    const out = await load({ session: setting }, fake, { storage })("tools/call", { name: "list_feed", arguments: {} });
    assert.ok(!out.result.isError, JSON.stringify(out.result));
    return cookies;
  };
  assert.equal((await run("good1", { rotateTo: "good2" }))[0], "hatch_sess=good1");
  assert.equal((await run("good1"))[0], "hatch_sess=good2", "used after a restart");
  const back = await run("good1", { refuse: "good2" });
  assert.deepEqual(back.slice(0, 2), ["hatch_sess=good2", "hatch_sess=good1"]);
  assert.equal(store.has("session"), false);
  await run("good1", { rotateTo: "good2" });
  assert.equal((await run("good3"))[0], "hatch_sess=good3", "a newly pasted cookie wins");
});

test("a slow call keeps sending progress that only grows, and stops with the call", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const notes = [];
  const fake = fakeMuse({ routes: { "GET /api/feed": () => [200, { days: [] }] } });
  const inner = fake.fetch;
  let release;
  const gate = new Promise((r) => { release = r; });
  fake.fetch = async (...a) => { await gate; return inner(...a); };
  const call = load({ session: "good" }, fake, { notify: (n) => notes.push(n.params) })("tools/call", { name: "list_feed", arguments: {}, _meta: { progressToken: 0 } });
  t.mock.timers.tick(45_000);
  assert.equal(notes.length, 3);
  assert.ok(notes.every((n, i) => n.progressToken === 0 && (!i || n.progress >= notes[i - 1].progress)));
  release();
  await call;
  const sent = notes.length;
  t.mock.timers.tick(60_000);
  assert.equal(notes.length, sent);
});
