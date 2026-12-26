import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { Gateway } from "../src/gateway.js";
import { UserError, HANDLERS } from "../src/tools.js";
import { TIMING, isReply, filesAsContent, RECEIVE_MAX } from "../src/chat.js";
import { fakeMuse } from "./fake-muse.js";

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 7, 7]);
const MP4 = Uint8Array.from([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 1, 2]);

beforeEach(() => Object.assign(TIMING, { poll: 10, settle: 80, progressEvery: 20 }));

// A chat that behaves like Muse's: chat.stream adds the user's message, then
// a proactive push, the reply, and (for media requests) a presentation event
// with the file a little later, as the real server does.
function chatFake({ makesMedia = true, replyAfter = 20, mediaAfter = 50, noReply = false } = {}) {
  const events = [{ seq: 5, event_name: "message.assistant", payload: { message_id: "old", display_text: "old reply", status: "completed" } }];
  let seq = 5;
  const push = (e) => events.push({ seq: ++seq, ...e });
  const streams = [];
  const fake = fakeMuse({
    routes: {
      "GET /chat/history": ({ query }) => [200, { chat_events: [...events].reverse().slice(0, Number(query.get("limit"))) }],
      "POST /chat/stream": ({ body }) => {
        const b = JSON.parse(body);
        streams.push(b);
        const text = b.items.find((i) => i.type === "text").text;
        push({ event_name: "message.user", payload: { message_id: `u${seq + 1}`, display_text: text } });
        const userId = `u${seq}`;
        if (!noReply) {
          setTimeout(() => {
            push({ event_name: "message.assistant", reply_to_message_id: "push1", payload: { message_id: "push1", display_text: "Telegram draft", status: "completed" } });
            push({ event_name: "message.assistant", payload: { message_id: `a${seq + 1}`, reply_to_message_id: userId, display_text: `Done: ${text}`, status: "completed" } });
          }, replyAfter);
          if (makesMedia && /^Make /.test(text)) {
            const file = /video/.test(text.split("\n")[0]) && !/image from this video/.test(text) ? "clip.mp4" : "pic.png";
            setTimeout(() => push({ event_name: "delta.presentation", payload: { kind: "image", data: { images: [{ path: `sandbox://workspace/out/${file}`, mime: file.endsWith("mp4") ? "video/mp4" : "image/png" }] } } }), mediaAfter);
          }
        }
        return [200, { ok: true }];
      },
      "GET /media/raw/workspace/out/pic.png": () => [200, PNG],
      "GET /media/raw/workspace/out/clip.mp4": () => [200, MP4],
      "POST /session/start": () => [200, { session_id: "s-new" }],
      "POST /session/rename": () => [200, { ok: true }],
      "POST /session/archive": () => [200, { ok: true }],
      "POST /session/delete": () => [200, { ok: true }],
      "POST /api/feed/units/u1/reaction": () => [200, { ok: true }],
      "POST /api/tasks/t1/pause": () => [200, { job_id: "t1", enabled: false, changed: true }],
      "DELETE /api/tasks/t1": () => [200, { ok: true }],
      "POST /api/chat/delete-turn": () => [200, { ok: true, deleted_message_ids: ["m1", "m2"] }],
    },
  });
  return { fake, streams, events };
}

const ctx = (extra = {}) => {
  const progress = [];
  return { progress: (msg, n) => progress.push([msg, n]), longCalls: true, nodeId: async () => "node-1", seen: progress, ...extra };
};
const gwOf = (fake) => new Gateway({ cookie: "hatch_sess=good", fetch: fake.fetch, WebSocket: fake.WebSocket });

test("isReply skips pushes, old events and unfinished replies", () => {
  assert.equal(isReply({ seq: 9, event_name: "message.assistant", payload: { message_id: "a", display_text: "hi", status: "completed" } }, 5), true);
  assert.equal(isReply({ seq: 9, event_name: "message.assistant", reply_to_message_id: "a", payload: { message_id: "a", display_text: "hi", status: "completed" } }, 5), false);
  assert.equal(isReply({ seq: 4, event_name: "message.assistant", payload: { display_text: "hi", status: "completed" } }, 5), false);
  assert.equal(isReply({ seq: 9, event_name: "message.assistant", payload: { display_text: "typing" } }, 5), false);
});

