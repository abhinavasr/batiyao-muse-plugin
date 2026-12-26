// The muse.ai gateway client, ported from muse-cli's gateway.py:
// HTTPS sign-in at muse.ai, then one Noise-XX tunnel over a WebSocket to the
// person's own VM, carrying protobuf-framed HTTP-style requests.
import { NoiseXXInitiator } from "./noise.js";
import * as proto from "./proto.js";
import ROUTE_LIST from "./routes.json" with { type: "json" };

export const ROUTES = Object.fromEntries(ROUTE_LIST.map((r) => [r.method, r]));
const SERVICE_IDS = { daemon: 0, sentinel: 1, vault: 2, authd: 3, ssh_access: 4, yolk: 5 };
const MUSE = "https://muse.ai";
const GATEWAY = "wss://hatch.metaaivm.com";
const APP_ID = "hatch-web";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36";
const RETRYABLE = new Set([502, 503, 504]);
const TOKEN_TTL_MS = 14 * 60 * 1000; // muse-cli reuses tokens for up to 15 minutes
const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_TIMEOUT_MS = 50_000; // leaves room inside one 60 s tools/call
const LONG_TIMEOUT_MS = 240_000; // inside the 300 s a call with progress gets

export class AuthError extends Error {}
export class GatewayError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const enc = new TextEncoder();
const dec = new TextDecoder();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const uuid4 = () => {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
const randomInt64 = () => new DataView(crypto.getRandomValues(new Uint8Array(8)).buffer).getBigInt64(0, true);

// What the person pastes: a "name=value; ..." cookie line, a bare hatch_sess
// value, a JSON object of cookies, or a Netscape cookie jar (as muse-cli takes).
export function parseCookieSetting(raw) {
  const text = String(raw ?? "").trim();
  if (!text) throw new AuthError("Add your muse.ai session cookie in this plugin's settings first.");
  if (text.startsWith("{")) {
    try {
      let d = JSON.parse(text);
      if (d && typeof d.cookies === "object") d = d.cookies;
      if (d && typeof d === "object") return Object.entries(d).map(([k, v]) => `${k}=${v}`).join("; ");
    } catch { /* not JSON after all */ }
  }
  const jar = [];
  for (let line of text.split(/\r?\n/)) {
    line = line.replace(/^#HttpOnly_/, "");
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    const cols = line.split("\t");
    if (cols.length >= 7 && ["muse.ai", ".muse.ai"].includes(cols[0].toLowerCase())) jar.push(`${cols[5]}=${cols[6]}`);
  }
  if (jar.length) return jar.join("; ");
  const line = text.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith("#")) ?? "";
  const cleaned = line.replace(/^cookie:\s*/i, "");
  if (cleaned.includes("=")) return cleaned;
  return `hatch_sess=${cleaned}`; // just the value of hatch_sess
}

function buildPath(route, pathParams = {}, query = null) {
  let path = route.path;
  for (const [k, v] of Object.entries(pathParams ?? {})) {
    if (path.includes(`{*${k}}`)) path = path.replace(`{*${k}}`, String(v).replace(/^\/+/, "").split("/").map(encodeURIComponent).join("/"));
    else path = path.replace(`{${k}}`, encodeURIComponent(String(v)));
  }
  const missing = path.match(/\{([^{}]+)\}/g);
  if (missing) throw new Error(`missing path parameter(s) for ${route.method}: ${missing.join(", ")}`);
  if (query) {
    // Form encoding like urllib's urlencode (space as +); lists repeat the key.
    const form = (t) => encodeURIComponent(t).replace(/%20/g, "+");
    const pairs = [];
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined || v === null) continue;
      for (const item of Array.isArray(v) ? v : [v]) pairs.push(`${form(k)}=${form(String(item))}`);
    }
    const s = pairs.join("&");
    if (s) path += (path.includes("?") ? "&" : "?") + s;
  }
  return path;
}

export class Gateway {
  constructor({ cookie, fetch: fetchFn = globalThis.fetch, WebSocket: WS = globalThis.WebSocket, log = () => {}, saved = null }) {
    this.pasted = parseCookieSetting(cookie);
    this.cookie = this.pasted;
    this.saved = saved; // { load, save, clear }: a refreshed cookie, kept across restarts
    this.restored = false;
    this.fetch = fetchFn;
    this.WS = WS;
    this.log = log;
    this.tokens = null; // { vmId, accessToken, hatchToken, at }
    this.conn = null;   // a promise of an open tunnel
  }

