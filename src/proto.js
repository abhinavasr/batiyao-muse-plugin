// The few protobuf messages the gateway uses, encoded by hand (the sandbox
// allows no eval, so no generated code). Field numbers come from muse-cli's
// descriptors noise_transport.proto and noise_envelope.proto.
//
//   ingress_rev_proxy.NoiseTransportFrame { optional int64 chunk_id = 1; optional uint32 chunk_index = 2;
//                                           optional uint32 total_chunks = 3; optional bytes payload = 4; }
//   hatch.noise.ServiceRequest  { ServiceType service = 1; bytes payload = 2; }
//   hatch.noise.ServiceResponse { bytes payload = 1; }
//   hatch.noise.ServiceFrame    { int64 stream_id = 1; oneof kind { ApplicationRequest request = 2;
//                                 ApplicationResponse response = 3; BodyChunk body_chunk = 4; Reset reset = 5; } }
//   hatch.noise.Header          { string key = 1; string value = 2; }
//   hatch.noise.ApplicationRequest  { string verb = 1; string path = 2; repeated Header headers = 3; bytes body = 4; bool end_body = 5; }
//   hatch.noise.ApplicationResponse { int32 status = 1; repeated Header headers = 2; bytes body = 3; bool end_body = 4; }
//   hatch.noise.BodyChunk       { bytes data = 1; bool end_body = 2; }
//   hatch.noise.Reset           { Code code = 1; string reason = 2; }

const enc = new TextEncoder();
const dec = new TextDecoder();

class Writer {
  constructor() { this.parts = []; this.len = 0; }
  push(bytes) { this.parts.push(bytes); this.len += bytes.length; }
  varint(v) {
    let n = BigInt.asUintN(64, BigInt(v));
    const out = [];
    do {
      let b = Number(n & 0x7fn);
      n >>= 7n;
      if (n) b |= 0x80;
      out.push(b);
    } while (n);
    this.push(Uint8Array.from(out));
  }
  tag(field, wire) { this.varint((field << 3) | wire); }
  // proto3 rules: a plain field at its default is left out; `always` is for
  // fields declared `optional`, which are written even when zero.
  uint(field, v, always = false) { if (always || BigInt(v) !== 0n) { this.tag(field, 0); this.varint(v); } }
  bool(field, v) { if (v) { this.tag(field, 0); this.varint(1); } }
  bytes(field, b, always = false) {
    if (!always && !b.length) return;
    this.tag(field, 2); this.varint(b.length); this.push(b);
  }
  string(field, s) { this.bytes(field, enc.encode(s)); }
  finish() {
    const out = new Uint8Array(this.len);
    let o = 0;
    for (const p of this.parts) { out.set(p, o); o += p.length; }
    return out;
  }
}

// Field number -> list of values: BigInt for varints, Uint8Array for bytes.
export function parseFields(buf) {
  const fields = new Map();
  let i = 0;
  const varint = () => {
    let r = 0n, shift = 0n, b;
    do {
      if (i >= buf.length) throw new Error("protobuf: truncated varint");
      b = buf[i++];
      r |= BigInt(b & 0x7f) << shift;
      shift += 7n;
    } while (b & 0x80);
    return r;
  };
  while (i < buf.length) {
    const key = Number(varint());
    const field = key >>> 3, wire = key & 7;
    let v;
    if (wire === 0) v = varint();
    else if (wire === 2) {
      const n = Number(varint());
      if (i + n > buf.length) throw new Error("protobuf: truncated field");
      v = buf.subarray(i, i + n); i += n;
    } else if (wire === 1) { i += 8; continue; }
    else if (wire === 5) { i += 4; continue; }
    else throw new Error(`protobuf: wire type ${wire} not supported`);
    if (!fields.has(field)) fields.set(field, []);
    fields.get(field).push(v);
  }
  return fields;
}

const one = (f, n, d) => (f.get(n) ?? [d]).at(-1);
const str = (f, n) => dec.decode(one(f, n, new Uint8Array(0)));
const headersOf = (f, n) => Object.fromEntries((f.get(n) ?? []).map((h) => {
  const hf = parseFields(h);
  return [str(hf, 1).toLowerCase(), str(hf, 2)];
}));

export function encodeTransportFrame({ chunkId, chunkIndex = 0, totalChunks = 1, payload }) {
  const w = new Writer();
  w.uint(1, chunkId, true);
  w.uint(2, chunkIndex, true);
  w.uint(3, totalChunks, true);
  w.bytes(4, payload, true);
  return w.finish();
}

export function decodeTransportFrame(buf) {
  const f = parseFields(buf);
  return {
    chunkId: BigInt.asIntN(64, one(f, 1, 0n)),
    chunkIndex: Number(one(f, 2, 0n)),
    totalChunks: Number(one(f, 3, 0n)),
    payload: one(f, 4, new Uint8Array(0)),
  };
}

export function encodeServiceRequest(service, payload) {
  const w = new Writer();
  w.uint(1, service);
  w.bytes(2, payload);
  return w.finish();
}

export function encodeRequestFrame(streamId, { verb, path, headers = [], body = new Uint8Array(0), endBody = true }) {
  const req = new Writer();
  req.string(1, verb);
  req.string(2, path);
  for (const [k, v] of headers) {
    const h = new Writer();
    h.string(1, k);
    h.string(2, v);
    req.bytes(3, h.finish(), true);
  }
  req.bytes(4, body);
  req.bool(5, endBody);
  const frame = new Writer();
  frame.uint(1, streamId);
  frame.bytes(2, req.finish(), true);
  return frame.finish();
}

export function decodeServiceResponse(buf) {
  return one(parseFields(buf), 1, new Uint8Array(0));
}

// -> { streamId, kind: "response"|"body_chunk"|"reset"|"request"|null, ... }
export function decodeServiceFrame(buf) {
  const f = parseFields(buf);
  const out = { streamId: Number(BigInt.asIntN(64, one(f, 1, 0n))), kind: null };
  if (f.has(3)) {
    const r = parseFields(one(f, 3));
    Object.assign(out, {
      kind: "response",
      status: Number(BigInt.asIntN(32, one(r, 1, 0n))),
      headers: headersOf(r, 2),
      body: one(r, 3, new Uint8Array(0)),
      endBody: one(r, 4, 0n) !== 0n,
    });
  } else if (f.has(4)) {
    const c = parseFields(one(f, 4));
    Object.assign(out, { kind: "body_chunk", data: one(c, 1, new Uint8Array(0)), endBody: one(c, 2, 0n) !== 0n });
  } else if (f.has(5)) {
    const r = parseFields(one(f, 5));
    Object.assign(out, { kind: "reset", code: Number(one(r, 1, 0n)), reason: str(r, 2) });
  } else if (f.has(2)) {
    out.kind = "request";
  }
  return out;
}