test("send_message sends to the chat and returns the real reply", async () => {
  const { fake, streams } = chatFake();
  const g = gwOf(fake);
  const out = await HANDLERS.send_message(g, { text: "hello", session_id: "s2", reply_to_message_id: "m9" }, ctx());
  assert.deepEqual(streams[0], { items: [{ type: "text", text: "hello" }], node_id: "node-1", capabilities: {}, session_id: "s2", in_reply_to: "m9" });
  assert.equal(out.status, "done");
  assert.equal(out.reply, "Done: hello");
  assert.equal(out.after_seq, 5);
  g.close();
});

test("make_image waits for the picture and returns it", async () => {
  const { fake, streams } = chatFake();
  const g = gwOf(fake);
  const c = ctx();
  const out = await HANDLERS.make_image(g, { prompt: "a cat in rain" }, c);
  assert.equal(streams[0].items[0].text, "Make one image (PNG or JPEG): a cat in rain");
  assert.equal(out.$structured.status, "done");
  const img = out.$content.find((x) => x.type === "image");
  assert.equal(img.mimeType, "image/png");
  assert.deepEqual(Uint8Array.from(Buffer.from(img.data, "base64")), PNG);
  assert.ok(c.seen.length >= 1, "sent progress");
  g.close();
});

test("make_video returns the video as an embedded resource", async () => {
  const { fake } = chatFake();
  const g = gwOf(fake);
  const out = await HANDLERS.make_video(g, { prompt: "waves" }, ctx());
  const res = out.$content.find((x) => x.type === "resource");
  assert.equal(res.resource.mimeType, "video/mp4");
  assert.equal(res.resource.uri, "sandbox://workspace/out/clip.mp4");
  g.close();
});

test("files already in Muse go as file_ref items before the text, as the web app sends them", async () => {
  const { fake, streams } = chatFake();
  const g = gwOf(fake);
  await HANDLERS.edit_image(g, { image_id: "sandbox://workspace/out/pic.png", prompt: "make it night" }, ctx());
  await HANDLERS.animate_image(g, { image_path: "https://vm.metaaivm.com/media/raw/workspace/out/my%20pic.png" }, ctx());
  await HANDLERS.image_from_video(g, { video_id: "sandbox://workspace/out/clip.mp4", prompt: "a poster" }, ctx());
  assert.deepEqual(streams[0].items, [
    { type: "file_ref", mime_type: "image/png", path: "workspace/out/pic.png", filename: "pic.png" },
    { type: "text", text: "Make one new image (PNG or JPEG) from this image, changed like this: make it night" },
  ]);
  assert.equal(streams[1].items[0].path, "workspace/out/my pic.png");
  assert.equal(streams[1].items[1].text, "Make one short video (MP4) from this image, opening on the image itself.");
  assert.deepEqual(streams[2].items[0], { type: "file_ref", mime_type: "video/mp4", path: "workspace/out/clip.mp4", filename: "clip.mp4" });
  assert.equal(streams[2].items[1].text, "Make one image from this video: a poster");
  g.close();
});