  // -- HTTPS at muse.ai ----------------------------------------------------
  headers(accessToken) {
    const h = {
      "User-Agent": UA,
      Referer: `${MUSE}/`,
      Origin: MUSE,
      "Sec-Fetch-Site": "same-origin",
      "Sec-Fetch-Mode": "cors",
      "Sec-Fetch-Dest": "empty",
      Accept: "application/json",
      "Content-Type": "application/json",
      Cookie: this.cookie,
    };
    if (accessToken) h.Authorization = `Bearer ${accessToken}`;
    return h;
  }

  // Keeps a rotated session: a cookie muse.ai sets replaces the old value.
  // Saved too, since the app may start the plugin afresh before any call.
  async rememberCookies(res) {
    if (res.status >= 400) return;
    const list = res.headers.getSetCookie?.() ?? [];
    if (!list.length) return;
    const jar = new Map(this.cookie.split(";").map((c) => c.trim()).filter(Boolean).map((c) => [c.split("=")[0], c]));
    for (const c of list) {
      const pair = c.split(";")[0].trim();
      const name = pair.split("=")[0];
      if (pair.slice(name.length + 1) === "" || /max-age=0/i.test(c)) continue; // never drop a working login
      jar.set(name, pair);
    }
    const next = [...jar.values()].join("; ");
    if (next === this.cookie) return;
    this.cookie = next;
    await this.saved?.save(next);
  }

  async muse(path, { method = "POST", body, accessToken } = {}) {
    let res;
    try {
      res = await this.fetch(MUSE + path, {
        method,
        headers: this.headers(accessToken),
        body: method === "GET" ? undefined : body === undefined ? "" : JSON.stringify(body),
      });
    } catch {
      throw new GatewayError(-1, "Couldn't reach muse.ai. Check the connection and try again.");
    }
    await this.rememberCookies(res);
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
    return { status: res.status, json, text };
  }

  async signIn() {
    if (!this.restored) {
      this.restored = true;
      this.cookie = (await this.saved?.load()) || this.pasted;
    }
    let session = await this.muse("/api/session", { method: "GET" });
    if ((session.status === 401 || session.status === 403) && this.cookie !== this.pasted) {
      // The refreshed cookie no longer works: go back to the pasted one.
      this.cookie = this.pasted;
      await this.saved?.clear();
      session = await this.muse("/api/session", { method: "GET" });
    }
    if (session.status === 401 || session.status === 403) throw new AuthError(
      "muse.ai didn't accept your session cookie. Sign in at muse.ai, copy a fresh hatch_sess cookie, and paste it into this plugin's settings.");
    if (session.status !== 200 || !session.json) throw new GatewayError(session.status, `muse.ai answered ${session.status} when looking up your agent. Try again in a moment.`);
    const vmId = session.json.vm_id;
    if (!vmId) throw new GatewayError(-1, "Your Muse agent is restarting. Try again in a minute.");
    const check = await this.muse("/api/auth/check");
    const accessToken = check.json?.access_token;
    if (check.status !== 200 || typeof accessToken !== "string") throw new AuthError(
      "muse.ai refused the sign-in. Copy a fresh hatch_sess cookie from muse.ai into this plugin's settings.");
    const hatch = await this.muse("/api/hatch/token", {
      accessToken, body: { vmAddress: `wss://${vmId}.metaaivm.com/`, vmName: vmId },
    });
    const hatchToken = hatch.json?.token;
    if (hatch.status !== 200 || typeof hatchToken !== "string") throw new AuthError(
      `muse.ai wouldn't open a connection to your agent (${hatch.status}). Sign in at muse.ai again and update the cookie.`);
    this.tokens = { vmId, accessToken, hatchToken, at: Date.now() };
    return this.tokens;
  }

  async wake() {
    if (!this.tokens) return;
    try { await this.muse("/api/hatch/vm/wake", { accessToken: this.tokens.accessToken, body: { vm_id: this.tokens.vmId, retry_count: 0 } }); } catch { /* best effort */ }
  }

