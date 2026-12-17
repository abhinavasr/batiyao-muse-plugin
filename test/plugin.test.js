import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Gateway, parseCookieSetting, mediaPath, AuthError, GatewayError } from "../src/gateway.js";
import { HANDLERS } from "../src/tools.js";
import { TOOL_DEFS } from "../src/tool-defs.js";
import * as proto from "../src/proto.js";
import { fakeMuse } from "./fake-muse.js";

const gw = (fake, cookie = "hatch_sess=good") => new Gateway({ cookie, fetch: fake.fetch, WebSocket: fake.WebSocket });
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

test("the manifest lists exactly the tools the plugin serves", () => {
  const m = JSON.parse(readFileSync(new URL("../batiyao-plugin.json", import.meta.url), "utf8"));
  assert.deepEqual(m.tools, TOOL_DEFS);
  assert.deepEqual(Object.keys(HANDLERS).sort(), TOOL_DEFS.map((t) => t.name).sort());
  for (const t of TOOL_DEFS) assert.equal(t.annotations.readOnlyHint, true);
  assert.deepEqual(Object.keys(m.host_purposes).sort(), [...m.allowed_hosts].sort());
});

test("cookie setting: a line, a bare value, JSON and a Netscape jar", () => {
  assert.equal(parseCookieSetting("hatch_sess=abc; datr=x"), "hatch_sess=abc; datr=x");
  assert.equal(parseCookieSetting("Cookie: hatch_sess=abc"), "hatch_sess=abc");
  assert.equal(parseCookieSetting("  abc123  "), "hatch_sess=abc123");
  assert.equal(parseCookieSetting('{"hatch_sess":"abc"}'), "hatch_sess=abc");
  assert.equal(parseCookieSetting("#HttpOnly_.muse.ai\tTRUE\t/\tTRUE\t0\thatch_sess\tabc\nother.com\tTRUE\t/\tTRUE\t0\tx\ty"), "hatch_sess=abc");
  assert.throws(() => parseCookieSetting(""), AuthError);
});

test("media paths are mapped like muse-cli's", () => {
  assert.equal(mediaPath("sandbox://workspace/out/cat 1.png"), "/media/raw/workspace/out/cat%201.png");
  assert.equal(mediaPath("https://vm.metaaivm.com/media/raw/workspace/a.mp4"), "/media/raw/workspace/a.mp4");
  assert.throws(() => mediaPath("sandbox://workspace/../etc"));
});

test("transport frames round-trip, negative chunk ids included", () => {
  const f = proto.decodeTransportFrame(proto.encodeTransportFrame({ chunkId: -5n, chunkIndex: 0, totalChunks: 1, payload: Uint8Array.of(9) }));
  assert.deepEqual(f, { chunkId: -5n, chunkIndex: 0, totalChunks: 1, payload: Uint8Array.of(9) });
});

test("signs in, opens the tunnel and lists chats", async () => {
  const fake = fakeMuse({
    routes: {
      "GET /api/session/list": () => [200, { sessions: [
        { session_id: "main", title: "⁨Main⁩", is_thread: false, updated_at_ms: 1_780_000_000_000 },
        { session_id: "s2", title: "Trip", is_thread: true, archived: true },
      ] }],
    },
  });
  const g = gw(fake);
  const out = await HANDLERS.list_chats(g, {});
  assert.deepEqual(out.chats.map((c) => c.session_id), ["main"]);
  assert.equal(out.chats[0].title, "Main");
  assert.deepEqual(fake.log.fetches.map((f) => f.path), ["/api/session", "/api/auth/check", "/api/hatch/token"]);
  const hdr = fake.log.fetches[1].headers;
  assert.equal(hdr["Sec-Fetch-Site"], "same-origin");
  assert.equal(fake.log.fetches[2].headers.Authorization, "Bearer access-1");
  // a second call reuses the same tunnel
  await HANDLERS.list_chats(g, { include_archived: true });
  assert.equal(fake.log.sockets, 1);
  g.close();
});

