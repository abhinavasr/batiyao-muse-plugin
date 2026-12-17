// Noise_XX_25519_AESGCM_SHA256, initiator side only, with empty payloads:
// the handshake muse.ai's gateway speaks (see muse-cli docs/PROTOCOL.md).
// Written to the Noise spec, revision 34: https://noiseprotocol.org/noise.html
import { x25519 } from "@noble/curves/ed25519.js";
import { gcm } from "@noble/ciphers/aes.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { hmac } from "@noble/hashes/hmac.js";

const PROTOCOL = "Noise_XX_25519_AESGCM_SHA256";
const DHLEN = 32;
const TAGLEN = 16;
const EMPTY = new Uint8Array(0);

const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

function hkdf2(ck, ikm) {
  const temp = hmac(sha256, ck, ikm);
  const out1 = hmac(sha256, temp, Uint8Array.of(1));
  const out2 = hmac(sha256, temp, concat(out1, Uint8Array.of(2)));
  return [out1, out2];
}

// One direction's key and counter. The nonce is 4 zero bytes then the
// counter as a 64-bit big-endian number (the AESGCM rule in the spec).
export class CipherState {
  constructor(key = null) { this.k = key; this.n = 0n; }
  hasKey() { return this.k !== null; }
  nonce() {
    if (this.n >= 0xffffffffffffffffn) throw new Error("noise: nonce exhausted");
    const iv = new Uint8Array(12);
    new DataView(iv.buffer).setBigUint64(4, this.n, false);
    return iv;
  }
  encrypt(ad, plaintext) {
    if (!this.k) return plaintext;
    const out = gcm(this.k, this.nonce(), ad).encrypt(plaintext);
    this.n += 1n;
    return out;
  }
  decrypt(ad, ciphertext) {
    if (!this.k) return ciphertext;
    const out = gcm(this.k, this.nonce(), ad).decrypt(ciphertext); // throws on a bad tag
    this.n += 1n;
    return out;
  }
}

export class SymmetricState {
  constructor() {
    const name = new TextEncoder().encode(PROTOCOL);
    this.h = name.length <= 32 ? concat(name, new Uint8Array(32 - name.length)) : sha256(name);
    this.ck = this.h;
    this.cs = new CipherState();
  }
  mixHash(data) { this.h = sha256(concat(this.h, data)); }
  mixKey(ikm) {
    const [ck, k] = hkdf2(this.ck, ikm);
    this.ck = ck;
    this.cs = new CipherState(k);
  }
  encryptAndHash(pt) { const ct = this.cs.encrypt(this.h, pt); this.mixHash(ct); return ct; }
  decryptAndHash(ct) { const pt = this.cs.decrypt(this.h, ct); this.mixHash(ct); return pt; }
  split() { const [k1, k2] = hkdf2(this.ck, EMPTY); return [new CipherState(k1), new CipherState(k2)]; }
}

// XX:  -> e   <- e, ee, s, es   -> s, se
export class NoiseXXInitiator {
  constructor({ staticKey, ephemeralKey } = {}) {
    this.s = staticKey ?? x25519.utils.randomSecretKey();
    this.e = ephemeralKey ?? x25519.utils.randomSecretKey();
    this.ss = new SymmetricState();
    this.ss.mixHash(EMPTY); // empty prologue
    this.step = 0;
  }
  writeMessage1() {
    if (this.step !== 0) throw new Error("noise: out of order");
    const ePub = x25519.getPublicKey(this.e);
    this.ss.mixHash(ePub);
    const payload = this.ss.encryptAndHash(EMPTY);
    this.step = 1;
    return concat(ePub, payload);
  }
  readMessage2(msg) {
    if (this.step !== 1) throw new Error("noise: out of order");
    if (msg.length < DHLEN + DHLEN + TAGLEN + TAGLEN) throw new Error("noise: handshake message 2 too short");
    let o = 0;
    this.re = msg.slice(o, (o += DHLEN));
    this.ss.mixHash(this.re);
    this.ss.mixKey(x25519.getSharedSecret(this.e, this.re));
    this.rs = this.ss.decryptAndHash(msg.slice(o, (o += DHLEN + TAGLEN)));
    this.ss.mixKey(x25519.getSharedSecret(this.e, this.rs));
    this.ss.decryptAndHash(msg.slice(o)); // payload, empty
    this.step = 2;
  }
  writeMessage3() {
    if (this.step !== 2) throw new Error("noise: out of order");
    const sCt = this.ss.encryptAndHash(x25519.getPublicKey(this.s));
    this.ss.mixKey(x25519.getSharedSecret(this.s, this.re));
    const payload = this.ss.encryptAndHash(EMPTY);
    const [send, recv] = this.ss.split();
    this.send = send;
    this.recv = recv;
    this.step = 3;
    return concat(sCt, payload);
  }
  get handshakeHash() { return this.ss.h; }
  encrypt(pt) { return this.send.encrypt(EMPTY, pt); }
  decrypt(ct) { return this.recv.decrypt(EMPTY, ct); }
}