  // -- the tunnel ----------------------------------------------------------
  async connection() {
    if (this.conn) {
      try {
        const c = await this.conn;
        if (c.open) return c;
      } catch { /* a failed attempt: try again below */ }
    }
    this.conn = this.openTunnel();
    return this.conn;
  }

  async openTunnel() {
    let fresh = false;
    if (!this.tokens || Date.now() - this.tokens.at > TOKEN_TTL_MS) { await this.signIn(); fresh = true; }
    try {
      return await this.openWithRetry();
    } catch (e) {
      // A stale cached token is refused on the upgrade: sign in once more.
      if (fresh || !(e instanceof GatewayError) || RETRYABLE.has(e.status)) throw e;
      await this.signIn();
      return await this.openWithRetry();
    }
  }

  async openWithRetry() {
    const deadline = Date.now() + 20_000;
    let woke = false;
    for (const delay of [2000, 3000, null]) {
      try {
        return await this.openOnce(deadline);
      } catch (e) {
        if (!(e instanceof GatewayError) || !RETRYABLE.has(e.status) || delay === null || Date.now() + delay >= deadline) throw e;
        if (!woke) { woke = true; await this.wake(); }
        await sleep(delay);
      }
    }
    throw new GatewayError(-1, "unreachable");
  }

  openOnce(deadline) {
    const { vmId, hatchToken } = this.tokens;
    const url = `${GATEWAY}/v1/noise?vm_id=${encodeURIComponent(vmId)}&auth_token=${encodeURIComponent(hatchToken)}&app_id=${APP_ID}`;
    return new Promise((resolve, reject) => {
      let ws;
      try { ws = new this.WS(url); } catch (e) { reject(new GatewayError(-1, `Couldn't open a connection to your Muse agent: ${e.message}`)); return; }
      ws.binaryType = "arraybuffer";
      const conn = new Tunnel(ws, this.log);
      const timer = setTimeout(() => { ws.close(); reject(new TimeoutError("Your Muse agent didn't answer in 20 seconds.")); }, Math.max(1000, deadline - Date.now()));
      conn.onHandshake = (err) => {
        clearTimeout(timer);
        if (err) reject(err); else resolve(conn);
      };
      ws.onopen = () => conn.startHandshake();
      ws.onmessage = (ev) => conn.receive(new Uint8Array(ev.data));
      ws.onerror = () => {};
      ws.onclose = (ev) => {
        clearTimeout(timer);
        conn.closed(ev);
        if (conn.step < 3) {
          const status = ev.status ?? 0;
          if (RETRYABLE.has(status)) reject(new GatewayError(status, `Muse's gateway is busy (HTTP ${status}); your agent may be waking up. Try again in a moment.`));
          else if (status >= 300) reject(new GatewayError(status, `Muse's gateway refused the connection (HTTP ${status}).`));
          else reject(new GatewayError(-1, "Couldn't open a connection to your Muse agent."));
        }
      };
    });
  }

  // -- requests ------------------------------------------------------------
  // untilHeaders: answer as soon as the response starts (a 2xx status), for
  // streams such as chat.stream whose body only echoes what was sent.
  // sink(chunk): a 2xx body goes to it piece by piece instead of being kept;
  // if it throws, the connection is closed so nothing more is received.
  // (the answer is then empty). longCall: a tools/call kept alive by
  // progress, so the request may take up to LONG_TIMEOUT_MS.
  async request(method, { pathParams, body, query, timeoutMs, untilHeaders = false, sink, longCall = false } = {}) {
    const route = typeof method === "string" ? ROUTES[method] : method;
    if (!route) throw new Error(`unknown gateway method ${method}`);
    if (route.http === "GET" && body && typeof body === "object") { query = { ...body, ...(query ?? {}) }; body = undefined; }
    if (route.requestBody === "empty") body = undefined;
    const raw = body === undefined || body === null ? new Uint8Array(0) : body instanceof Uint8Array ? body : enc.encode(JSON.stringify(body));
    const headers = [["x-request-id", uuid4()]];
    if (raw.length) headers.push(["content-type", "application/json"]);
    const timeout = Math.min(timeoutMs ?? route.requestTimeoutMs ?? DEFAULT_TIMEOUT_MS, longCall ? LONG_TIMEOUT_MS : MAX_TIMEOUT_MS);
    const req = { verb: route.http, path: buildPath(route, pathParams, query), headers, body: raw };
    const service = SERVICE_IDS[route.service ?? "daemon"] ?? 0;
    const conn = await this.connection();
    return conn.exchange(service, req, timeout, route.method, untilHeaders, sink);
  }