test("GET bodies become query strings and a big answer is reassembled", async () => {
  const events = Array.from({ length: 40 }, (_, i) => ({
    seq: 40 - i, event_name: i % 2 ? "message.user" : "message.assistant",
    payload: { message_id: `m${i}`, display_text: "x".repeat(5000) + i,
      data: i === 0 ? { images: [{ path: "sandbox://workspace/cat.png", mime: "image/png", byte_len: 11 }] } : undefined },
  }));
  const fake = fakeMuse({
    chunkSize: 30000,
    routes: { "GET /chat/history": ({ query }) => [200, { result: { chat_events: events.slice(0, Number(query.get("limit"))) }, ok: true }] },
  });
  const g = gw(fake);
  const out = await HANDLERS.read_chat_history(g, { limit: 30, session_id: "s2" });
  assert.equal(out.messages.length, 30);
  assert.equal(out.messages[0].seq, 11); // oldest first
  assert.deepEqual(out.messages.at(-1).files, [{ path: "sandbox://workspace/cat.png", kind: "image", mime: "image/png", bytes: 11 }]);
  const req = fake.log.requests.at(-1);
  assert.equal(req.path, "/chat/history?limit=30&session_id=s2");
  assert.equal(req.body, "");
  g.close();
});

test("several requests share the tunnel at once", async () => {
  const fake = fakeMuse({
    routes: {
      "GET /api/session/list": () => [200, { sessions: [{ session_id: "a" }] }],
      "GET /chat/unread-count": () => [200, { count: 3 }],
      "GET /identity": () => [200, { name: "Muse" }],
    },
  });
  const g = gw(fake);
  const out = await HANDLERS.muse_status(g, {});
  assert.deepEqual(out, { vm_id: "vm-test", chats: 1, unread: { count: 3 }, identity: { name: "Muse" } });
  g.close();
});

test("a waking VM (502) is retried after a wake call", async () => {
  const fake = fakeMuse({ upgradeFailures: [502], routes: { "GET /goals": () => [200, { goals: [{ id: "g1", title: "Run" }] }] } });
  const g = gw(fake);
  const out = await HANDLERS.list_goals(g, {});
  assert.deepEqual(out.goals, [{ goal_id: "g1", title: "Run" }]);
  assert.equal(fake.log.wakes, 1);
  assert.equal(fake.log.sockets, 2);
  g.close();
});

test("a refused upgrade signs in again once", async () => {
  const fake = fakeMuse({ upgradeFailures: [403], routes: { "GET /tasks": () => [200, { schedules: [] }] } });
  const g = gw(fake);
  g.tokens = { vmId: "vm-test", accessToken: "old", hatchToken: "old", at: Date.now() };
  await HANDLERS.list_tasks(g, {});
  assert.deepEqual(fake.log.fetches.map((f) => f.path), ["/api/session", "/api/auth/check", "/api/hatch/token"]);
  g.close();
});

test("a bad cookie and a disabled feature give readable errors", async () => {
  const fake = fakeMuse({ routes: { "GET /api/email/mailbox": () => [403, { error: "email_not_enabled" }], "GET /api/email/threads": () => [200, {}] } });
  await assert.rejects(HANDLERS.list_goals(gw(fake, "hatch_sess=bad"), {}), AuthError);
  const g = gw(fake);
  await assert.rejects(HANDLERS.list_mail(g, {}), (e) => e instanceof GatewayError && /isn't turned on/.test(e.message));
  g.close();
});

test("get_file returns a picture as image content", async () => {
  const fake = fakeMuse({ routes: { "GET /media/raw/workspace/cat.png": () => [200, PNG] } });
  const g = gw(fake);
  const out = await HANDLERS.get_file(g, { path: "sandbox://workspace/cat.png" });
  assert.equal(out.$content[1].type, "image");
  assert.equal(out.$content[1].mimeType, "image/png");
  assert.deepEqual(Uint8Array.from(Buffer.from(out.$content[1].data, "base64")), PNG);
  g.close();
});

test("get_goal tolerates a goal with no recorded actions", async () => {
  const fake = fakeMuse({ routes: {
    "GET /goals/g1": () => [200, { id: "g1", title: "Run" }],
    "GET /activity/goals/g1/actions": () => [404, { error: "activity goal not found" }],
  } });
  const g = gw(fake);
  const out = await HANDLERS.get_goal(g, { goal_id: "g1" });
  assert.deepEqual(out, { goal: { id: "g1", title: "Run" }, recent_actions: [] });
  g.close();
});