test("files from the phone go inline: pictures as image items, other files as file items", async () => {
  const { fake, streams } = chatFake();
  const g = gwOf(fake);
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6]);
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypisom"), Buffer.alloc(12)]);
  await HANDLERS.edit_image(g, { image: jpeg.toString("base64"), filename: "my beach (1).jpg", prompt: "add a boat" }, ctx());
  await HANDLERS.animate_image(g, { image: "data:image/jpeg;base64," + jpeg.toString("base64") }, ctx());
  await HANDLERS.image_from_video(g, { video: mp4.toString("base64") }, ctx());
  await HANDLERS.send_message(g, { text: "what's this?", file: Buffer.from("%PDF-1.7 hi").toString("base64"), filename: "notes.pdf" }, ctx());
  assert.deepEqual(streams[0].items[0], { type: "image", mime_type: "image/jpeg", data_base64: jpeg.toString("base64"), filename: "my_beach__1_.jpg" });
  assert.equal(streams[0].items[1].text, "Make one new image (PNG or JPEG) from this image, changed like this: add a boat");
  assert.deepEqual(streams[1].items[0], { type: "image", mime_type: "image/jpeg", data_base64: jpeg.toString("base64"), filename: "image.jpg" });
  assert.deepEqual(streams[2].items[0], { type: "file", mime_type: "video/mp4", data_base64: mp4.toString("base64"), filename: "video.mp4" });
  assert.equal(streams[3].items[0].type, "file");
  assert.equal(streams[3].items[0].mime_type, "application/pdf");
  assert.equal(streams[3].items[1].text, "what's this?");
  g.close();
});

test("a big request is split into frames muse.ai and Batiyao both accept", async () => {
  const { fake, streams } = chatFake();
  const g = gwOf(fake);
  const big = Buffer.alloc(3 * 1024 * 1024 + 123, 7);
  big.set([0xff, 0xd8, 0xff, 0xe0]);
  await HANDLERS.edit_image(g, { image: big.toString("base64"), prompt: "night" }, ctx());
  assert.equal(Buffer.from(streams[0].items[0].data_base64, "base64").length, big.length, "reassembled whole");
  assert.deepEqual(fake.log.oversized, []);
  const parts = fake.log.frames.filter((f) => f.totalChunks > 1);
  assert.ok(parts.length > 60, `split into ${parts.length} frames`);
  assert.ok(parts.every((f) => f.size < 70_000));
  g.close();
});

test("the attached file wins over an id the model also wrote", async () => {
  const { fake, streams } = chatFake();
  const g = gwOf(fake);
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9, 9]).toString("base64");
  await HANDLERS.animate_image(g, { image: jpeg, image_id: "sandbox://workspace/guessed.png" }, ctx());
  assert.equal(streams[0].items[0].type, "image");
  assert.equal(streams[0].items[0].data_base64, jpeg);
  g.close();
});

test("results match the declared outputSchema, with an id even while working", async () => {
  const { TOOL_DEFS } = await import("../src/tool-defs.js");
  const { fake } = chatFake({ replyAfter: 150, mediaAfter: 200 });
  const g = gwOf(fake);
  const slow = await HANDLERS.make_image(g, { prompt: "slow", wait_seconds: 5 }, ctx({ longCalls: false }));
  const sc = slow.$structured ?? slow;
  const schema = TOOL_DEFS.find((t) => t.name === "make_image").outputSchema;
  for (const r of schema.required) assert.ok(r in sc, `has ${r}`);
  assert.ok(Object.keys(sc).some((k) => k.endsWith("_id")));
  g.close();
});

test("make_ tools return image_id and video_id for the next step", async () => {
  const { fake } = chatFake();
  const g = gwOf(fake);
  const pic = await HANDLERS.make_image(g, { prompt: "a fox" }, ctx());
  assert.equal(pic.$structured.image_id, "sandbox://workspace/out/pic.png");
  assert.equal(pic.$structured.files[0].image_id, "sandbox://workspace/out/pic.png");
  const vid = await HANDLERS.make_video(g, { prompt: "waves" }, ctx());
  assert.equal(vid.$structured.video_id, "sandbox://workspace/out/clip.mp4");
  assert.equal(vid.$structured.image_id, undefined);
  g.close();
});