  async callJson(method, opts) {
    const raw = await this.request(method, opts);
    let d;
    try { d = raw.length ? JSON.parse(dec.decode(raw)) : {}; } catch {
      throw new GatewayError(-1, `Muse sent an answer that isn't JSON for ${method}.`);
    }
    if (d && typeof d === "object" && d.ok === false) throw new GatewayError(-1, `Muse said: ${JSON.stringify(d.error)}`);
    return d && typeof d === "object" && "result" in d ? d.result : d;
  }

  // A file in the agent's sandbox: sandbox://workspace/..., a /media/raw/ path or a media URL.
  async downloadFile(ref, timeoutMs = 50_000, { sink, longCall } = {}) {
    return this.request({ method: "media.raw", http: "GET", path: mediaPath(ref) }, { timeoutMs, sink, longCall });
  }

  close() {
    this.conn?.then((c) => c.ws.close(), () => {});
    this.conn = null;
  }
}

export class TimeoutError extends Error {}

export function mediaPath(ref) {
  let rel = String(ref ?? "");
  if (rel.startsWith("sandbox://")) rel = rel.slice("sandbox://".length);
  else if (/^https?:\/\//.test(rel)) rel = new URL(rel).pathname;
  rel = rel.replace(/^\/+/, "");
  if (rel.startsWith("media/raw/")) rel = rel.slice("media/raw/".length);
  try { rel = decodeURIComponent(rel); } catch { /* keep as is */ }
  if (!rel || rel.split("/").includes("..")) throw new Error(`That isn't a file path from Muse: ${ref}`);
  return "/media/raw/" + rel.split("/").map(encodeURIComponent).join("/");
}

// One open WebSocket after the Noise handshake. JavaScript runs one message
// at a time, so sends and receives never interleave mid-frame, and several
// requests can share the tunnel, told apart by stream id.
class Tunnel {
  constructor(ws, log) {
    this.ws = ws;
    this.log = log;
    this.noise = new NoiseXXInitiator();
    this.step = 0;
    this.open = false;
    this.nextStream = 1;
    this.streams = new Map(); // stream id -> handler(frame)
    this.chunks = new Map();  // chunk id -> parts
    this.onHandshake = null;
  }

  startHandshake() {
    this.ws.send(this.noise.writeMessage1());
    this.step = 1;
  }

  receive(data) {
    try {
      if (this.step === 1) {
        this.noise.readMessage2(data);
        this.ws.send(this.noise.writeMessage3());
        this.step = 3;
        this.open = true;
        this.onHandshake?.(null);
        return;
      }
      if (this.step !== 3) return;
      const t = proto.decodeTransportFrame(this.noise.decrypt(data));
      let payload = t.payload;
      if (t.totalChunks > 1) {
        const key = t.chunkId.toString();
        const parts = this.chunks.get(key) ?? new Array(t.totalChunks);
        parts[t.chunkIndex] = payload;
        this.chunks.set(key, parts);
        for (let i = 0; i < t.totalChunks; i++) if (!parts[i]) return;
        this.chunks.delete(key);
        payload = concatBytes(parts);
      }
      const frame = proto.decodeServiceFrame(proto.decodeServiceResponse(payload));
      this.streams.get(frame.streamId)?.(frame);
    } catch (e) {
      // A bad decrypt breaks the Noise state for good: drop this tunnel.
      this.log(`muse tunnel error: ${e.message}`);
      if (this.step < 3) this.onHandshake?.(new GatewayError(-1, "The secure handshake with your Muse agent failed."));
      this.ws.close();
    }
  }

  closed() {
    this.open = false;
    for (const handler of this.streams.values()) handler({ kind: "closed" });
    this.streams.clear();
  }

  exchange(service, req, timeoutMs, name, untilHeaders = false, sink = null) {
    return new Promise((resolve, reject) => {
      if (!this.open) { reject(new GatewayError(-1, "The connection to your Muse agent closed. Try again.")); return; }
      const sid = this.nextStream++;
      let status = null;
      let settled = false;
      const body = [];
      let sinkError = null;
      // A 2xx body goes to the sink, if there is one; an error's is kept.
      const take = (chunk) => {
        if (!chunk.length) return;
        if (sink && status >= 200 && status < 300) {
          if (sinkError) return;
          try { sink(chunk); } catch (e) {
            sinkError = e;
            finish();
            this.open = false;
            this.ws.close();
          }
        } else body.push(chunk);
      };
      const finish = (err) => {
        clearTimeout(timer);
        this.streams.delete(sid);
        if (settled) return;
        settled = true;
        if (err) { reject(err); return; }
        const data = concatBytes(body);
        if (sinkError) reject(sinkError);
        else if (status < 200 || status >= 300) reject(new GatewayError(status, describeError(status, data, name)));
        else resolve(data);
      };
      let timer = setTimeout(() => finish(new TimeoutError(`Muse didn't finish answering ${name} in ${Math.round(timeoutMs / 1000)} seconds.`)), timeoutMs);
      this.streams.set(sid, (f) => {
        if (f.kind === "response") {
          status = f.status;
          take(f.body);
          if (f.endBody) finish();
          else if (untilHeaders && status >= 200 && status < 300 && !settled) {
            // Answer now; keep the stream registered so the rest drains quietly.
            settled = true;
            clearTimeout(timer);
            resolve(concatBytes(body));
            timer = setTimeout(() => this.streams.delete(sid), 600_000);
          }
        } else if (f.kind === "body_chunk" && status !== null) {
          take(f.data);
          if (f.endBody) finish();
        } else if (f.kind === "reset") {
          finish(new GatewayError(-1, `Muse cancelled the request (${f.reason || f.code}).`));
        } else if (f.kind === "closed") {
          finish(new GatewayError(-1, "The connection to your Muse agent closed. Try again."));
        }
      });
      const frame = proto.encodeRequestFrame(sid, req);
      const envelope = proto.encodeServiceRequest(service, frame);
      for (const frame of transportFrames(envelope)) this.ws.send(this.noise.encrypt(frame));
    });
  }
}

// As muse.ai's web client sends: a request is split into pieces of at most
// 65,489 bytes (what fits one Noise message), up to 256 of them, sharing one
// chunk_id. Each piece is its own WebSocket message, so none comes near
// Batiyao's plugin_ws_message_max_bytes.
export const FRAME_PAYLOAD_MAX = 65489;
export const MAX_FRAMES = 256;
export function transportFrames(payload) {
  const total = Math.max(1, Math.ceil(payload.length / FRAME_PAYLOAD_MAX));
  if (total > MAX_FRAMES) throw new GatewayError(-1, `That request is too big for Muse (${Math.round(payload.length / 1048576)} MB).`);
  const chunkId = randomInt64();
  return Array.from({ length: total }, (_, i) => proto.encodeTransportFrame({
    chunkId, chunkIndex: i, totalChunks: total,
    payload: payload.subarray(i * FRAME_PAYLOAD_MAX, Math.min((i + 1) * FRAME_PAYLOAD_MAX, payload.length)),
  }));
}

export function concatBytes(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// Gateway errors carry JSON such as {"error":"email_not_enabled"}; say it plainly.
function describeError(status, data, name) {
  const text = dec.decode(data.subarray(0, 500));
  let detail = text;
  try {
    const j = JSON.parse(text);
    detail = j.detail ?? j.message ?? (typeof j.error === "string" ? j.error : j.error?.message) ?? text;
  } catch { /* plain text */ }
  if (status === 401 || status === 403) {
    if (/not_enabled|disabled/.test(text)) return `This Muse feature isn't turned on for your account (${detail}).`;
  }
  if (status === 404) return `Muse found nothing there (${detail || "not found"}).`;
  return `Muse answered ${status} for ${name}${detail ? `: ${detail}` : ""}.`;
}

