// A stand-in for muse.ai and its gateway, for tests with no network:
// fetch answers the sign-in calls, and FakeWebSocket runs the responder side
// of Noise XX and answers requests from a table of canned JSON.
import { x25519 } from "@noble/curves/ed25519.js";
import { SymmetricState } from "../src/noise.js";
import * as proto from "../src/proto.js";

const EMPTY = new Uint8Array(0);
const enc = new TextEncoder();
const dec = new TextDecoder();

class NoiseXXResponder {
  constructor() {
    this.s = x25519.utils.randomSecretKey();
    this.e = x25519.utils.randomSecretKey();
    this.ss = new SymmetricState();
    this.ss.mixHash(EMPTY);
  }
  readMessage1(msg) {
    this.re = msg.slice(0, 32);
    this.ss.mixHash(this.re);
    this.ss.decryptAndHash(msg.slice(32));
  }
  writeMessage2() {
    const ePub = x25519.getPublicKey(this.e);
    this.ss.mixHash(ePub);
    this.ss.mixKey(x25519.getSharedSecret(this.e, this.re));
    const sCt = this.ss.encryptAndHash(x25519.getPublicKey(this.s));
    this.ss.mixKey(x25519.getSharedSecret(this.s, this.re));
    const payload = this.ss.encryptAndHash(EMPTY);
    return Uint8Array.from([...ePub, ...sCt, ...payload]);
  }
  readMessage3(msg) {
    const rs = this.ss.decryptAndHash(msg.slice(0, 48));
    this.ss.mixKey(x25519.getSharedSecret(this.e, rs));
    this.ss.decryptAndHash(msg.slice(48));
    const [c1, c2] = this.ss.split();
    this.recv = c1;
    this.send = c2;
  }
}

export const WS_MESSAGE_MAX = 1024 * 1024;

export function fakeMuse({ routes = {}, upgradeFailures = [], chunkSize = 65000 } = {}) {
  const log = { fetches: [], requests: [], sockets: 0, wakes: 0, frames: [], oversized: [] };
  const failures = [...upgradeFailures];

  async function fetch(url, init = {}) {
    const u = new URL(url);
    log.fetches.push({ path: u.pathname, method: init.method, headers: init.headers });
    if (!/hatch_sess=good/.test(init.headers?.Cookie ?? "")) return new Response("{}", { status: 401 });
    const json = (o) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json" } });
    switch (u.pathname) {
      case "/api/session": return json({ vm_id: "vm-test" });
      case "/api/auth/check": return json({ access_token: "access-1" });
      case "/api/hatch/token": return json({ token: "hatch-1" });
      case "/api/hatch/vm/wake": log.wakes++; return json({ ok: true });
      default: return new Response("not found", { status: 404 });
    }
  }

  class FakeWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      log.sockets++;
      const status = failures.shift();
      queueMicrotask(() => {
        if (status) {
          this.readyState = 3;
          const ev = { code: 1006, status };
          this.onclose?.(ev);
          return;
        }
        this.noise = new NoiseXXResponder();
        this.step = 0;
        this.readyState = 1;
        this.onopen?.({});
      });
    }
    deliver(bytes) { queueMicrotask(() => this.onmessage?.({ data: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) })); }
    send(data) {
      const msg = new Uint8Array(data);
      if (this.step === 0) { this.noise.readMessage1(msg); this.step = 1; this.deliver(this.noise.writeMessage2()); return; }
      if (this.step === 1) { this.noise.readMessage3(msg); this.step = 2; return; }
      // As Batiyao: one WebSocket message over plugin_ws_message_max_bytes
      // closes the socket. As muse.ai's gateway: a frame payload over 65,489
      // bytes is refused, and a request may come in up to 256 chunks.
      if (msg.length > WS_MESSAGE_MAX) { log.oversized.push(msg.length); this.close(1009); return; }
      const t = proto.decodeTransportFrame(this.noise.recv.decrypt(EMPTY, msg));
      if (t.payload.length > 65489) throw new Error(`frame payload too large: ${t.payload.length}`);
      log.frames.push({ size: msg.length, chunkIndex: t.chunkIndex, totalChunks: t.totalChunks });
      const key0 = String(t.chunkId);
      const pending = (this.pending ??= new Map());
      if (!pending.has(key0)) pending.set(key0, []);
      pending.get(key0)[t.chunkIndex] = t.payload;
      const got = pending.get(key0);
      if (got.filter(Boolean).length < t.totalChunks) return;
      pending.delete(key0);
      const whole = new Uint8Array(got.reduce((n, p) => n + p.length, 0));
      got.reduce((o, p) => (whole.set(p, o), o + p.length), 0);
      const fields = proto.parseFields(whole);
      const service = Number((fields.get(1) ?? [0n])[0]);
      const frame = proto.parseFields(fields.get(2)[0]);
      const streamId = Number(frame.get(1)[0]);
      const req = proto.parseFields(frame.get(2)[0]);
      const verb = dec.decode(req.get(1)[0]);
      const path = dec.decode(req.get(2)[0]);
      const body = req.has(4) ? dec.decode(req.get(4)[0]) : "";
      log.requests.push({ service, verb, path, body });
      const key = `${verb} ${path.split("?")[0]}`;
      const handler = routes[key];
      const [status, answer] = handler ? handler({ path, body, query: new URL(path, "https://x").searchParams }) : [404, { error: "route not found" }];
      const bytes = answer instanceof Uint8Array ? answer : enc.encode(JSON.stringify(answer));
      this.reply(streamId, status, bytes);
    }
    // A response frame with the body, then an end-of-body chunk; a big
    // payload is split across transport frames as the gateway does.
    reply(streamId, status, body) {
      const resp = respFrame(streamId, status, body, false);
      const end = chunkFrame(streamId);
      for (const payload of [resp, end]) {
        const parts = [];
        for (let i = 0; i < payload.length; i += chunkSize) parts.push(payload.subarray(i, i + chunkSize));
        if (!parts.length) parts.push(payload);
        const chunkId = BigInt(streamId) * 1000n + BigInt(parts.length);
        parts.forEach((p, i) => this.deliver(this.noise.send.encrypt(EMPTY,
          proto.encodeTransportFrame({ chunkId, chunkIndex: i, totalChunks: parts.length, payload: p }))));
      }
    }
    close(code = 1000) { this.readyState = 3; queueMicrotask(() => this.onclose?.({ code })); }
  }

  return { fetch, WebSocket: FakeWebSocket, log };
}

// ServiceResponse{payload = ServiceFrame{stream_id, response{status, body}}}
// and ServiceResponse{payload = ServiceFrame{stream_id, body_chunk{end_body}}}.
const varint = (n) => { const o = []; let v = BigInt(n); do { let b = Number(v & 0x7fn); v >>= 7n; if (v) b |= 0x80; o.push(b); } while (v); return Uint8Array.from(o); };
const cat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
const field = (num, bytes) => cat(varint((num << 3) | 2), varint(bytes.length), bytes);
const intField = (num, v) => cat(varint(num << 3), varint(v));
function respFrame(streamId, status, body) {
  const resp = cat(intField(1, status), field(3, body));
  return field(1, cat(intField(1, streamId), field(3, resp)));
}
function chunkFrame(streamId) {
  return field(1, cat(intField(1, streamId), field(4, Uint8Array.of(0x10, 1))));
}