test("a bad or missing file is a plain error and nothing is sent", async () => {
  const { fake, streams } = chatFake();
  const g = gwOf(fake);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString("base64");
  const cases = [
    [HANDLERS.edit_image, { image_id: "../../etc/passwd", prompt: "x" }, /isn't a file in Muse/],
    [HANDLERS.edit_image, { prompt: "x" }, /Send the picture/],
    [HANDLERS.edit_image, { image: "not base64!", prompt: "x" }, /isn't valid base64/],
    [HANDLERS.image_from_video, { video: png }, /isn't a video/],
    [HANDLERS.animate_image, { image_id: "sandbox://workspace/out/clip.mp4" }, /isn't a picture/],
  ];
  for (const [fn, args, msg] of cases) await assert.rejects(fn(g, args, ctx()), (e) => e instanceof UserError && msg.test(e.message));
  assert.equal(streams.length, 0);
  g.close();
});

test("a slow job returns after_seq, and get_reply fetches it later", async () => {
  const { fake } = chatFake({ replyAfter: 150, mediaAfter: 200 });
  const g = gwOf(fake);
  const out = await HANDLERS.make_image(g, { prompt: "slow", wait_seconds: 5 }, ctx({ longCalls: false }));
  // the wait was cut short on purpose: see how get_reply picks it up
  assert.ok(["working", "done"].includes(out.status ?? out.$structured.status));
  await new Promise((r) => setTimeout(r, 300));
  const later = await HANDLERS.get_reply(g, { job_id: (out.job_id ?? out.$structured.job_id) }, ctx());
  assert.equal(later.$structured.status, "done");
  assert.equal(later.$structured.reply, "Done: Make one image (PNG or JPEG): slow");
  assert.ok(later.$content.some((x) => x.type === "image"));
  g.close();
});

test("with no reply in time it says so and how to follow up", async () => {
  const { fake } = chatFake({ noReply: true });
  const g = gwOf(fake);
  const out = await HANDLERS.write_text(g, { prompt: "a haiku", wait_seconds: 5 }, ctx({ longCalls: true }));
  assert.equal(out.status, "working");
  assert.match(out.note, /get_reply with job_id 5/);
  assert.equal(out.job_id, "5");
  g.close();
}, { timeout: 10_000 });

test("chat, feed and task changes call the right routes", async () => {
  const { fake } = chatFake();
  const g = gwOf(fake);
  assert.deepEqual(await HANDLERS.start_chat(g, { title: "Trip" }), { started: true, session_id: "s-new", title: "Trip" });
  assert.deepEqual(await HANDLERS.organize_chat(g, { session_id: "s2", action: "archive" }), { done: "archive", session_id: "s2" });
  await assert.rejects(HANDLERS.organize_chat(g, { session_id: "s2", action: "explode" }));
  assert.deepEqual(await HANDLERS.delete_chat(g, { session_id: "s2" }), { deleted: true, session_id: "s2" });
  assert.deepEqual(await HANDLERS.react_to_story(g, { unit_id: "u1", reaction: "love" }), { reacted: "love", unit_id: "u1" });
  assert.deepEqual(await HANDLERS.pause_task(g, { task_id: "t1" }), { task_id: "t1", enabled: false, changed: true });
  assert.deepEqual(await HANDLERS.delete_task(g, { task_id: "t1" }), { deleted: true, task_id: "t1" });
  assert.deepEqual(await HANDLERS.delete_message(g, { message_id: "m1" }), { deleted: true, deleted_message_ids: ["m1", "m2"] });
  const reqs = fake.log.requests.map((r) => `${r.verb} ${r.path} ${r.body}`);
  assert.ok(reqs.includes('POST /session/start {"method":"/api/session/start","params":{"origin":"fresh","lifecycle":"persistent"}}'));
  assert.ok(reqs.includes('POST /session/rename {"session_id":"s-new","title":"Trip"}'));
  assert.ok(reqs.includes('POST /session/archive {"method":"/api/session/archive","session_id":"s2"}'));
  assert.ok(reqs.includes('POST /api/tasks/t1/pause '), "pause sends no body");
  assert.ok(reqs.includes("DELETE /api/tasks/t1 "));
  g.close();
});

test("a file too big to bring in is explained in plain words", async () => {
  const gw = { downloadFile: async () => { throw new Error("should not download"); } };
  const out = await filesAsContent(gw, [{ path: "sandbox://workspace/out/big.mp4", mime: "video/mp4", bytes: 13_261_505 }]);
  assert.deepEqual(out.content, []);
  assert.deepEqual(out.skipped, [{ path: "sandbox://workspace/out/big.mp4", kind: "video", reason: "too_big", bytes: 13_261_505 }]);
  assert.match(out.note, /^The video is 12\.6 MB, more than Batiyao can bring in here; open it in the Muse app or at muse\.ai/);
});

// Batiyao's spec 1.3 files API, as the app behaves: open → write → close
// gives a batiyao-file: address; refusals are TypeErrors.
function appFilesFake({ refuseClose = false } = {}) {
  const made = [];
  return {
    made,
    async open({ mimeType, name }) {
      const f = { mimeType, name, size: 0, closed: false, aborted: false };
      made.push(f);
      return {
        async write(chunk) { if (!(chunk instanceof Uint8Array)) throw new TypeError("files: write takes bytes"); f.size += chunk.length; },
        async close() { if (refuseClose) throw new TypeError("files: that isn't a video"); f.closed = true; return `batiyao-file:${made.length}`; },
        async abort() { f.aborted = true; },
      };
    },
  };
}

test("a big video is handed to the app piece by piece and linked, not skipped", async () => {
  const total = 13_261_505;
  const gw = {
    async downloadFile(path, timeoutMs, { sink } = {}) {
      assert.ok(sink, "streams");
      for (let sent = 0; sent < total; sent += 65_000) sink(new Uint8Array(Math.min(65_000, total - sent)));
      return new Uint8Array(0);
    },
  };
  const app = appFilesFake();
  const out = await filesAsContent(gw, [{ path: "sandbox://workspace/out/dance.mp4", mime: "video/mp4", bytes: total }], { appFiles: app, longCall: true });
  assert.deepEqual(out.skipped, []);
  assert.deepEqual(out.content, [{ type: "resource_link", uri: "batiyao-file:1", mimeType: "video/mp4", name: "dance.mp4" }]);
  assert.equal(app.made[0].size, total);
  assert.ok(app.made[0].closed);
});

test("a small picture stays inline; a file the app refuses falls back with a note", async () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]);
  const gw = { async downloadFile(path, t, { sink } = {}) { if (sink) { sink(new Uint8Array(1000)); return new Uint8Array(0); } return png; } };
  const app = appFilesFake();
  const small = await filesAsContent(gw, [{ path: "sandbox://workspace/a.png", mime: "image/png", bytes: png.length }], { appFiles: app });
  assert.equal(small.content[0].type, "image");
  assert.equal(app.made.length, 0);

  const refusing = appFilesFake({ refuseClose: true });
  const big = await filesAsContent(gw, [{ path: "sandbox://workspace/b.mp4", mime: "video/mp4", bytes: 20_000_000 }], { appFiles: refusing });
  assert.equal(big.content.length, 0);
  assert.equal(big.skipped[0].reason, "too_big");
  assert.match(big.note, /The video is 19\.1 MB/);
});

test("make_video hands its video to the app through the tunnel", async () => {
  const { fake } = chatFake();
  const g = gwOf(fake);
  const app = appFilesFake();
  const out = await HANDLERS.make_video(g, { prompt: "waves" }, ctx({ files: app }));
  const link = out.$content.find((x) => x.type === "resource_link");
  assert.deepEqual(link, { type: "resource_link", uri: "batiyao-file:1", mimeType: "video/mp4", name: "clip.mp4" });
  assert.ok(app.made[0].size > 0 && app.made[0].closed);
  assert.equal(out.$structured.video_id, "sandbox://workspace/out/clip.mp4");
  g.close();
});

test("a file past what one call may receive is stopped, and Muse still answers afterwards", async () => {
  const { fake, streams } = chatFake();
  const g = gwOf(fake);
  let got = 0;
  await assert.rejects(g.downloadFile("sandbox://workspace/out/clip.mp4", 5000, { sink: (c) => { got += c.length; throw new Error("enough"); } }), /enough/);
  assert.ok(got > 0);
  await HANDLERS.send_message(g, { text: "still there?" }, ctx());
  assert.equal(streams.length, 1);
  assert.equal(fake.log.sockets, 2, "reconnected");
  g.close();

  let sent = 0;
  const gw = { async downloadFile(p, t, { sink }) { const c = new Uint8Array(1024 * 1024); for (;;) { sent += c.length; sink(c); } } };
  const app = appFilesFake();
  const out = await filesAsContent(gw, [{ path: "sandbox://workspace/huge.mp4", mime: "video/mp4" }], { appFiles: app });
  assert.ok(sent <= RECEIVE_MAX + 1024 * 1024);
  assert.equal(app.made[0].aborted, true);
  assert.equal(out.skipped[0].reason, "too_big");
  assert.match(out.note, /^The video is more than Batiyao can bring in/);
});

test("waiting leaves time to bring the files over before the call ends", async () => {
  const { fake } = chatFake({ noReply: true, makesMedia: false });
  const g = gwOf(fake);
  const start = Date.now();
  const out = await HANDLERS.make_image(g, { prompt: "x" }, ctx({ deadline: Date.now() + 60_500 }));
  assert.ok(Date.now() - start < 5000);
  assert.equal(out.status, "working");
  g.close();
});

test("the kind given to the app is read from the bytes, not the name", async () => {
  const jpeg = new Uint8Array(4_000_000); jpeg.set([0xff, 0xd8, 0xff]);
  const app = appFilesFake();
  const gw = { async downloadFile(p, t, { sink }) { sink(jpeg); } };
  const out = await filesAsContent(gw, [{ path: "sandbox://workspace/a.png", bytes: jpeg.length }], { appFiles: app });
  assert.equal(out.content[0].mimeType, "image/jpeg");
});

test("the four tools marked for a computer keep the kind's names and ask Muse for its shape and length", async () => {
  const { TOOL_DEFS } = await import("../src/tool-defs.js");
  const needs = { make_image: ["image.generate", "prompt", "aspect_ratio"], edit_image: ["image.edit", "image", "prompt"],
    make_video: ["video.generate", "prompt", "duration_s", "aspect_ratio"], animate_image: ["video.animate", "image", "prompt", "duration_s"] };
  const marked = TOOL_DEFS.filter((t) => t._meta);
  assert.deepEqual(marked.map((t) => t.name).sort(), Object.keys(needs).sort());
  for (const t of marked) {
    const [kind, ...inputs] = needs[t.name];
    assert.deepEqual(t._meta, { "batiyao/kind": kind, "batiyao/model": "muse.ai/muse-agent", "batiyao/host": "external:muse.ai" });
    for (const i of inputs) assert.ok(t.inputSchema.properties[i], `${t.name}.${i}`);
    for (const r of t.inputSchema.required ?? []) assert.ok(inputs.includes(r));
  }
  const { fake, streams } = chatFake();
  const g = gwOf(fake);
  await HANDLERS.make_video(g, { prompt: "waves", duration_s: 5, aspect_ratio: "9:16" }, ctx());
  assert.equal(streams[0].items[0].text, "Make one video (MP4, 5 seconds long, 9:16 shape): waves");
  g.close();
});

test("a picture the person sent isn't taken for the result, and one request brings one file", async () => {
  const { fake, events } = chatFake({ makesMedia: false });
  const g = gwOf(fake);
  const work = HANDLERS.edit_image(g, { image: "iVBORw0KGgo=", prompt: "night" }, ctx());
  const show = (seq, event_name, path) => events.push({ seq, event_name, payload: { data: { images: [{ path: `sandbox://workspace/${path}`, mime: "image/png" }] } } });
  setTimeout(() => show(50, "message.user", "user/files/mine.png"), 30);
  setTimeout(() => { show(51, "delta.presentation", "out/draft.png"); show(52, "delta.presentation", "out/pic.png"); }, 60);
  const out = await work;
  assert.deepEqual(out.$structured.files.map((f) => f.path), ["sandbox://workspace/out/draft.png", "sandbox://workspace/out/pic.png"]);
  assert.equal(out.$structured.image_id, "sandbox://workspace/out/pic.png");
  assert.equal(out.$content.filter((c) => c.type === "image").length, 1);
  assert.match(out.$structured.note, /Muse made 2/);
  g.close();
});
