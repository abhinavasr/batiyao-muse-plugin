(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj3, key, value) => key in obj3 ? __defProp(obj3, key, { enumerable: true, configurable: true, writable: true, value }) : obj3[key] = value;
  var __publicField = (obj3, key, value) => __defNormalProp(obj3, typeof key !== "symbol" ? key + "" : key, value);

  // node_modules/@noble/hashes/_u64.js
  var fromNumH = (n) => n / 2 ** 32 | 0;
  var fromNumL = (n) => n >>> 0;
  function setU64FromNum(view, byteOffset, n, isLE2) {
    const h = fromNumH(n);
    const l = fromNumL(n);
    view.setUint32(byteOffset, isLE2 ? l : h, isLE2);
    view.setUint32(byteOffset + 4, isLE2 ? h : l, isLE2);
  }

  // node_modules/@noble/hashes/utils.js
  function isBytes(a) {
    return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
  }
  var atitle = (title) => title ? `"${title}" ` : "";
  function anumber(n, title = "") {
    if (typeof n !== "number")
      throw new TypeError(atitle(title) + "expected number, got " + typeof n);
    if (!Number.isSafeInteger(n) || n < 0)
      throw new RangeError(atitle(title) + "expected integer >= 0, got " + n);
    return n;
  }
  function _checkOutputLength(length, title = "outputLen") {
    anumber(length, title);
    if (length >= 2 ** 29)
      throw new RangeError(atitle(title) + "expected fewer than 2^29 bytes");
    return length;
  }
  function abool(value, title = "") {
    if (typeof value !== "boolean")
      throw new TypeError(atitle(title) + "expected boolean, got type=" + typeof value);
    return value;
  }
  function abytes(value, length, title = "") {
    if (isBytes(value) && (length === void 0 || value.length === length))
      return value;
    if (length !== void 0)
      anumber(length, "length");
    const bytes = isBytes(value);
    const ofLen = length !== void 0 ? ` of length ${length}` : "";
    const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
    const message = atitle(title) + "expected Uint8Array" + ofLen + ", got " + got;
    if (!bytes)
      throw new TypeError(message);
    throw new RangeError(message);
  }
  function ahash(h) {
    if (typeof h !== "function" || typeof h.create !== "function")
      throw new TypeError("expected hash wrapped by utils.createHasher");
    if (Object.prototype.hasOwnProperty.call(h, "tupleMode") && h.tupleMode)
      throw new TypeError("expected a byte-stream hash");
    anumber(h.outputLen);
    anumber(h.blockLen);
    if (h.outputLen < 1 || h.blockLen < 1)
      throw new Error("hash blockLen / outputLen must be >= 1");
  }
  function aexists(instance, checkFinished = true) {
    if (checkFinished !== true && checkFinished !== false)
      throw new TypeError('"checkFinished" expected boolean, got type=' + typeof checkFinished);
    if (instance.destroyed)
      throw new Error("hash was destroyed");
    if (checkFinished && instance.finished)
      throw new Error("digest() was already called");
  }
  function aoutput(out, instance) {
    abytes(out, void 0, "output");
    const min = instance.outputLen;
    if (!(out.length >= min)) {
      throw new RangeError('"output" expected length >= ' + min);
    }
  }
  function clean(...arrays) {
    for (let i = 0; i < arrays.length; i++) {
      arrays[i].fill(0);
    }
  }
  function createView(arr) {
    return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
  }
  var hasHexBuiltin = /* @__PURE__ */ (() => (
    // @ts-ignore
    typeof Uint8Array.from([]).toHex === "function" && typeof Uint8Array.fromHex === "function"
  ))();
  var hexes = /* @__PURE__ */ Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
  function bytesToHex(bytes) {
    abytes(bytes);
    if (hasHexBuiltin)
      return bytes.toHex();
    const batch = [];
    let hex = "";
    for (const byte of bytes) {
      batch.push(hexes[byte]);
      if (batch.length === 4096) {
        hex += batch.join("");
        batch.length = 0;
      }
    }
    return hex + batch.join("");
  }
  function asciiToBase16(ch) {
    return ch >= 48 && ch <= 57 ? ch - 48 : ch >= 65 && ch <= 70 ? ch - (65 - 10) : ch >= 97 && ch <= 102 ? ch - (97 - 10) : void 0;
  }
  function hexToBytes(hex) {
    if (typeof hex !== "string")
      throw new TypeError("hex string expected, got " + typeof hex);
    if (hasHexBuiltin) {
      try {
        return Uint8Array.fromHex(hex);
      } catch (error) {
        if (error instanceof SyntaxError)
          throw new RangeError(error.message);
        throw error;
      }
    }
    const hl = hex.length;
    const al = hl / 2;
    if (hl % 2)
      throw new RangeError("hex string expected, got unpadded hex of length " + hl);
    const array = new Uint8Array(al);
    for (let ai = 0, hi = 0; ai < al; ai++, hi += 2) {
      const n1 = asciiToBase16(hex.charCodeAt(hi));
      const n2 = asciiToBase16(hex.charCodeAt(hi + 1));
      if (n1 === void 0 || n2 === void 0) {
        const char = hex[hi] + hex[hi + 1];
        throw new RangeError('hex string expected, got non-hex character "' + char + '" at index ' + hi);
      }
      array[ai] = n1 * 16 + n2;
    }
    return array;
  }
  function _hashOnce(hash, message) {
    try {
      _checkOutputLength(hash.outputLen);
      return hash.update(message).digest();
    } catch (error) {
      hash.destroy();
      throw error;
    }
  }
  function _digestOutput(hash) {
    let out;
    try {
      out = new Uint8Array(_checkOutputLength(hash.outputLen));
      hash.digestInto(out);
      return out;
    } catch (error) {
      if (out)
        clean(out);
      hash.destroy();
      throw error;
    }
  }
  function _wrapShortHash(stateful, maxLen, direct, onlyDefaultOpts = false) {
    const U8_PROTOTYPE = Uint8Array.prototype;
    const GET_PROTOTYPE = Object.getPrototypeOf;
    const IS_VIEW = ArrayBuffer.isView;
    const HAS_OWN = Object.prototype.hasOwnProperty;
    const GET_TAG = Object.getOwnPropertyDescriptor(GET_PROTOTYPE(U8_PROTOTYPE), Symbol.toStringTag).get;
    const oneShot = (msg, opts) => (
      // These intrinsic checks cannot invoke input-controlled code: Proxies fail isView before
      // getPrototypeOf, while subclasses, Buffer, cross-realm views, and forged metadata stay on the
      // stateful path. Passing all checks guarantees a plain Uint8Array, so abytes(msg) is skipped.
      onlyDefaultOpts && opts !== void 0 || !IS_VIEW(msg) || GET_PROTOTYPE(msg) !== U8_PROTOTYPE || GET_TAG.call(msg) !== "Uint8Array" || HAS_OWN.call(msg, "length") || HAS_OWN.call(msg, "buffer") || HAS_OWN.call(msg, "byteOffset") || HAS_OWN.call(msg, "byteLength") || msg.length > maxLen ? stateful(msg, opts) : direct(msg, msg.length)
    );
    return Object.freeze(Object.assign(oneShot, stateful));
  }
  function _initHasher(hashC, hashCons, info) {
    const tmp = hashCons(void 0);
    hashC.outputLen = tmp.outputLen;
    hashC.blockLen = tmp.blockLen;
    hashC.canXOF = tmp.canXOF;
    hashC.create = (opts) => hashCons(opts);
    if (info)
      Object.assign(hashC, info);
    return Object.freeze(hashC);
  }
  function _createHasher(hashCons, info) {
    const hashC = (msg, opts) => {
      const h = hashCons(opts);
      try {
        return h.update(msg).digest();
      } catch (error) {
        h.destroy();
        throw error;
      }
    };
    return _initHasher(hashC, hashCons, info);
  }
  function randomBytes(bytesLength = 32) {
    anumber(bytesLength, "bytesLength");
    const cr = typeof globalThis === "object" ? globalThis.crypto : null;
    if (typeof cr?.getRandomValues !== "function")
      throw new Error("crypto.getRandomValues must be defined");
    if (bytesLength > 65536)
      throw new RangeError(`"bytesLength" expected <= 65536, got ${bytesLength}`);
    return cr.getRandomValues(new Uint8Array(bytesLength));
  }
  var oidNist = (suffix) => ({
    // Current NIST hashAlgs suffixes used here fit in one DER subidentifier octet.
    // Larger suffix values would need base-128 OID encoding and a different length byte.
    oid: Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2, suffix])
  });

  // node_modules/@noble/hashes/_md.js
  var HashMD = class {
    constructor(blockLen, outputLen, padOffset, isLE2) {
      __publicField(this, "blockLen");
      __publicField(this, "outputLen");
      __publicField(this, "canXOF", false);
      __publicField(this, "padOffset");
      __publicField(this, "isLE");
      // For partial updates less than block size
      __publicField(this, "buffer");
      __publicField(this, "view");
      __publicField(this, "finished", false);
      __publicField(this, "length", 0);
      __publicField(this, "pos", 0);
      __publicField(this, "destroyed", false);
      anumber(blockLen, "blockLen");
      anumber(outputLen, "outputLen");
      anumber(padOffset, "padOffset");
      abool(isLE2, "isLE");
      this.blockLen = blockLen;
      this.outputLen = outputLen;
      this.padOffset = padOffset;
      this.isLE = isLE2;
      this.buffer = new Uint8Array(blockLen);
      this.view = createView(this.buffer);
    }
    update(data) {
      aexists(this);
      abytes(data);
      const { view, buffer, blockLen } = this;
      const len = data.length;
      let processed = false;
      for (let pos = 0; pos < len; ) {
        const take = Math.min(blockLen - this.pos, len - pos);
        if (take === blockLen) {
          if (len - pos < 2 * blockLen && data.byteLength - pos >= blockLen) {
            buffer.set(len === blockLen ? data : data.subarray(pos, pos + blockLen));
            this.process(view, 0);
            buffer.fill(0);
            pos += blockLen;
            processed = true;
            continue;
          }
          const dataView = createView(data);
          for (; blockLen <= len - pos; pos += blockLen)
            this.process(dataView, pos);
          processed = true;
          continue;
        }
        buffer.set(pos === 0 && take === len ? data : data.subarray(pos, pos + take), this.pos);
        this.pos += take;
        pos += take;
        if (this.pos === blockLen) {
          this.process(view, 0);
          this.pos = 0;
          processed = true;
        }
      }
      this.length += data.length;
      if (processed)
        this.roundClean();
      return this;
    }
    digestInto(out) {
      aexists(this);
      aoutput(out, this);
      this.finished = true;
      const { buffer, view, blockLen, isLE: isLE2 } = this;
      let { pos } = this;
      buffer[pos++] = 128;
      buffer.fill(0, pos);
      if (this.padOffset > blockLen - pos) {
        this.process(view, 0);
        buffer.fill(0);
      }
      setU64FromNum(view, blockLen - 8, this.length * 8, isLE2);
      this.process(view, 0);
      this.roundClean();
      const len = this.outputLen;
      const outLen = len / 4;
      const state = this.get();
      if (len % 4 || outLen > state.length)
        throw new Error("invalid outputLen");
      for (let i = 0, p = 0; i < outLen; i++, p += 4) {
        const w = state[i];
        if (isLE2) {
          out[p] = w;
          out[p + 1] = w >>> 8;
          out[p + 2] = w >>> 16;
          out[p + 3] = w >>> 24;
        } else {
          out[p] = w >>> 24;
          out[p + 1] = w >>> 16;
          out[p + 2] = w >>> 8;
          out[p + 3] = w;
        }
      }
    }
    digest() {
      const { buffer, outputLen } = this;
      this.digestInto(buffer);
      const res = buffer.slice(0, outputLen);
      this.destroy();
      return res;
    }
    _cloneIntoMeta(to) {
      const { buffer, length, finished, destroyed, pos } = this;
      to.destroyed = destroyed;
      to.finished = finished;
      to.length = length;
      to.pos = pos;
      if (pos)
        to.buffer.set(buffer);
      return to;
    }
    clone() {
      return this._cloneInto();
    }
  };
  function _primeRoots(out, fn, check) {
    let h = 0;
    for (let p = 2, i = 0; i < out.length; p++) {
      let d = 2;
      while (p % d)
        d++;
      if (d === p) {
        const w = fn(p) % 1 * 2 ** 32 | 0;
        out[i++] = w;
        h = (h << 5) - h + w | 0;
      }
    }
    if (h !== check)
      throw new Error("invalid SHA2 constants");
    return out;
  }
  var SHA256_IV = /* @__PURE__ */ _primeRoots(
    /* @__PURE__ */ new Uint32Array(8),
    Math.sqrt,
    -1516613119
  );

  // node_modules/@noble/hashes/sha2.js
  var SHA256_K = /* @__PURE__ */ _primeRoots(
    /* @__PURE__ */ new Int32Array(64),
    Math.cbrt,
    -366505483
  );
  var SHA256_W = /* @__PURE__ */ new Int32Array(/* @__PURE__ */ new ArrayBuffer(64));
  var sha256OneShotBusy = false;
  function setBig32(out, pos, word) {
    out[pos] = word >>> 24;
    out[pos + 1] = word >>> 16;
    out[pos + 2] = word >>> 8;
    out[pos + 3] = word;
  }
  var SHA256_S = /* @__PURE__ */ new Int32Array(8);
  function sha256Compress(S, W) {
    let A = S[0], B = S[1], C = S[2], D = S[3], E = S[4], F = S[5], G = S[6], H = S[7];
    let T1 = 0, T2 = 0;
    for (let i = 0; i < 64; i += 2) {
      const j = i & 15;
      let w0 = W[j];
      if (i >= 16) {
        const W15 = W[j + 1 & 15], W22 = W[j + 14 & 15];
        w0 = (w0 + ((W15 >>> 7 | W15 << 25) ^ (W15 >>> 18 | W15 << 14) ^ W15 >>> 3) | 0) + (W[j + 9 & 15] + ((W22 >>> 17 | W22 << 15) ^ (W22 >>> 19 | W22 << 13) ^ W22 >>> 10) | 0) | 0;
        W[j] = w0;
      }
      T1 = ((H + SHA256_K[i] | 0) + w0 | 0) + (G ^ E & (F ^ G)) | 0;
      T1 = T1 + ((E >>> 6 | E << 26) ^ (E >>> 11 | E << 21) ^ (E >>> 25 | E << 7)) | 0;
      T2 = ((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + (A & B ^ C & (A ^ B)) | 0;
      H = G;
      G = F;
      F = E;
      E = D + T1 | 0;
      D = C;
      C = B;
      B = A;
      A = T1 + T2 | 0;
      const j1 = i + 1 & 15;
      let w1 = W[j1];
      if (i >= 16) {
        const W15 = W[j1 + 1 & 15], W22 = W[j1 + 14 & 15];
        w1 = (w1 + ((W15 >>> 7 | W15 << 25) ^ (W15 >>> 18 | W15 << 14) ^ W15 >>> 3) | 0) + (W[j1 + 9 & 15] + ((W22 >>> 17 | W22 << 15) ^ (W22 >>> 19 | W22 << 13) ^ W22 >>> 10) | 0) | 0;
        W[j1] = w1;
      }
      T1 = ((H + SHA256_K[i + 1] | 0) + w1 | 0) + (G ^ E & (F ^ G)) | 0;
      T1 = T1 + ((E >>> 6 | E << 26) ^ (E >>> 11 | E << 21) ^ (E >>> 25 | E << 7)) | 0;
      T2 = ((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + (A & B ^ C & (A ^ B)) | 0;
      H = G;
      G = F;
      F = E;
      E = D + T1 | 0;
      D = C;
      C = B;
      B = A;
      A = T1 + T2 | 0;
    }
    S[0] = A + S[0] | 0;
    S[1] = B + S[1] | 0;
    S[2] = C + S[2] | 0;
    S[3] = D + S[3] | 0;
    S[4] = E + S[4] | 0;
    S[5] = F + S[5] | 0;
    S[6] = G + S[6] | 0;
    S[7] = H + S[7] | 0;
  }
  function sha256OneShotCore(input, len, IV, outputLen, W, S) {
    S.set(IV);
    for (let start = 0; ; start += 64) {
      const blockLen = Math.min(64, Math.max(0, len - start));
      let pos = 0;
      for (; pos + 4 <= blockLen; pos += 4) {
        const offset = start + pos;
        W[pos >>> 2] = input[offset] << 24 | input[offset + 1] << 16 | input[offset + 2] << 8 | input[offset + 3];
      }
      for (let i = pos >>> 2; i < 16; i++)
        W[i] = 0;
      let word = 0;
      let shift = 24;
      for (; pos < blockLen; pos++, shift -= 8)
        word |= input[start + pos] << shift;
      if (len >= start && blockLen < 64)
        W[pos >>> 2] = word | 128 << shift;
      const last = len - start < 56;
      if (last)
        W[15] = len * 8;
      sha256Compress(S, W);
      if (last)
        break;
    }
    const out = new Uint8Array(outputLen);
    for (let pos = 0; pos < outputLen; pos += 4)
      setBig32(out, pos, S[pos >>> 2]);
    return out;
  }
  function sha256HashOneShot(input, len, IV, outputLen) {
    const shared = !sha256OneShotBusy;
    const W = shared ? SHA256_W : new Int32Array(16);
    const S = shared ? SHA256_S : new Int32Array(8);
    if (shared)
      sha256OneShotBusy = true;
    try {
      return sha256OneShotCore(input, len, IV, outputLen, W, S);
    } finally {
      for (let i = 0; i < 16; i++)
        W[i] = 0;
      for (let i = 0; i < 8; i++)
        S[i] = 0;
      if (shared)
        sha256OneShotBusy = false;
    }
  }
  function sha256Wrap(stateful, IV) {
    const outputLen = stateful.outputLen;
    return _wrapShortHash(stateful, 119, (input, len) => sha256HashOneShot(input, len, IV, outputLen));
  }
  var SHA2_32B = class extends HashMD {
    constructor(outputLen, IV) {
      super(64, outputLen, 8, false);
      // Chaining value in one Int32Array(8), updated in place by the shared sha256Compress().
      __publicField(this, "S");
      const S = new Int32Array(8);
      S.set(IV);
      this.S = S;
    }
    get() {
      return this.S;
    }
    _cloneInto(to) {
      (to || (to = new this.constructor())).S.set(this.S);
      return this._cloneIntoMeta(to);
    }
    process(view, offset) {
      for (let i = 0; i < 16; i++, offset += 4)
        SHA256_W[i] = view.getInt32(offset, false);
      sha256Compress(this.S, SHA256_W);
    }
    roundClean() {
      for (let i = 0; i < 16; i++)
        SHA256_W[i] = 0;
    }
    destroy() {
      this.destroyed = true;
      this.buffer.fill(0);
      for (let i = 0; i < 8; i++)
        this.S[i] = 0;
    }
  };
  var _SHA256 = class extends SHA2_32B {
    constructor() {
      super(32, SHA256_IV);
    }
  };
  var sha256 = /* @__PURE__ */ sha256Wrap(
    /* @__PURE__ */ _createHasher(() => new _SHA256(), /* @__PURE__ */ oidNist(1)),
    SHA256_IV
  );

  // node_modules/@noble/curves/utils.js
  function aarray(item, title, inner = () => {
  }) {
    if (!Array.isArray(item))
      throw new TypeError(`"${title}" expected array, got type=${typeof item}`);
    for (let i = 0; i < item.length; i++)
      inner(item[i], `${title}[${i}]`);
    return item;
  }
  var abytes2 = (value, length, title) => abytes(value, length, title);
  var anumber2 = anumber;
  function aobject(value, title = "object") {
    if (value === null || typeof value !== "object" || Array.isArray(value) || ArrayBuffer.isView(value) || Object.prototype.toString.call(value) !== "[object Object]")
      throw new TypeError(title === "object" ? "expected valid options object" : `"${title}" expected object, got type=${typeof value}`);
    return value;
  }
  var hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function _getOwnOption(options, key) {
    const o = options;
    if (hasOwn(o, key))
      return options[key];
    if (!(key in o))
      return void 0;
    for (let p = Object.getPrototypeOf(o); p !== null; p = Object.getPrototypeOf(p)) {
      if (!hasOwn(p, key))
        continue;
      if (p === Object.prototype)
        return void 0;
      throw new TypeError(`param "${String(key)}" is invalid: expected own property`);
    }
    return void 0;
  }
  function afunction(value, title) {
    if (typeof value !== "function")
      throw new TypeError(`"${title}" is invalid: expected function, got ${typeof value}`);
    return value;
  }
  var bytesToHex2 = bytesToHex;
  var hexToBytes2 = (hex) => hexToBytes(hex);
  var isBytes2 = isBytes;
  var randomBytes2 = (bytesLength) => randomBytes(bytesLength);
  var _0n = /* @__PURE__ */ BigInt(0);
  var _1n = /* @__PURE__ */ BigInt(1);
  var atitle2 = (title) => title ? `"${title}" ` : "";
  function abool2(value, title = "") {
    if (typeof value !== "boolean")
      throw new TypeError(atitle2(title) + "expected boolean, got type=" + typeof value);
    return value;
  }
  function abignumber(n) {
    if (typeof n === "bigint") {
      if (!isPosBig(n))
        throw new RangeError("positive bigint expected, got " + n);
    } else
      anumber2(n);
    return n;
  }
  function asafenumber(value, title = "") {
    if (typeof value !== "number") {
      const prefix = title && `"${title}" `;
      throw new TypeError(prefix + "expected number, got type=" + typeof value);
    }
    if (!Number.isSafeInteger(value)) {
      const prefix = title && `"${title}" `;
      throw new RangeError(prefix + "expected safe integer, got " + value);
    }
  }
  function hexToNumber(hex) {
    if (typeof hex !== "string")
      throw new TypeError("hex string expected, got " + typeof hex);
    return hex === "" ? _0n : BigInt("0x" + hex);
  }
  function bytesToNumberBE(bytes) {
    return hexToNumber(bytesToHex(bytes));
  }
  function bytesToNumberLE(bytes) {
    return hexToNumber(bytesToHex(copyBytes(abytes(bytes)).reverse()));
  }
  function numberToBytesBE(n, len) {
    anumber(len);
    if (len === 0)
      throw new Error("zero output length is invalid");
    n = abignumber(n);
    const expectedLen = len * 2;
    const hex = n.toString(16);
    if (hex.length > expectedLen)
      throw new RangeError("number is too large");
    return hexToBytes(hex.padStart(expectedLen, "0"));
  }
  function numberToBytesLE(n, len) {
    return numberToBytesBE(n, len).reverse();
  }
  function copyBytes(bytes) {
    return Uint8Array.from(abytes2(bytes));
  }
  function isPosBig(n) {
    return typeof n === "bigint" && _0n <= n;
  }
  function inRange(n, min, max) {
    return isPosBig(n) && isPosBig(min) && isPosBig(max) && min <= n && n < max;
  }
  function aInRange(title, n, min, max) {
    if (!inRange(n, min, max))
      throw new RangeError("expected valid " + title + ": " + min + " <= n < " + max + ", got " + n);
  }
  function bitLen(n) {
    if (n < _0n)
      throw new Error("expected non-negative bigint, got " + n);
    return n === _0n ? 0 : n.toString(2).length;
  }
  var bitMask = (n) => {
    anumber2(n, "n");
    return (_1n << BigInt(n)) - _1n;
  };
  function validateObject(object, fields = {}, optFields = {}, title = "object") {
    aobject(object, title);
    aobject(fields, "fields");
    aobject(optFields, "optFields");
    function checkField(fieldName, expectedType, isOpt) {
      const label = title === "object" ? `param "${String(fieldName)}"` : `"${title}.${String(fieldName)}"`;
      let val;
      if (!isOpt && expectedType === "function") {
        val = object[fieldName];
      } else {
        try {
          val = _getOwnOption(object, fieldName);
        } catch {
          throw new TypeError(`${label} is invalid: expected own property`);
        }
      }
      if (isOpt && val === void 0)
        return;
      const current = typeof val;
      if (current !== expectedType || val === null)
        throw new TypeError(`${label} is invalid: expected ${expectedType}, got ${current}`);
    }
    const iter = (f, isOpt) => Object.entries(f).forEach(([k, v]) => checkField(k, v, isOpt));
    iter(fields, false);
    iter(optFields, true);
  }

  // node_modules/@noble/curves/abstract/modular.js
  var _0n2 = /* @__PURE__ */ BigInt(0);
  var _1n2 = /* @__PURE__ */ BigInt(1);
  var _2n = /* @__PURE__ */ BigInt(2);
  var _3n = /* @__PURE__ */ BigInt(3);
  var _4n = /* @__PURE__ */ BigInt(4);
  var _5n = /* @__PURE__ */ BigInt(5);
  var _7n = /* @__PURE__ */ BigInt(7);
  var _8n = /* @__PURE__ */ BigInt(8);
  var _9n = /* @__PURE__ */ BigInt(9);
  var _15n = /* @__PURE__ */ BigInt(15);
  var _16n = /* @__PURE__ */ BigInt(16);
  var POW_WINDOWED_MIN = /* @__PURE__ */ BigInt("0x10000000000000000");
  function mod(a, b) {
    if (b <= _0n2)
      throw new Error("mod: expected positive modulus, got " + b);
    const result = a % b;
    return result >= _0n2 ? result : b + result;
  }
  function pow(num, power, modulo) {
    if (modulo <= _1n2)
      throw new Error("pow: expected modulus > 1, got " + modulo);
    if (typeof power !== "bigint")
      throw new TypeError("invalid exponent: expected bigint, got " + typeof power);
    if (power < _0n2)
      throw new Error("invalid exponent, negatives unsupported");
    if (power === _0n2)
      return _1n2;
    if (power === _1n2)
      return num;
    let d = num % modulo;
    if (d < _0n2)
      d += modulo;
    if (power < POW_WINDOWED_MIN) {
      let p2 = _1n2;
      while (power > _0n2) {
        if (power & _1n2)
          p2 = p2 * d % modulo;
        d = d * d % modulo;
        power >>= _1n2;
      }
      return p2;
    }
    const digits = [];
    while (power > _0n2) {
      digits.push(Number(power & _15n));
      power >>= _4n;
    }
    const table = new Array(16);
    table[0] = _1n2;
    table[1] = d;
    for (let i = 2; i < 16; i++)
      table[i] = table[i - 1] * d % modulo;
    let p = table[digits[digits.length - 1]];
    for (let w = digits.length - 2; w >= 0; w--) {
      p = p * p % modulo;
      p = p * p % modulo;
      p = p * p % modulo;
      p = p * p % modulo;
      const digit = digits[w];
      if (digit !== 0)
        p = p * table[digit] % modulo;
    }
    return p;
  }
  function pow2(x, power, modulo) {
    if (modulo <= _1n2)
      throw new Error("pow2: expected modulus > 1, got " + modulo);
    if (power < _0n2)
      throw new Error("pow2: expected non-negative exponent, got " + power);
    let res = x;
    while (power-- > _0n2) {
      res *= res;
      res %= modulo;
    }
    return res;
  }
  function invert(number, modulo) {
    if (number === _0n2)
      throw new Error("invert: expected non-zero number");
    if (modulo <= _1n2)
      throw new Error("invert: expected modulus > 1, got " + modulo);
    let a = mod(number, modulo);
    let b = modulo;
    let x = _0n2, u = _1n2;
    while (a !== _0n2) {
      const q = b / a;
      const r = b - a * q;
      const m = x - u * q;
      b = a, a = r, x = u, u = m;
    }
    const gcd = b;
    if (gcd !== _1n2)
      throw new Error("invert: does not exist");
    return mod(x, modulo);
  }
  function assertIsSquare(Fp, root, n) {
    const F = Fp;
    if (!F.eql(F.sqr(root), n))
      throw new Error("Cannot find square root");
  }
  function aoddModulus(order, fnName) {
    if ((order & _1n2) === _0n2)
      throw new Error(fnName + ": expected odd modulus, got " + order);
  }
  function sqrt3mod4(Fp, n) {
    const F = Fp;
    const p1div4 = (F.ORDER + _1n2) / _4n;
    const root = F.pow(n, p1div4);
    assertIsSquare(F, root, n);
    return root;
  }
  function sqrt5mod8(Fp, n) {
    const F = Fp;
    const p5div8 = (F.ORDER - _5n) / _8n;
    const n2 = F.mul(n, _2n);
    const v = F.pow(n2, p5div8);
    const nv = F.mul(n, v);
    const i = F.mul(F.mul(nv, _2n), v);
    const root = F.mul(nv, F.sub(i, F.ONE));
    assertIsSquare(F, root, n);
    return root;
  }
  function sqrt9mod16(P) {
    const Fp_ = Field(P);
    const tn = tonelliShanks(P);
    const c1 = tn(Fp_, Fp_.neg(Fp_.ONE));
    const c2 = tn(Fp_, c1);
    const c3 = tn(Fp_, Fp_.neg(c1));
    const c4 = (P + _7n) / _16n;
    return ((Fp, n) => {
      const F = Fp;
      let tv1 = F.pow(n, c4);
      let tv2 = F.mul(tv1, c1);
      const tv3 = F.mul(tv1, c2);
      const tv4 = F.mul(tv1, c3);
      const e1 = F.eql(F.sqr(tv2), n);
      const e2 = F.eql(F.sqr(tv3), n);
      tv1 = F.cmov(tv1, tv2, e1);
      tv2 = F.cmov(tv4, tv3, e2);
      const e3 = F.eql(F.sqr(tv2), n);
      const root = F.cmov(tv1, tv2, e3);
      assertIsSquare(F, root, n);
      return root;
    });
  }
  function tonelliShanks(P) {
    if (P < _3n)
      throw new Error("sqrt is not defined for small field");
    aoddModulus(P, "tonelliShanks");
    let Q = P - _1n2;
    let S = 0;
    while (Q % _2n === _0n2) {
      Q /= _2n;
      S++;
    }
    let Z = _2n;
    const _Fp = Field(P);
    while (FpLegendre(_Fp, Z) === 1) {
      if (Z++ > 1e3)
        throw new Error("Cannot find square root: probably non-prime P");
    }
    if (S === 1)
      return sqrt3mod4;
    let cc = _Fp.pow(Z, Q);
    const Q1div2 = (Q + _1n2) / _2n;
    return function tonelliSlow(Fp, n) {
      const F = Fp;
      if (F.is0(n))
        return n;
      if (FpLegendre(F, n) !== 1)
        throw new Error("Cannot find square root");
      let M = S;
      let c = F.mul(F.ONE, cc);
      let t = F.pow(n, Q);
      let R = F.pow(n, Q1div2);
      while (!F.eql(t, F.ONE)) {
        if (F.is0(t))
          throw new Error("Cannot find square root: probably non-prime P");
        let i = 1;
        let t_tmp = F.sqr(t);
        while (!F.eql(t_tmp, F.ONE)) {
          i++;
          t_tmp = F.sqr(t_tmp);
          if (i === M)
            throw new Error("Cannot find square root");
        }
        const exponent = _1n2 << BigInt(M - i - 1);
        const b = F.pow(c, exponent);
        M = i;
        c = F.sqr(b);
        t = F.mul(t, c);
        R = F.mul(R, b);
      }
      return R;
    };
  }
  function FpSqrt(P) {
    aoddModulus(P, "Fp.sqrt");
    if (P % _4n === _3n)
      return sqrt3mod4;
    if (P % _8n === _5n)
      return sqrt5mod8;
    if (P % _16n === _9n)
      return sqrt9mod16(P);
    return tonelliShanks(P);
  }
  var isNegativeLE = (num, modulo) => (mod(num, modulo) & _1n2) === _1n2;
  var FIELD_FIELDS = [
    "create",
    "isValid",
    "is0",
    "neg",
    "inv",
    "sqrt",
    "sqr",
    "eql",
    "add",
    "sub",
    "mul",
    "pow",
    "div",
    "addN",
    "subN",
    "mulN",
    "sqrN"
  ];
  function validateField(field) {
    aobject(field, "field");
    if (typeof field.ORDER !== "bigint")
      throw new TypeError('param "ORDER" is invalid: expected bigint, got ' + typeof field.ORDER);
    asafenumber(field.BYTES, "BYTES");
    asafenumber(field.BITS, "BITS");
    for (const name of FIELD_FIELDS)
      afunction(field[name], "field." + name);
    if (field.BYTES < 1 || field.BITS < 1)
      throw new Error("invalid field: expected BYTES/BITS > 0");
    if (field.ORDER <= _1n2)
      throw new Error("invalid field: expected ORDER > 1, got " + field.ORDER);
    return field;
  }
  function FpInvertBatch(Fp, nums, passZero = false) {
    validateField(Fp);
    aarray(nums, "nums");
    abool2(passZero, "passZero");
    const F = Fp;
    const inverted = new Array(nums.length).fill(passZero ? F.ZERO : void 0);
    const multipliedAcc = nums.reduce((acc, num, i) => {
      if (F.is0(num))
        return acc;
      inverted[i] = acc;
      return F.mul(acc, num);
    }, F.ONE);
    const invertedAcc = F.inv(multipliedAcc);
    nums.reduceRight((acc, num, i) => {
      if (F.is0(num))
        return acc;
      inverted[i] = F.mul(acc, inverted[i]);
      return F.mul(acc, num);
    }, invertedAcc);
    return inverted;
  }
  function FpLegendre(Fp, n) {
    validateField(Fp);
    const F = Fp;
    aoddModulus(F.ORDER, "FpLegendre");
    const p1mod2 = (F.ORDER - _1n2) / _2n;
    const powered = F.pow(n, p1mod2);
    const yes = F.eql(powered, F.ONE);
    const zero = F.eql(powered, F.ZERO);
    const no = F.eql(powered, F.neg(F.ONE));
    if (!yes && !zero && !no)
      throw new Error("invalid Legendre symbol result");
    return yes ? 1 : zero ? 0 : -1;
  }
  function nLength(n, nBitLength) {
    if (nBitLength !== void 0)
      anumber2(nBitLength);
    if (n <= _0n2)
      throw new Error("invalid n length: expected positive n, got " + n);
    if (nBitLength !== void 0 && nBitLength < 1)
      throw new Error("invalid n length: expected positive bit length, got " + nBitLength);
    const bits = bitLen(n);
    if (nBitLength !== void 0 && nBitLength < bits)
      throw new Error(`invalid n length: expected nBitLength (${nBitLength}) >= bitLen(n) (${bits})`);
    const _nBitLength = nBitLength !== void 0 ? nBitLength : bits;
    const nByteLength = Math.ceil(_nBitLength / 8);
    return { nBitLength: _nBitLength, nByteLength };
  }
  var FIELD_SQRT = /* @__PURE__ */ new WeakMap();
  var _Field = class {
    constructor(ORDER, opts = {}) {
      __publicField(this, "ORDER");
      __publicField(this, "BITS");
      __publicField(this, "BYTES");
      __publicField(this, "isLE");
      __publicField(this, "ZERO", _0n2);
      __publicField(this, "ONE", _1n2);
      __publicField(this, "_lengths");
      __publicField(this, "_mod");
      if (ORDER <= _1n2)
        throw new Error("invalid field: expected ORDER > 1, got " + ORDER);
      let _nbitLength = void 0;
      this.isLE = false;
      validateObject(opts, {}, {
        BITS: "number",
        sqrt: "function",
        isLE: "boolean",
        allowedLengths: "object",
        modFromBytes: "boolean"
      });
      const BITS = _getOwnOption(opts, "BITS");
      const sqrt = _getOwnOption(opts, "sqrt");
      const isLE2 = _getOwnOption(opts, "isLE");
      const allowedLengths = _getOwnOption(opts, "allowedLengths");
      const modFromBytes = _getOwnOption(opts, "modFromBytes");
      if (typeof BITS === "number")
        _nbitLength = BITS;
      if (typeof sqrt === "function")
        Object.defineProperty(this, "sqrt", { value: sqrt, enumerable: true });
      if (typeof isLE2 === "boolean")
        this.isLE = isLE2;
      if (allowedLengths)
        this._lengths = Object.freeze(allowedLengths.slice());
      if (typeof modFromBytes === "boolean")
        this._mod = modFromBytes;
      const { nBitLength, nByteLength } = nLength(ORDER, _nbitLength);
      if (nByteLength > 2048)
        throw new Error("invalid field: expected ORDER of <= 2048 bytes");
      this.ORDER = ORDER;
      this.BITS = nBitLength;
      this.BYTES = nByteLength;
      Object.freeze(this);
    }
    create(num) {
      return mod(num, this.ORDER);
    }
    isValid(num) {
      if (typeof num !== "bigint")
        throw new TypeError("invalid field element: expected bigint, got " + typeof num);
      return _0n2 <= num && num < this.ORDER;
    }
    is0(num) {
      return num === _0n2;
    }
    // is valid and invertible
    isValidNot0(num) {
      return !this.is0(num) && this.isValid(num);
    }
    isOdd(num) {
      return (num & _1n2) === _1n2;
    }
    neg(num) {
      return mod(-num, this.ORDER);
    }
    eql(lhs, rhs) {
      return lhs === rhs;
    }
    sqr(num) {
      return mod(num * num, this.ORDER);
    }
    add(lhs, rhs) {
      return mod(lhs + rhs, this.ORDER);
    }
    sub(lhs, rhs) {
      return mod(lhs - rhs, this.ORDER);
    }
    mul(lhs, rhs) {
      return mod(lhs * rhs, this.ORDER);
    }
    pow(num, power) {
      return pow(num, power, this.ORDER);
    }
    div(lhs, rhs) {
      return mod(lhs * invert(rhs, this.ORDER), this.ORDER);
    }
    // Same as above, but doesn't normalize
    sqrN(num) {
      return num * num;
    }
    addN(lhs, rhs) {
      return lhs + rhs;
    }
    subN(lhs, rhs) {
      return lhs - rhs;
    }
    mulN(lhs, rhs) {
      return lhs * rhs;
    }
    inv(num) {
      return invert(num, this.ORDER);
    }
    sqrt(num) {
      let sqrt = FIELD_SQRT.get(this);
      if (!sqrt)
        FIELD_SQRT.set(this, sqrt = FpSqrt(this.ORDER));
      return sqrt(this, num);
    }
    toBytes(num) {
      return this.isLE ? numberToBytesLE(num, this.BYTES) : numberToBytesBE(num, this.BYTES);
    }
    fromBytes(bytes, skipValidation = false) {
      abytes2(bytes);
      abool2(skipValidation, "skipValidation");
      const { _lengths: allowedLengths, BYTES, isLE: isLE2, ORDER, _mod: modFromBytes } = this;
      if (allowedLengths) {
        if (bytes.length < 1 || !allowedLengths.includes(bytes.length) || bytes.length > BYTES) {
          throw new Error("Field.fromBytes: expected " + allowedLengths + " bytes, got " + bytes.length);
        }
        const padded = new Uint8Array(BYTES);
        padded.set(bytes, isLE2 ? 0 : padded.length - bytes.length);
        bytes = padded;
      }
      if (bytes.length !== BYTES)
        throw new Error("Field.fromBytes: expected " + BYTES + " bytes, got " + bytes.length);
      let scalar = isLE2 ? bytesToNumberLE(bytes) : bytesToNumberBE(bytes);
      if (modFromBytes)
        scalar = mod(scalar, ORDER);
      if (!skipValidation) {
        if (!this.isValid(scalar))
          throw new Error("invalid field element: outside of range 0..ORDER");
      }
      return scalar;
    }
    // TODO: we don't need it here, move out to separate fn
    invertBatch(lst) {
      return FpInvertBatch(this, lst, true);
    }
    // We can't move this out because Fp6, Fp12 implement it
    // and it's unclear what to return in there.
    cmov(a, b, condition) {
      abool2(condition, "condition");
      return condition ? b : a;
    }
  };
  function Field(ORDER, opts = {}) {
    Object.freeze(_Field.prototype);
    return new _Field(ORDER, opts);
  }

  // node_modules/@noble/curves/abstract/curve.js
  var _0n3 = /* @__PURE__ */ BigInt(0);
  var _1n3 = /* @__PURE__ */ BigInt(1);
  var _4n2 = /* @__PURE__ */ BigInt(4);
  var BLIND_BYTES = 16;
  var BLIND_BITS = 128;
  var FW_WINDOW = 5;
  var TABLE_BYTES_MAX = /* @__PURE__ */ (() => 2 ** 31)();
  function validatePointCons(Point) {
    const pc = Point;
    if (typeof pc !== "function")
      throw new TypeError('"Point" expected constructor, got type=' + typeof Point);
    afunction(pc.fromAffine, "Point.fromAffine");
    afunction(pc.fromBytes, "Point.fromBytes");
    afunction(pc.fromHex, "Point.fromHex");
    aobject(pc.BASE, "Point.BASE");
    aobject(pc.ZERO, "Point.ZERO");
    validateField(pc.Fp);
    validateField(pc.Fn);
  }
  function normalizeZ(c, points) {
    validatePointCons(c);
    validateMSMPoints(points, c);
    const invertedZs = FpInvertBatch(c.Fp, points.map((p) => p.Z));
    return points.map((p, i) => c.fromAffine(p.toAffine(invertedZs[i])));
  }
  function validateW(W, bits, min = 1) {
    anumber2(W, "windowSize");
    if (W < min || W > bits)
      throw new RangeError("invalid window size, expected [" + min + ".." + bits + "], got W=" + W);
  }
  function validateTableBytes(numPoints, fpBytes) {
    const bytes = numPoints * (4 * fpBytes + 128);
    if (bytes > TABLE_BYTES_MAX)
      throw new RangeError("invalid window size: table would need ~" + Math.ceil(bytes / 2 ** 20) + " MiB, max " + TABLE_BYTES_MAX / 2 ** 20 + " MiB");
  }
  function probeRandomBytes(randomBytes3, length) {
    if (randomBytes3 === void 0)
      return void 0;
    afunction(randomBytes3, "randomBytes");
    try {
      const probe = randomBytes3(length);
      if (!isBytes2(probe) || probe.length !== length)
        return void 0;
    } catch {
      return void 0;
    }
    return randomBytes3;
  }
  function validateMSMPoints(points, c) {
    aarray(points, "points");
    points.forEach((p, i) => {
      if (!(p instanceof c))
        throw new Error("invalid point at index " + i);
    });
  }
  function validateMSMScalars(scalars, field, maxScalar) {
    if (!Array.isArray(scalars))
      throw new Error("array of scalars expected");
    scalars.forEach((s, i) => {
      const ok = maxScalar === void 0 ? field.isValid(s) : isPosBig(s) && s < maxScalar;
      if (!ok)
        throw new Error("invalid scalar at index " + i);
    });
  }
  var pointWindowSizes = /* @__PURE__ */ new WeakMap();
  function getWindowSize(P) {
    return pointWindowSizes.get(P) || 1;
  }
  function oddMultiples(p, size) {
    const dbl = p.double();
    const t = [p];
    for (let j = 1; j < size; j++)
      t.push(t[j - 1].add(dbl));
    return t;
  }
  function wnafDigits(n, W) {
    const size = 2 ** W;
    const half = size / 2;
    const mask = BigInt(size - 1);
    const d = [];
    while (n > _0n3) {
      let w = 0;
      if (n & _1n3) {
        w = Number(n & mask);
        if (w >= half)
          w -= size;
        n -= BigInt(w);
      }
      d.push(w);
      n >>= _1n3;
    }
    return d;
  }
  function signedWindowDigits(n, W, windows) {
    const size = 2 ** W;
    const half = size / 2;
    const mask = BigInt(size - 1);
    const shiftBy = BigInt(W);
    const d = [];
    for (let w = 0; w < windows; w++) {
      let v = Number(n & mask);
      n >>= shiftBy;
      if (v > half) {
        v -= size;
        n += _1n3;
      }
      d.push(v);
    }
    if (n !== _0n3)
      throw new Error("invalid wnaf");
    return d;
  }
  function wnafWalk(zero, tables, digits) {
    let max = 0;
    for (const d of digits)
      max = Math.max(max, d.length);
    let acc = zero;
    for (let bit = max - 1; bit >= 0; bit--) {
      if (bit !== max - 1)
        acc = acc.double();
      for (let i = 0; i < digits.length; i++) {
        const w = digits[i][bit];
        if (w) {
          const item = tables[i][Math.abs(w) - 1 >> 1];
          acc = acc.add(w < 0 ? item.negate() : item);
        }
      }
    }
    return acc;
  }
  var ScalarMultiplier = class {
    // Parametrized with a given Point class (not individual point)
    constructor(Point, randomBytes3) {
      __publicField(this, "Point");
      __publicField(this, "BASE");
      __publicField(this, "ZERO");
      __publicField(this, "randomBytes");
      __publicField(this, "wnafPrecomputes", /* @__PURE__ */ new WeakMap());
      __publicField(this, "baseCanBeBlinded");
      __publicField(this, "bits");
      validatePointCons(Point);
      this.randomBytes = probeRandomBytes(randomBytes3, BLIND_BYTES);
      this.Point = Point;
      this.BASE = Point.BASE;
      this.ZERO = Point.ZERO;
      this.bits = Point.Fn.BITS;
    }
    /**
     * Creates a signed fixed-window wNAF precomputation table: for every window w, the
     * multiples `[1..2^(W−1)]⋅2^(w⋅W)⋅P`, flattened. All doublings are baked into the table,
     * so cached multiplication is additions-only. `windows = ceil(bits/W) + 1`: the extra
     * window absorbs the final carry of signed-digit recoding.
     * For a 256-bit curve and W=6, the table is 44⋅32 = 1408 points.
     * @param point - Point instance
     * @param W - window size
     * @param bits - scalar bitlength the table must cover
     */
    buildWnafTable(point, W, bits) {
      const windows = Math.ceil(bits / W) + 1;
      const half = 2 ** (W - 1);
      const comp = [];
      let base = point;
      for (let w = 0; w < windows; w++) {
        let acc = base;
        for (let i = 0; i < half; i++) {
          comp.push(acc);
          acc = acc.add(base);
        }
        base = comp[comp.length - 1].double();
      }
      return { W, bits, windows, comp };
    }
    /**
     * Implements ec multiplication using precomputed signed fixed-window wNAF tables.
     * Constant-time: fixed window count with one table addition per window — zero digits feed
     * the fake accumulator — and no doublings; the lookup scans the whole window slice.
     * Scalar bounds are validated by the public entry points ({@link ScalarMultiplier.mulCT},
     * {@link ScalarMultiplier.mulCTBlinded}, {@link ScalarMultiplier.mulUnsafe});
     * signedWindowDigits throws if `n` exceeds the table.
     * @returns real and fake (for const-time) points
     */
    wnafCachedCT(precomputes, n) {
      const { W, windows, comp } = precomputes;
      const half = 2 ** (W - 1);
      const digits = signedWindowDigits(n, W, windows);
      let p = this.ZERO;
      let f = this.BASE;
      for (let w = 0; w < windows; w++) {
        const digit = digits[w];
        const start = w * half;
        const idx = Math.abs(digit) - 1;
        let sel = comp[start];
        for (let i = 1; i < half; i++)
          sel = i === idx ? comp[start + i] : sel;
        const neg = sel.negate();
        if (digit === 0)
          f = f.add(comp[start]);
        else
          p = p.add(digit < 0 ? neg : sel);
      }
      return { p, f };
    }
    // Cache key is point identity plus (W, bits); at most two entries exist per point (public-width
    // `Fn.BITS` and blinded `Fn.BITS + BLIND_BITS`). Callers must not reuse the same point with
    // incompatible `transform(...)` layouts and expect a separate cache entry.
    getWnafPrecomputes(W, point, bits, transform) {
      let entries = this.wnafPrecomputes.get(point);
      let comp = entries?.find((entry) => entry.W === W && entry.bits === bits);
      if (!comp) {
        comp = this.buildWnafTable(point, W, bits);
        if (typeof transform === "function")
          comp = { ...comp, comp: transform(comp.comp) };
        if (!entries) {
          entries = [];
          this.wnafPrecomputes.set(point, entries);
        }
        entries.push(comp);
      }
      return comp;
    }
    assertPoint(point) {
      if (!(point instanceof this.Point))
        throw new TypeError('"point" expected Point instance, got type=' + typeof point);
    }
    // Shared prologue of the constant-time entry points. Rejects scalar 0: in key/signature-style
    // callers a zero scalar means broken upstream plumbing, and concrete Points already reject it.
    // Uses inRange instead of Fn.isValidNot0: validateField() only certifies the arithmetic subset.
    validateMulInput(point, scalar) {
      this.assertPoint(point);
      if (!inRange(scalar, _1n3, this.Point.Fn.ORDER))
        throw new Error("invalid scalar");
    }
    // Constant-time dispatch shared by mulCT / mulCTBlinded. Un-precomputed points (W===1, e.g.
    // ECDH peer keys) skip building a throwaway cached table in favor of a small fixed-window
    // multiply. `n` must be < 2^bits.
    runCT(point, n, bits, transform) {
      const W = getWindowSize(point);
      if (W === 1)
        return this.fixedWindowCT(point, n, bits);
      return this.wnafCachedCT(this.getWnafPrecomputes(W, point, bits, transform), n);
    }
    mulCT(point, scalar, transform) {
      this.validateMulInput(point, scalar);
      return this.runCT(point, scalar, this.bits, transform);
    }
    mulCTBlinded(point, scalar, transform) {
      this.validateMulInput(point, scalar);
      if (this.randomBytes === void 0)
        throw new Error("randomBytes is required for scalar blinding");
      const bits = this.Point.Fn.BITS + BLIND_BITS;
      const blind = this.randomBytes(BLIND_BYTES);
      if (!isBytes2(blind) || blind.length !== BLIND_BYTES)
        throw new Error("randomBytes returned invalid byte array");
      blind[0] = blind[0] & 63 | 128;
      const n = scalar + bytesToNumberBE(blind) * this.Point.Fn.ORDER;
      return this.runCT(point, n, bits, transform);
    }
    /**
     * Constant-time multiplication `n*point` for an un-precomputed point, via a small fixed window.
     * A cached wNAF table only pays off when reused; a flat 2^FW_WINDOW table (`size-1` adds) is
     * far cheaper to build for a single use. The point-operation sequence is independent of `n`:
     * build the table, then per window exactly FW_WINDOW doublings, a data-oblivious scan over
     * every table entry, and one addition (adds the identity when the window digit is 0 — never
     * skipped).
     *
     * `n` must be `< 2^bits`. Assumes complete addition (adding the identity costs the same as any
     * add), which holds for the Weierstrass/Edwards point types used here. The table is left in
     * projective form (no normalizeZ): normalizing this small a table costs more than the
     * mixed-add savings it would buy for a single multiply.
     * @returns real point `p`; `f` duplicates it only to match {@link wnafCachedCT}'s return shape
     * (this path needs no fake accumulator — its op-count is already scalar-independent).
     */
    fixedWindowCT(point, n, bits) {
      const W = FW_WINDOW;
      const size = 1 << W;
      const mask = bitMask(W);
      const table = new Array(size);
      table[0] = this.ZERO;
      for (let i = 1; i < size; i++)
        table[i] = table[i - 1].add(point);
      const windows = Math.ceil(bits / W);
      let acc = this.ZERO;
      for (let window = windows - 1; window >= 0; window--) {
        if (window !== windows - 1)
          for (let d = 0; d < W; d++)
            acc = acc.double();
        const digit = Number(n >> BigInt(window * W) & mask);
        let sel = table[0];
        for (let i = 1; i < size; i++)
          sel = i === digit ? table[i] : sel;
        acc = acc.add(sel);
      }
      return { p: acc, f: acc };
    }
    shouldBlind(point, cofactor) {
      if (this.randomBytes === void 0)
        return false;
      if (cofactor === _1n3)
        return true;
      if (point !== this.BASE)
        return false;
      if (this.baseCanBeBlinded === void 0)
        this.baseCanBeBlinded = this.mulUnsafe(this.BASE, this.Point.Fn.ORDER).is0();
      return this.baseCanBeBlinded;
    }
    mulSecret(point, scalar, cofactor, transform) {
      return this.shouldBlind(point, cofactor) ? this.mulCTBlinded(point, scalar, transform) : this.mulCT(point, scalar, transform);
    }
    mulUnsafe(point, scalar, transform) {
      this.assertPoint(point);
      if (!isPosBig(scalar))
        throw new Error("invalid scalar");
      const W = getWindowSize(point);
      if (W === 1 || scalar >= this.Point.Fn.ORDER)
        return mulAddUnsafe(this.Point, [point], [scalar], true);
      const precomputes = this.getWnafPrecomputes(W, point, this.bits, transform);
      return this.wnafCachedCT(precomputes, scalar).p;
    }
    // Remembers the window size used for precomputed wNAF multiplication of the given point
    // and drops any previously built tables. Usually only the base point is precomputed.
    // W=1 resets the point to the un-precomputed (table-less) paths.
    // W is additionally capped so tables stay under ~2 GiB ({@link TABLE_BYTES_MAX}).
    setWindowSize(point, W) {
      this.assertPoint(point);
      validateW(W, this.bits);
      const windows = Math.ceil((this.bits + BLIND_BITS) / W) + 1;
      validateTableBytes(windows * 2 ** (W - 1), this.Point.Fp.BYTES);
      pointWindowSizes.set(point, W);
      this.wnafPrecomputes.delete(point);
    }
    // True when a window size is set: tables themselves are built lazily on first multiply.
    hasWindowSize(point) {
      return getWindowSize(point) !== 1;
    }
  };
  function mulAddUnsafe(c, points, scalars, allowOversized = false) {
    validatePointCons(c);
    validateMSMPoints(points, c);
    abool2(allowOversized, "allowOversized");
    validateMSMScalars(scalars, c.Fn, allowOversized ? c.Fn.ORDER ** _4n2 : void 0);
    if (points.length !== scalars.length)
      throw new Error("arrays of points and scalars must have equal length");
    const tables = points.map((p) => oddMultiples(p, 4));
    const digits = scalars.map((n) => wnafDigits(n, 4));
    return wnafWalk(c.ZERO, tables, digits);
  }
  function createField(order, field, isLE2) {
    if (field) {
      if (field.ORDER !== order)
        throw new Error("Field.ORDER must match order: Fp == p, Fn == n");
      validateField(field);
      return field;
    } else {
      return Field(order, { isLE: isLE2 });
    }
  }
  function createCurveFields(type, CURVE, curveOpts = {}, FpFnLE) {
    if (type !== "weierstrass" && type !== "edwards")
      throw new Error('expected curve type "weierstrass" or "edwards"');
    if (FpFnLE === void 0)
      FpFnLE = type === "edwards";
    if (!CURVE || typeof CURVE !== "object")
      throw new Error(`expected valid ${type} CURVE object`);
    validateObject(curveOpts);
    const _b = type === "weierstrass" ? "b" : "d";
    const own = {};
    for (const p of ["p", "n", "h", "Gx", "Gy", "a", _b]) {
      const val = _getOwnOption(CURVE, p);
      if (val !== void 0)
        own[p] = val;
    }
    for (const p of ["p", "n", "h"]) {
      const val = own[p];
      if (!(isPosBig(val) && val !== _0n3))
        throw new Error(`CURVE.${p} must be positive bigint`);
    }
    const Fp = createField(own.p, _getOwnOption(curveOpts, "Fp"), FpFnLE);
    const Fn = createField(own.n, _getOwnOption(curveOpts, "Fn"), FpFnLE);
    for (const p of ["Gx", "Gy", "a", _b]) {
      if (!Fp.isValid(own[p]))
        throw new Error(`CURVE.${p} must be valid field element of CURVE.Fp`);
    }
    CURVE = Object.freeze({ ...CURVE, ...own });
    return { CURVE, Fp, Fn };
  }
  function createKeygen(randomSecretKey, getPublicKey) {
    return function keygen(seed) {
      const secretKey = randomSecretKey(seed);
      return { secretKey, publicKey: getPublicKey(secretKey) };
    };
  }

  // node_modules/@noble/curves/abstract/edwards.js
  var _0n4 = /* @__PURE__ */ BigInt(0);
  var _1n4 = /* @__PURE__ */ BigInt(1);
  var _2n2 = /* @__PURE__ */ BigInt(2);
  var _4n3 = /* @__PURE__ */ BigInt(4);
  var _8n2 = /* @__PURE__ */ BigInt(8);
  function isEdValidXY(Fp, CURVE, x, y) {
    const x2 = Fp.sqr(x);
    const y2 = Fp.sqr(y);
    const left = Fp.add(Fp.mul(CURVE.a, x2), y2);
    const right = Fp.add(Fp.ONE, Fp.mul(CURVE.d, Fp.mul(x2, y2)));
    return Fp.eql(left, right);
  }
  function edwards(params, extraOpts = {}) {
    validateObject(extraOpts, {}, { FpFnLE: "boolean" }, "extraOpts");
    const opts = extraOpts;
    const validated = createCurveFields("edwards", params, opts, _getOwnOption(opts, "FpFnLE"));
    const { Fp, Fn } = validated;
    let CURVE = validated.CURVE;
    const { h: cofactor } = CURVE;
    if (FpLegendre(Fp, CURVE.a) !== 1)
      throw new Error("edwards: CURVE.a must be a square in Fp for complete addition formulas");
    if (FpLegendre(Fp, CURVE.d) !== -1)
      throw new Error("edwards: CURVE.d must be a non-square in Fp for complete addition formulas");
    validateObject(opts, {}, { uvRatio: "function", randomBytes: "function" });
    const randomBytes3 = _getOwnOption(opts, "randomBytes") ?? randomBytes2;
    const uvRatioOpt = _getOwnOption(opts, "uvRatio");
    const MASK = _2n2 << BigInt(Fp.BYTES * 8) - _1n4;
    if (!Fp.isLE)
      throw new RangeError("edwards: Fp must be little-endian");
    if (Fp.ORDER >= MASK >> _1n4)
      throw new RangeError("edwards: Fp needs a spare top bit for the sign of x, use wider Fp");
    function isOdd(n) {
      if (!Fp.isOdd)
        throw new Error("Field does not have .isOdd()");
      return Fp.isOdd(n);
    }
    const uvRatio2 = uvRatioOpt === void 0 ? (u, v) => {
      try {
        return { isValid: true, value: Fp.sqrt(Fp.div(u, v)) };
      } catch (e) {
        return { isValid: false, value: _0n4 };
      }
    } : uvRatioOpt;
    if (!isEdValidXY(Fp, CURVE, CURVE.Gx, CURVE.Gy))
      throw new Error("bad curve params: generator point");
    const mulA = Fp.eql(CURVE.a, Fp.neg(Fp.ONE)) ? (x) => Fp.neg(x) : Fp.eql(CURVE.a, Fp.ONE) ? (x) => x : (x) => Fp.mul(CURVE.a, x);
    function acoord(title, n, banZero = false) {
      const min = banZero ? _1n4 : _0n4;
      aInRange("coordinate " + title, n, min, Fp.ORDER);
      return n;
    }
    function aedpoint(other) {
      if (!(other instanceof Point))
        throw new Error("EdwardsPoint expected");
    }
    const _Point = class _Point {
      constructor(X, Y, Z, T) {
        __publicField(this, "X");
        __publicField(this, "Y");
        __publicField(this, "Z");
        __publicField(this, "T");
        this.X = acoord("x", X);
        this.Y = acoord("y", Y);
        this.Z = acoord("z", Z, true);
        this.T = acoord("t", T);
        Object.freeze(this);
      }
      static CURVE() {
        return CURVE;
      }
      /**
       * Create one extended Edwards point from affine coordinates.
       * Does NOT validate that the point is on-curve or torsion-free.
       * Use `.assertValidity()` on adversarial inputs.
       */
      static fromAffine(p) {
        if (p instanceof _Point)
          throw new Error("extended point not allowed");
        const { x, y } = p || {};
        acoord("x", x);
        acoord("y", y);
        return new _Point(x, y, Fp.ONE, Fp.mul(x, y));
      }
      // Uses algo from RFC8032 5.1.3.
      static fromBytes(bytes, zip215 = false) {
        const len = Fp.BYTES;
        const { a, d } = CURVE;
        bytes = copyBytes(abytes2(bytes, len, "point"));
        abool2(zip215, "zip215");
        const normed = copyBytes(bytes);
        const lastByte = bytes[len - 1];
        normed[len - 1] = lastByte & ~128;
        const y = bytesToNumberLE(normed);
        const max = zip215 ? MASK : Fp.ORDER;
        aInRange("point.y", y, _0n4, max);
        const y2 = Fp.sqr(y);
        const u = Fp.sub(y2, Fp.ONE);
        const v = Fp.sub(Fp.mulN(d, y2), a);
        let { isValid, value: x } = uvRatio2(u, v);
        if (!isValid)
          throw new RangeError("bad point: invalid y coordinate");
        const isXOdd = isOdd(x);
        const isLastByteOdd = (lastByte & 128) !== 0;
        if (!zip215 && Fp.is0(x) && isLastByteOdd)
          throw new RangeError("bad point: x=0 and x_0=1");
        if (isLastByteOdd !== isXOdd)
          x = Fp.neg(x);
        return _Point.fromAffine({ x, y: zip215 ? Fp.create(y) : y });
      }
      static fromHex(hex, zip215 = false) {
        return _Point.fromBytes(hexToBytes2(hex), zip215);
      }
      get x() {
        return this.toAffine().x;
      }
      get y() {
        return this.toAffine().y;
      }
      precompute(windowSize = 6, isLazy = true) {
        abool2(isLazy, "isLazy");
        wnaf.setWindowSize(this, windowSize);
        if (!isLazy)
          this.multiply(_2n2);
        return this;
      }
      // Useful in fromAffine() - not for fromBytes(), which always created valid points.
      assertValidity() {
        const p = this;
        const { a, d } = CURVE;
        if (p.is0())
          throw new RangeError("bad point: ZERO");
        const { X, Y, Z, T } = p;
        const X2 = Fp.sqr(X);
        const Y2 = Fp.sqr(Y);
        const Z2 = Fp.sqr(Z);
        const Z4 = Fp.sqr(Z2);
        const aX2 = Fp.mul(X2, a);
        const left = Fp.mul(Fp.add(aX2, Y2), Z2);
        const right = Fp.add(Z4, Fp.mul(d, Fp.mul(X2, Y2)));
        if (!Fp.eql(left, right))
          throw new RangeError("bad point: equation left != right (1)");
        const XY = Fp.mul(X, Y);
        const ZT = Fp.mul(Z, T);
        if (!Fp.eql(XY, ZT))
          throw new RangeError("bad point: equation left != right (2)");
      }
      // Compare one point to another.
      equals(other) {
        aedpoint(other);
        const { X: X1, Y: Y1, Z: Z1 } = this;
        const { X: X2, Y: Y2, Z: Z2 } = other;
        const X1Z2 = Fp.mul(X1, Z2);
        const X2Z1 = Fp.mul(X2, Z1);
        const Y1Z2 = Fp.mul(Y1, Z2);
        const Y2Z1 = Fp.mul(Y2, Z1);
        return Fp.eql(X1Z2, X2Z1) && Fp.eql(Y1Z2, Y2Z1);
      }
      is0() {
        return this.equals(_Point.ZERO);
      }
      negate() {
        return new _Point(Fp.neg(this.X), this.Y, this.Z, Fp.neg(this.T));
      }
      // Fast algo for doubling Extended Point.
      // https://hyperelliptic.org/EFD/g1p/auto-twisted-extended.html#doubling-dbl-2008-hwcd
      // Cost: 4M + 4S + 1*a + 6add + 1*2.
      double() {
        const { X: X1, Y: Y1, Z: Z1 } = this;
        const A = Fp.sqr(X1);
        const B = Fp.sqr(Y1);
        const C = Fp.mul(Fp.sqr(Z1), _2n2);
        const D = mulA(A);
        const x1y1 = Fp.addN(X1, Y1);
        const E = Fp.sub(Fp.subN(Fp.sqr(x1y1), A), B);
        const G = Fp.addN(D, B);
        const F = Fp.subN(G, C);
        const H = Fp.subN(D, B);
        const X3 = Fp.mul(E, F);
        const Y3 = Fp.mul(G, H);
        const T3 = Fp.mul(E, H);
        const Z3 = Fp.mul(F, G);
        return new _Point(X3, Y3, Z3, T3);
      }
      // Fast algo for adding 2 Extended Points.
      // https://hyperelliptic.org/EFD/g1p/auto-twisted-extended.html#addition-add-2008-hwcd
      // Cost: 9M + 1*a + 1*d + 7add.
      add(other) {
        aedpoint(other);
        const { d } = CURVE;
        const { X: X1, Y: Y1, Z: Z1, T: T1 } = this;
        const { X: X2, Y: Y2, Z: Z2, T: T2 } = other;
        const A = Fp.mul(X1, X2);
        const B = Fp.mul(Y1, Y2);
        const C = Fp.mul(Fp.mulN(T1, d), T2);
        const D = Fp.mul(Z1, Z2);
        const E = Fp.sub(Fp.subN(Fp.mulN(Fp.addN(X1, Y1), Fp.addN(X2, Y2)), A), B);
        const F = Fp.subN(D, C);
        const G = Fp.addN(D, C);
        const H = Fp.sub(B, mulA(A));
        const X3 = Fp.mul(E, F);
        const Y3 = Fp.mul(G, H);
        const T3 = Fp.mul(E, H);
        const Z3 = Fp.mul(F, G);
        return new _Point(X3, Y3, Z3, T3);
      }
      subtract(other) {
        aedpoint(other);
        return this.add(other.negate());
      }
      // Constant-time multiplication.
      multiply(scalar) {
        if (!Fn.isValidNot0(scalar))
          throw new RangeError("invalid scalar: expected 1 <= sc < curve.n");
        const { p, f } = wnaf.mulSecret(this, scalar, cofactor, normalize);
        return normalize([p, f])[0];
      }
      // Non-constant-time multiplication. Uses double-and-add algorithm.
      // It's faster, but should only be used when you don't care about
      // an exposed private key e.g. sig verification.
      // Keeps the same subgroup-scalar contract: 0 is allowed for public-scalar callers, but
      // n and larger values are rejected instead of being reduced mod n to the identity point.
      multiplyUnsafe(scalar) {
        if (!Fn.isValid(scalar))
          throw new RangeError("invalid scalar: expected 0 <= sc < curve.n");
        if (scalar === _0n4)
          return _Point.ZERO;
        if (this.is0() || scalar === _1n4)
          return this;
        return wnaf.mulUnsafe(this, scalar, normalize);
      }
      // Checks if point is of small order.
      // If you add something to small order point, you will have "dirty"
      // point with torsion component.
      // Clears cofactor and checks if the result is 0.
      isSmallOrder() {
        return this.clearCofactor().is0();
      }
      // Multiplies point by curve order and checks if the result is 0.
      // Returns `false` is the point is dirty.
      isTorsionFree() {
        return wnaf.mulUnsafe(this, CURVE.n).is0();
      }
      // Converts Extended point to default (x, y) coordinates.
      // Can accept precomputed Z^-1 - for example, from invertBatch.
      toAffine(invertedZ) {
        const p = this;
        let iz = invertedZ;
        if (iz != null && typeof iz !== "bigint")
          throw new TypeError('"invertedZ" expected bigint, got type=' + typeof iz);
        const { X, Y, Z } = p;
        const is0 = p.is0();
        if (iz == null)
          iz = is0 ? Fp.create(_8n2) : Fp.inv(Z);
        const x = Fp.mul(X, iz);
        const y = Fp.mul(Y, iz);
        const zz = Fp.mul(Z, iz);
        if (is0)
          return { x: Fp.ZERO, y: Fp.ONE };
        if (!Fp.eql(zz, Fp.ONE))
          throw new Error("invZ was invalid");
        return { x, y };
      }
      clearCofactor() {
        if (cofactor === _1n4)
          return this;
        if (cofactor === _2n2)
          return this.double();
        if (cofactor === _4n3)
          return this.double().double();
        if (cofactor === _8n2)
          return this.double().double().double();
        return this.multiplyUnsafe(cofactor);
      }
      toBytes() {
        const { x, y } = this.toAffine();
        const bytes = Fp.toBytes(y);
        bytes[bytes.length - 1] |= isOdd(x) ? 128 : 0;
        return bytes;
      }
      toHex() {
        return bytesToHex2(this.toBytes());
      }
      toString() {
        return `<Point ${this.is0() ? "ZERO" : this.toHex()}>`;
      }
    };
    __publicField(_Point, "BASE", new _Point(CURVE.Gx, CURVE.Gy, Fp.ONE, Fp.mul(CURVE.Gx, CURVE.Gy)));
    __publicField(_Point, "ZERO", new _Point(Fp.ZERO, Fp.ONE, Fp.ONE, Fp.ZERO));
    __publicField(_Point, "Fp", Fp);
    __publicField(_Point, "Fn", Fn);
    let Point = _Point;
    const normalize = (points) => normalizeZ(Point, points);
    const wnaf = new ScalarMultiplier(Point, randomBytes3);
    if (wnaf.bits >= 6)
      Point.BASE.precompute(6);
    Object.freeze(Point.prototype);
    Object.freeze(Point);
    return Point;
  }

  // node_modules/@noble/curves/abstract/montgomery.js
  var _0n5 = /* @__PURE__ */ BigInt(0);
  var _1n5 = /* @__PURE__ */ BigInt(1);
  var _2n3 = /* @__PURE__ */ BigInt(2);
  function cmask(P, swap) {
    return P + swap - (swap >> _1n5 << _1n5);
  }
  function cswap(P) {
    const offset = BigInt(6) * P;
    return (mask, x_2, x_3) => {
      const sum = x_2 + x_3;
      const d = offset + x_3 - x_2;
      const a = (d * mask + x_2) % P;
      return { x_2: a, x_3: sum - a };
    };
  }
  function validateOpts(curve) {
    validateObject(curve, {
      P: "bigint",
      type: "string",
      adjustScalarBytes: "function",
      powPminus2: "function"
    }, {
      randomBytes: "function",
      scalarMultBase: "function"
    });
    const c = curve;
    return Object.freeze({
      ...c,
      P: c.P,
      type: c.type,
      adjustScalarBytes: c.adjustScalarBytes,
      powPminus2: c.powPminus2,
      randomBytes: _getOwnOption(c, "randomBytes"),
      scalarMultBase: _getOwnOption(c, "scalarMultBase")
    });
  }
  function montgomery(curveDef) {
    const CURVE = validateOpts(curveDef);
    const { P, type, adjustScalarBytes: adjustScalarBytes2, powPminus2, randomBytes: rand } = CURVE;
    const mulBaseHook = CURVE.scalarMultBase;
    const is25519 = type === "x25519";
    if (!is25519 && type !== "x448")
      throw new Error("invalid type");
    const randomBytes_ = rand === void 0 ? randomBytes2 : rand;
    const montgomeryBits = is25519 ? 255 : 448;
    const swap = cswap(P);
    const fieldLen = is25519 ? 32 : 56;
    const Gu = is25519 ? BigInt(9) : BigInt(5);
    const a24 = is25519 ? BigInt(121665) : BigInt(39081);
    const minScalar = is25519 ? _2n3 ** BigInt(254) : _2n3 ** BigInt(447);
    const maxAdded = is25519 ? BigInt(8) * (_2n3 ** BigInt(251) - _1n5) : BigInt(4) * (_2n3 ** BigInt(445) - _1n5);
    const maxScalar = minScalar + maxAdded + _1n5;
    const modP = (n) => mod(n, P);
    const GuBytes = encodeU(Gu);
    function encodeU(u) {
      return numberToBytesLE(modP(u), fieldLen);
    }
    function decodeU(u) {
      const _u = copyBytes(abytes2(u, fieldLen, "uCoordinate"));
      if (is25519)
        _u[31] &= 127;
      return modP(bytesToNumberLE(_u));
    }
    function decodeScalar(scalar) {
      return bytesToNumberLE(adjustScalarBytes2(copyBytes(abytes2(scalar, fieldLen, "scalar"))));
    }
    const lowOrderU = new Set(is25519 ? [
      _0n5,
      _1n5,
      P - _1n5,
      BigInt("325606250916557431795983626356110631294008115727848805560023387167927233504"),
      BigInt("39382357235489614581723060781553021112529911719440698176882885853963445705823")
    ] : [_0n5, _1n5, P - _1n5]);
    function scalarMult(scalar, u) {
      const pointU = decodeU(u);
      if (lowOrderU.has(pointU))
        throw new Error("invalid private or public key received");
      const pu = montgomeryLadder(pointU, decodeScalar(scalar));
      if (pu === _0n5)
        throw new Error("invalid private or public key received");
      return encodeU(pu);
    }
    function scalarMultBase(scalar) {
      if (mulBaseHook === void 0)
        return scalarMult(scalar, GuBytes);
      const k = decodeScalar(scalar);
      aInRange("scalar", k, minScalar, maxScalar);
      const pu = modP(mulBaseHook(k));
      if (pu === _0n5)
        throw new Error("invalid private or public key received");
      return encodeU(pu);
    }
    const getPublicKey = scalarMultBase;
    const getSharedSecret = scalarMult;
    function montgomeryLadder(u, scalar) {
      aInRange("u", u, _0n5, P);
      aInRange("scalar", scalar, minScalar, maxScalar);
      const k = scalar;
      const x_1 = P + u;
      let x_2 = _1n5;
      let z_2 = _0n5;
      let x_3 = u;
      let z_3 = _1n5;
      const kx = k ^ k >> _1n5;
      for (let t = BigInt(montgomeryBits - 1); t >= _0n5; t--) {
        const mask2 = cmask(P, kx >> t);
        ({ x_2, x_3 } = swap(mask2, x_2, x_3));
        ({ x_2: z_2, x_3: z_3 } = swap(mask2, z_2, z_3));
        const A = x_2 + z_2;
        const AA = modP(A * A);
        const B = x_2 - z_2;
        const BB = modP(B * B);
        const E = AA - BB;
        const C = x_3 + z_3;
        const D = x_3 - z_3;
        const DA = modP(D * A);
        const CB = modP(C * B);
        const dacb = DA + CB;
        const da_cb = DA - CB;
        x_3 = modP(dacb * dacb);
        z_3 = modP(x_1 * modP(da_cb * da_cb));
        x_2 = modP(AA * BB);
        z_2 = modP(E * (AA + modP(a24 * E)));
      }
      const mask = cmask(P, k);
      ({ x_2, x_3 } = swap(mask, x_2, x_3));
      ({ x_2: z_2, x_3: z_3 } = swap(mask, z_2, z_3));
      const z2 = powPminus2(z_2);
      return modP(x_2 * z2);
    }
    const lengths = {
      secretKey: fieldLen,
      publicKey: fieldLen,
      seed: fieldLen
    };
    const randomSecretKey = (seed) => {
      seed = seed === void 0 ? randomBytes_(fieldLen) : seed;
      abytes2(seed, lengths.seed, "seed");
      return seed;
    };
    const utils = { randomSecretKey };
    Object.freeze(lengths);
    Object.freeze(utils);
    return Object.freeze({
      keygen: createKeygen(randomSecretKey, getPublicKey),
      getSharedSecret,
      getPublicKey,
      scalarMult,
      scalarMultBase,
      utils,
      GuBytes: GuBytes.slice(),
      lengths
    });
  }

  // node_modules/@noble/curves/ed25519.js
  var _0n6 = /* @__PURE__ */ BigInt(0);
  var _1n6 = /* @__PURE__ */ BigInt(1);
  var _2n4 = /* @__PURE__ */ BigInt(2);
  var _3n2 = /* @__PURE__ */ BigInt(3);
  var _5n2 = /* @__PURE__ */ BigInt(5);
  var _8n3 = /* @__PURE__ */ BigInt(8);
  var ed25519_CURVE_p = /* @__PURE__ */ BigInt("0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffed");
  var ed25519_CURVE = /* @__PURE__ */ (() => ({
    p: ed25519_CURVE_p,
    n: BigInt("0x1000000000000000000000000000000014def9dea2f79cd65812631a5cf5d3ed"),
    h: _8n3,
    a: BigInt("0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffec"),
    d: BigInt("0x52036cee2b6ffe738cc740797779e89800700a4d4141d8ab75eb4dca135978a3"),
    Gx: BigInt("0x216936d3cd6e53fec0a4e231fdd6dc5c692cc7609525a7b2c9562d608f25d51a"),
    Gy: BigInt("0x6666666666666666666666666666666666666666666666666666666666666658")
  }))();
  function ed25519_pow_2_252_3(x) {
    const _10n = BigInt(10), _20n = BigInt(20), _40n = BigInt(40), _80n = BigInt(80);
    const P = ed25519_CURVE_p;
    const x2 = x * x % P;
    const b2 = x2 * x % P;
    const b4 = pow2(b2, _2n4, P) * b2 % P;
    const b5 = pow2(b4, _1n6, P) * x % P;
    const b10 = pow2(b5, _5n2, P) * b5 % P;
    const b20 = pow2(b10, _10n, P) * b10 % P;
    const b40 = pow2(b20, _20n, P) * b20 % P;
    const b80 = pow2(b40, _40n, P) * b40 % P;
    const b160 = pow2(b80, _80n, P) * b80 % P;
    const b240 = pow2(b160, _80n, P) * b80 % P;
    const b250 = pow2(b240, _10n, P) * b10 % P;
    const pow_p_5_8 = pow2(b250, _2n4, P) * x % P;
    return { pow_p_5_8, b2 };
  }
  function adjustScalarBytes(bytes) {
    bytes[0] &= 248;
    bytes[31] &= 127;
    bytes[31] |= 64;
    return bytes;
  }
  var ED25519_SQRT_M1 = /* @__PURE__ */ BigInt("19681161376707505956807079304988542015446066515923890162744021073123829784752");
  function uvRatio(u, v) {
    const P = ed25519_CURVE_p;
    const v3 = mod(v * v * v, P);
    const v7 = mod(v3 * v3 * v, P);
    const pow3 = ed25519_pow_2_252_3(u * v7).pow_p_5_8;
    let x = mod(u * v3 * pow3, P);
    const vx2 = mod(v * x * x, P);
    const root1 = x;
    const root2 = mod(x * ED25519_SQRT_M1, P);
    const useRoot1 = vx2 === u;
    const useRoot2 = vx2 === mod(-u, P);
    const noRoot = vx2 === mod(-u * ED25519_SQRT_M1, P);
    if (useRoot1)
      x = root1;
    if (useRoot2 || noRoot)
      x = root2;
    if (isNegativeLE(x, P))
      x = mod(-x, P);
    return { isValid: useRoot1 || useRoot2, value: x };
  }
  var ed25519_Point = /* @__PURE__ */ edwards(ed25519_CURVE, { uvRatio });
  var x25519 = /* @__PURE__ */ (() => {
    const P = ed25519_CURVE_p;
    const powPminus2 = (x) => {
      const { pow_p_5_8, b2 } = ed25519_pow_2_252_3(x);
      return mod(pow2(pow_p_5_8, _3n2, P) * b2, P);
    };
    return montgomery({
      P,
      type: "x25519",
      powPminus2,
      adjustScalarBytes,
      // ~3x faster fixed-base: [k]B on the birationally-equivalent Edwards curve using cached
      // base tables, mapped back via u = (1+y)/(1-y) = (Z+Y)/(Z-Y) with one Fermat inversion.
      // Same construction as libsodium's crypto_scalarmult_curve25519_base.
      scalarMultBase: (k) => {
        const kn = mod(k, ed25519_Point.Fn.ORDER);
        if (kn === _0n6)
          return _0n6;
        const p = ed25519_Point.BASE.multiply(kn);
        return mod((p.Z + p.Y) * powPminus2(mod(p.Z - p.Y, P)), P);
      }
    });
  })();

  // node_modules/@noble/ciphers/utils.js
  function isBytes3(a) {
    return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
  }
  var atitle3 = (title) => title ? `"${title}" ` : "";
  function anumber3(n, title = "") {
    if (typeof n !== "number")
      throw new TypeError(atitle3(title) + "expected number, got " + typeof n);
    if (!Number.isSafeInteger(n) || n < 0)
      throw new RangeError(atitle3(title) + "expected integer >= 0, got " + n);
    return n;
  }
  function abytes3(value, length, title = "") {
    if (isBytes3(value) && (length === void 0 || value.length === length))
      return value;
    if (length !== void 0)
      anumber3(length, "length");
    const bytes = isBytes3(value);
    const ofLen = length !== void 0 ? ` of length ${length}` : "";
    const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
    const message = atitle3(title) + "expected Uint8Array" + ofLen + ", got " + got;
    if (!bytes)
      throw new TypeError(message);
    throw new RangeError(message);
  }
  function clean2(...arrays) {
    for (let i = 0; i < arrays.length; i++) {
      arrays[i].fill(0);
    }
  }
  var isLE = /* @__PURE__ */ (() => new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68)();
  function byteSwap(word) {
    return word << 24 & 4278190080 | word << 8 & 16711680 | word >>> 8 & 65280 | word >>> 24 & 255;
  }
  function equalBytes(a, b) {
    a = abytes3(a);
    b = abytes3(b);
    if (a.length !== b.length)
      return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++)
      diff |= a[i] ^ b[i];
    return diff === 0;
  }
  function _checkExtraAAD(args, withAAD, start = 0) {
    for (let i = start; i < args.length; i++) {
      if (isBytes3(args[i]))
        throw new TypeError(withAAD ? "AAD expected as a single argument" : "AAD not supported");
    }
  }
  function _consumeEncryption(consumed) {
    if (!consumed)
      return true;
    const error = new Error("cannot encrypt() twice with same key + nonce");
    Object.defineProperty(error, "code", { value: "ERR_CIPHER_ENCRYPT_TWICE" });
    throw error;
  }
  var wrapCipher = /* @__NO_SIDE_EFFECTS__ */ (params, constructor) => {
    function wrappedCipher(key, ...args) {
      abytes3(key, void 0, "key");
      if (params.nonceLength !== void 0) {
        const nonce = args[0];
        abytes3(nonce, params.varSizeNonce ? void 0 : params.nonceLength, "nonce");
        args[0] = copyBytes2(nonce);
      }
      const tagl = params.tagLength;
      const aadStart = params.nonceLength !== void 0 ? 1 : 0;
      if (!params.withAAD)
        _checkExtraAAD(args, false, aadStart);
      if (params.withAAD && args[aadStart] !== void 0)
        abytes3(args[aadStart], void 0, "AAD");
      const cipher = constructor(key, ...args);
      const checkOutput = (fnLength, output) => {
        if (output !== void 0) {
          if (fnLength !== 2)
            throw new TypeError("cipher output not supported");
          abytes3(output, void 0, "output");
        }
      };
      let consumed = false;
      const wrCipher = {
        encrypt(data, output) {
          consumed = _consumeEncryption(consumed);
          abytes3(data, void 0, "data");
          checkOutput(cipher.encrypt.length, output);
          return cipher.encrypt(data, output);
        },
        decrypt(data, output) {
          abytes3(data, void 0, "data");
          if (tagl && data.length < tagl)
            throw new Error('"ciphertext" expected length >= tagLength=' + tagl);
          checkOutput(cipher.decrypt.length, output);
          return cipher.decrypt(data, output);
        }
      };
      return wrCipher;
    }
    Object.assign(wrappedCipher, params);
    return wrappedCipher;
  };
  function copyBytes2(bytes) {
    abytes3(bytes);
    const res = new Uint8Array(bytes.length);
    res.set(bytes);
    return res;
  }

  // node_modules/@noble/ciphers/_polyval.js
  var BLOCK_SIZE = 16;
  var BIG_THRESHOLD = 512;
  var R8 = /* @__PURE__ */ (() => {
    const t = new Int32Array(256);
    for (let i = 0; i < 256; i++) {
      let r = 0;
      for (let b = 0; b < 8; b++)
        if (i & 1 << b)
          r ^= 3774873600 >>> 7 - b;
      t[i] = r;
    }
    return t;
  })();
  var W0 = /* @__PURE__ */ new Int32Array(1024);
  var W1 = /* @__PURE__ */ new Int32Array(1024);
  var W2 = /* @__PURE__ */ new Int32Array(1024);
  var W3 = /* @__PURE__ */ new Int32Array(1024);
  var ST = /* @__PURE__ */ new Int32Array(4);
  var PAD = /* @__PURE__ */ new Uint8Array(BLOCK_SIZE);
  var be32 = (b, i) => b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3];
  var rbe32 = (b, i) => b[i + 3] << 24 | b[i + 2] << 16 | b[i + 1] << 8 | b[i];
  var putBE32 = (o, off, v) => {
    o[off] = v >>> 24;
    o[off + 1] = v >>> 16;
    o[off + 2] = v >>> 8;
    o[off + 3] = v;
  };
  function fillTables(w0, w1, w2, w3, tables, bits, h0, h1, h2, h3) {
    const n = 1 << bits;
    for (let t = 0; t < tables; t++) {
      const off = t * n;
      w0[off] = 0;
      w1[off] = 0;
      w2[off] = 0;
      w3[off] = 0;
      for (let bit = n >>> 1; bit >= 1; bit >>>= 1) {
        const idx = off + bit;
        w0[idx] = h0;
        w1[idx] = h1;
        w2[idx] = h2;
        w3[idx] = h3;
        const m = -(h3 & 1);
        h3 = h3 >>> 1 | h2 << 31;
        h2 = h2 >>> 1 | h1 << 31;
        h1 = h1 >>> 1 | h0 << 31;
        h0 = h0 >>> 1 ^ 3774873600 & m;
      }
      for (let i = 2; i < n; i <<= 1) {
        const bi = off + i;
        const b0 = w0[bi];
        const b1 = w1[bi];
        const b2 = w2[bi];
        const b3 = w3[bi];
        for (let j = 1; j < i; j++) {
          const ji = off + j;
          const di = bi + j;
          w0[di] = b0 ^ w0[ji];
          w1[di] = b1 ^ w1[ji];
          w2[di] = b2 ^ w2[ji];
          w3[di] = b3 ^ w3[ji];
        }
      }
    }
  }
  function mulBlock(w0, w1, w2, w3, big, s0, s1, s2, s3) {
    let z0 = 0;
    let z1 = 0;
    let z2 = 0;
    let z3 = 0;
    for (let wi = 3; wi >= 0; wi--) {
      let w = wi === 3 ? s3 : wi === 2 ? s2 : wi === 1 ? s1 : s0;
      if (big) {
        if (wi < 3) {
          const a = z3;
          z3 = z2;
          z2 = z1;
          z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
          z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
        }
        const i0 = w >>> 24;
        const i1 = (w >>> 16 & 255) + 256;
        const i2 = (w >>> 8 & 255) + 512;
        const i3 = (w & 255) + 768;
        z0 ^= w0[i0] ^ w0[i1] ^ w0[i2] ^ w0[i3];
        z1 ^= w1[i0] ^ w1[i1] ^ w1[i2] ^ w1[i3];
        z2 ^= w2[i0] ^ w2[i1] ^ w2[i2] ^ w2[i3];
        z3 ^= w3[i0] ^ w3[i1] ^ w3[i2] ^ w3[i3];
      } else {
        for (let k = 0; k < 4; k++) {
          const r = R8[z3 & 255];
          z3 = z3 >>> 8 | z2 << 24;
          z2 = z2 >>> 8 | z1 << 24;
          z1 = z1 >>> 8 | z0 << 24;
          z0 = z0 >>> 8 ^ r;
          const hi = w >>> 4 & 15;
          const lo = (w & 15) + 16;
          z0 ^= w0[hi] ^ w0[lo];
          z1 ^= w1[hi] ^ w1[lo];
          z2 ^= w2[hi] ^ w2[lo];
          z3 ^= w3[hi] ^ w3[lo];
          w >>>= 8;
        }
      }
    }
    ST[0] = z0;
    ST[1] = z1;
    ST[2] = z2;
    ST[3] = z3;
  }
  function qm8ScratchBlocks(data, fullBytes, rev) {
    let s0 = ST[0], s1 = ST[1], s2 = ST[2], s3 = ST[3];
    if (!rev) {
      for (let p = 0; p < fullBytes; p += 16) {
        let i0 = s3 >>> 24 ^ data[p + 12], i1 = ((s3 >>> 16 ^ data[p + 13]) & 255) + 256;
        let i2 = ((s3 >>> 8 ^ data[p + 14]) & 255) + 512, i3 = ((s3 ^ data[p + 15]) & 255) + 768;
        let z0 = W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3], z1 = W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
        let z2 = W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3], z3 = W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
        let a = z3;
        z3 = z2;
        z2 = z1;
        z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
        z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
        i0 = s2 >>> 24 ^ data[p + 8];
        i1 = ((s2 >>> 16 ^ data[p + 9]) & 255) + 256;
        i2 = ((s2 >>> 8 ^ data[p + 10]) & 255) + 512;
        i3 = ((s2 ^ data[p + 11]) & 255) + 768;
        z0 ^= W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
        z1 ^= W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
        z2 ^= W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
        z3 ^= W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
        a = z3;
        z3 = z2;
        z2 = z1;
        z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
        z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
        i0 = s1 >>> 24 ^ data[p + 4];
        i1 = ((s1 >>> 16 ^ data[p + 5]) & 255) + 256;
        i2 = ((s1 >>> 8 ^ data[p + 6]) & 255) + 512;
        i3 = ((s1 ^ data[p + 7]) & 255) + 768;
        z0 ^= W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
        z1 ^= W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
        z2 ^= W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
        z3 ^= W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
        a = z3;
        z3 = z2;
        z2 = z1;
        z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
        z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
        i0 = s0 >>> 24 ^ data[p];
        i1 = ((s0 >>> 16 ^ data[p + 1]) & 255) + 256;
        i2 = ((s0 >>> 8 ^ data[p + 2]) & 255) + 512;
        i3 = ((s0 ^ data[p + 3]) & 255) + 768;
        s0 = z0 ^ W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
        s1 = z1 ^ W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
        s2 = z2 ^ W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
        s3 = z3 ^ W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
      }
    } else {
      for (let p = 0; p < fullBytes; p += 16) {
        let i0 = s3 >>> 24 ^ data[p + 3], i1 = ((s3 >>> 16 ^ data[p + 2]) & 255) + 256;
        let i2 = ((s3 >>> 8 ^ data[p + 1]) & 255) + 512, i3 = ((s3 ^ data[p]) & 255) + 768;
        let z0 = W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3], z1 = W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
        let z2 = W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3], z3 = W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
        let a = z3;
        z3 = z2;
        z2 = z1;
        z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
        z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
        i0 = s2 >>> 24 ^ data[p + 7];
        i1 = ((s2 >>> 16 ^ data[p + 6]) & 255) + 256;
        i2 = ((s2 >>> 8 ^ data[p + 5]) & 255) + 512;
        i3 = ((s2 ^ data[p + 4]) & 255) + 768;
        z0 ^= W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
        z1 ^= W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
        z2 ^= W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
        z3 ^= W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
        a = z3;
        z3 = z2;
        z2 = z1;
        z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
        z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
        i0 = s1 >>> 24 ^ data[p + 11];
        i1 = ((s1 >>> 16 ^ data[p + 10]) & 255) + 256;
        i2 = ((s1 >>> 8 ^ data[p + 9]) & 255) + 512;
        i3 = ((s1 ^ data[p + 8]) & 255) + 768;
        z0 ^= W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
        z1 ^= W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
        z2 ^= W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
        z3 ^= W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
        a = z3;
        z3 = z2;
        z2 = z1;
        z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
        z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
        i0 = s0 >>> 24 ^ data[p + 15];
        i1 = ((s0 >>> 16 ^ data[p + 14]) & 255) + 256;
        i2 = ((s0 >>> 8 ^ data[p + 13]) & 255) + 512;
        i3 = ((s0 ^ data[p + 12]) & 255) + 768;
        s0 = z0 ^ W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
        s1 = z1 ^ W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
        s2 = z2 ^ W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
        s3 = z3 ^ W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
      }
    }
    ST[0] = s0;
    ST[1] = s1;
    ST[2] = s2;
    ST[3] = s3;
  }
  function _ghashScratchInit(h0, h1, h2, h3, totalLen) {
    ST[0] = 0;
    ST[1] = 0;
    ST[2] = 0;
    ST[3] = 0;
    const big = totalLen > BIG_THRESHOLD;
    fillTables(W0, W1, W2, W3, big ? 4 : 2, big ? 8 : 4, h0, h1, h2, h3);
    return big ? 1024 : 32;
  }
  function _ghashScratchReset() {
    ST[0] = 0;
    ST[1] = 0;
    ST[2] = 0;
    ST[3] = 0;
  }
  function _ghashScratchUpdate(wipeLen, data, rev) {
    const len = data.length;
    const full = len - len % BLOCK_SIZE;
    if (full > 0) {
      if (wipeLen === 1024) {
        qm8ScratchBlocks(data, full, rev);
      } else {
        for (let p = 0; p < full; p += BLOCK_SIZE) {
          if (!rev) {
            mulBlock(W0, W1, W2, W3, false, ST[0] ^ be32(data, p), ST[1] ^ be32(data, p + 4), ST[2] ^ be32(data, p + 8), ST[3] ^ be32(data, p + 12));
          } else {
            mulBlock(W0, W1, W2, W3, false, ST[0] ^ rbe32(data, p + 12), ST[1] ^ rbe32(data, p + 8), ST[2] ^ rbe32(data, p + 4), ST[3] ^ rbe32(data, p));
          }
        }
      }
    }
    if (full < len) {
      PAD.fill(0);
      PAD.set(data.subarray(full));
      try {
        if (wipeLen === 1024)
          qm8ScratchBlocks(PAD, BLOCK_SIZE, rev);
        else if (!rev)
          mulBlock(W0, W1, W2, W3, false, ST[0] ^ be32(PAD, 0), ST[1] ^ be32(PAD, 4), ST[2] ^ be32(PAD, 8), ST[3] ^ be32(PAD, 12));
        else
          mulBlock(W0, W1, W2, W3, false, ST[0] ^ rbe32(PAD, 12), ST[1] ^ rbe32(PAD, 8), ST[2] ^ rbe32(PAD, 4), ST[3] ^ rbe32(PAD, 0));
      } finally {
        PAD.fill(0);
      }
    }
  }
  function _ghashScratchWord(wipeLen, w0, w1, w2, w3) {
    mulBlock(W0, W1, W2, W3, wipeLen === 1024, ST[0] ^ w0, ST[1] ^ w1, ST[2] ^ w2, ST[3] ^ w3);
  }
  function _ghashScratchState() {
    return ST;
  }
  function _ghashScratchDigest(out, off, m0, m1, m2, m3, rev) {
    putBE32(out, off, ST[0] ^ m0);
    putBE32(out, off + 4, ST[1] ^ m1);
    putBE32(out, off + 8, ST[2] ^ m2);
    putBE32(out, off + 12, ST[3] ^ m3);
    if (rev)
      out.subarray(off, off + BLOCK_SIZE).reverse();
  }
  function _ghashScratchWipe(wipeLen) {
    ST.fill(0);
    PAD.fill(0);
    W0.fill(0, 0, wipeLen);
    W1.fill(0, 0, wipeLen);
    W2.fill(0, 0, wipeLen);
    W3.fill(0, 0, wipeLen);
  }

  // node_modules/@noble/ciphers/aes.js
  var BLOCK_SIZE2 = 16;
  var POLY = 283;
  function validateKeyLength(key) {
    if (![16, 24, 32].includes(key.length))
      throw new Error('"aes key" expected Uint8Array of length 16/24/32, got length=' + key.length);
  }
  function mul2(n) {
    return n << 1 ^ POLY & -(n >> 7);
  }
  function mul(a, b) {
    let res = 0;
    for (; b > 0; b >>= 1) {
      res ^= a & -(b & 1);
      a = mul2(a);
    }
    return res;
  }
  var sbox = /* @__PURE__ */ (() => {
    const t = new Uint8Array(256);
    for (let i = 0, x = 1; i < 256; i++, x ^= mul2(x))
      t[i] = x;
    const box = new Uint8Array(256);
    box[0] = 99;
    for (let i = 0; i < 255; i++) {
      let x = t[255 - i];
      x |= x << 8;
      box[t[i]] = (x ^ x >> 4 ^ x >> 5 ^ x >> 6 ^ x >> 7 ^ 99) & 255;
    }
    clean2(t);
    return box;
  })();
  var rotr32_8 = (n) => n << 24 | n >>> 8;
  var rotl32_8 = (n) => n << 8 | n >>> 24;
  var genEncT = (shift) => {
    const t = new Int32Array(256);
    for (let i = 0; i < 256; i++) {
      const s = sbox[i];
      let v = mul(s, 3) << 24 | s << 16 | s << 8 | mul(s, 2);
      for (let k = 0; k < shift; k++)
        v = rotl32_8(v);
      t[i] = v;
    }
    return t;
  };
  var TE0 = /* @__PURE__ */ genEncT(0);
  var TE1 = /* @__PURE__ */ genEncT(1);
  var TE2 = /* @__PURE__ */ genEncT(2);
  var TE3 = /* @__PURE__ */ genEncT(3);
  var xPowers = /* @__PURE__ */ (() => {
    const p = new Uint8Array(16);
    for (let i = 0, x = 1; i < 16; i++, x = mul2(x))
      p[i] = x;
    return p;
  })();
  var XK = /* @__PURE__ */ new Int32Array(60);
  var BLK = /* @__PURE__ */ new Int32Array(4);
  var IO_CHUNK = /* @__PURE__ */ new Int32Array(1024);
  var CTR_TAIL = /* @__PURE__ */ new Uint8Array(BLOCK_SIZE2);
  var AEAD_TAG = /* @__PURE__ */ new Uint8Array(BLOCK_SIZE2);
  var le32 = (b, i) => b[i] | b[i + 1] << 8 | b[i + 2] << 16 | b[i + 3] << 24;
  var putLE32 = (o, i, v) => {
    o[i] = v;
    o[i + 1] = v >>> 8;
    o[i + 2] = v >>> 16;
    o[i + 3] = v >>> 24;
  };
  var subWord = (w) => sbox[w & 255] | sbox[w >>> 8 & 255] << 8 | sbox[w >>> 16 & 255] << 16 | sbox[w >>> 24] << 24;
  function expandKeyInto(key, out) {
    abytes3(key, void 0, "aes key");
    validateKeyLength(key);
    const len = key.length;
    const nk = len >>> 2;
    const totalWords = len + 28;
    for (let i = 0, p = 0; i < nk; i++, p += 4)
      out[i] = le32(key, p);
    for (let i = nk; i < totalWords; i++) {
      let t = out[i - 1];
      if (i % nk === 0)
        t = subWord(rotr32_8(t)) ^ xPowers[i / nk - 1];
      else if (nk > 6 && (i & 7) === 4)
        t = subWord(t);
      out[i] = out[i - nk] ^ t;
    }
    return totalWords;
  }
  function aesEncBlockXK(s0, s1, s2, s3, totalWords) {
    const rkEnd = totalWords - 4;
    s0 ^= XK[0];
    s1 ^= XK[1];
    s2 ^= XK[2];
    s3 ^= XK[3];
    let t0 = 0, t1 = 0, t2 = 0, t3 = 0;
    for (let k = 4; k < rkEnd - 4; k += 8) {
      t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ XK[k];
      t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ XK[k + 1];
      t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ XK[k + 2];
      t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ XK[k + 3];
      s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ XK[k + 4];
      s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ XK[k + 5];
      s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ XK[k + 6];
      s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ XK[k + 7];
    }
    t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ XK[rkEnd - 4];
    t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ XK[rkEnd - 3];
    t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ XK[rkEnd - 2];
    t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ XK[rkEnd - 1];
    BLK[0] = (sbox[t0 & 255] | sbox[t1 >>> 8 & 255] << 8 | sbox[t2 >>> 16 & 255] << 16 | sbox[t3 >>> 24] << 24) ^ XK[rkEnd];
    BLK[1] = (sbox[t1 & 255] | sbox[t2 >>> 8 & 255] << 8 | sbox[t3 >>> 16 & 255] << 16 | sbox[t0 >>> 24] << 24) ^ XK[rkEnd + 1];
    BLK[2] = (sbox[t2 & 255] | sbox[t3 >>> 8 & 255] << 8 | sbox[t0 >>> 16 & 255] << 16 | sbox[t1 >>> 24] << 24) ^ XK[rkEnd + 2];
    BLK[3] = (sbox[t3 & 255] | sbox[t0 >>> 8 & 255] << 8 | sbox[t1 >>> 16 & 255] << 16 | sbox[t2 >>> 24] << 24) ^ XK[rkEnd + 3];
  }
  function ctrChunkR12Univ(r1_t0_base, u0_base, u1_base, u2_base, u3_base, lo, kb, isCtrLE, src32, dst32, p, end, o) {
    const m0 = XK[o], m1 = XK[o + 1], m2 = XK[o + 2], m3 = XK[o + 3];
    const m4 = XK[o + 4], m5 = XK[o + 5], m6 = XK[o + 6], m7 = XK[o + 7];
    const m8 = XK[o + 8], m9 = XK[o + 9], m10 = XK[o + 10], m11 = XK[o + 11];
    const m12 = XK[o + 12], m13 = XK[o + 13], m14 = XK[o + 14], m15 = XK[o + 15];
    const m16 = XK[o + 16], m17 = XK[o + 17], m18 = XK[o + 18], m19 = XK[o + 19];
    const m20 = XK[o + 20], m21 = XK[o + 21], m22 = XK[o + 22], m23 = XK[o + 23];
    const m24 = XK[o + 24], m25 = XK[o + 25], m26 = XK[o + 26], m27 = XK[o + 27];
    const m28 = XK[o + 28], m29 = XK[o + 29], m30 = XK[o + 30], m31 = XK[o + 31];
    const k12 = XK[12], k13 = XK[13], k14 = XK[14], k15 = XK[15];
    const k16 = XK[16], k17 = XK[17], k18 = XK[18], k19 = XK[19];
    const k20 = XK[20], k21 = XK[21], k22 = XK[22], k23 = XK[23];
    const k24 = XK[24], k25 = XK[25], k26 = XK[26], k27 = XK[27];
    for (; p < end; p += 4, lo++) {
      const rt0 = r1_t0_base ^ (isCtrLE ? TE0[lo ^ kb] : TE3[lo ^ kb]);
      let s0 = u0_base ^ TE0[rt0 & 255];
      let s1 = u1_base ^ TE3[rt0 >>> 24];
      let s2 = u2_base ^ TE2[rt0 >>> 16 & 255];
      let s3 = u3_base ^ TE1[rt0 >>> 8 & 255];
      let t0 = 0, t1 = 0, t2 = 0, t3 = 0;
      if (o > 12) {
        t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ k12;
        t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ k13;
        t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ k14;
        t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ k15;
        s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ k16;
        s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ k17;
        s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ k18;
        s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ k19;
        if (o > 20) {
          t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ k20;
          t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ k21;
          t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ k22;
          t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ k23;
          s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ k24;
          s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ k25;
          s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ k26;
          s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ k27;
        }
      }
      t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ m0;
      t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ m1;
      t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ m2;
      t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ m3;
      s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ m4;
      s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ m5;
      s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ m6;
      s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ m7;
      t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ m8;
      t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ m9;
      t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ m10;
      t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ m11;
      s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ m12;
      s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ m13;
      s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ m14;
      s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ m15;
      t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ m16;
      t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ m17;
      t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ m18;
      t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ m19;
      s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ m20;
      s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ m21;
      s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ m22;
      s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ m23;
      t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ m24;
      t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ m25;
      t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ m26;
      t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ m27;
      dst32[p] = src32[p] ^ (sbox[t0 & 255] | sbox[t1 >>> 8 & 255] << 8 | sbox[t2 >>> 16 & 255] << 16 | sbox[t3 >>> 24] << 24) ^ m28;
      dst32[p + 1] = src32[p + 1] ^ (sbox[t1 & 255] | sbox[t2 >>> 8 & 255] << 8 | sbox[t3 >>> 16 & 255] << 16 | sbox[t0 >>> 24] << 24) ^ m29;
      dst32[p + 2] = src32[p + 2] ^ (sbox[t2 & 255] | sbox[t3 >>> 8 & 255] << 8 | sbox[t0 >>> 16 & 255] << 16 | sbox[t1 >>> 24] << 24) ^ m30;
      dst32[p + 3] = src32[p + 3] ^ (sbox[t3 & 255] | sbox[t0 >>> 8 & 255] << 8 | sbox[t1 >>> 16 & 255] << 16 | sbox[t2 >>> 24] << 24) ^ m31;
    }
  }
  function ctrWordsXK(totalWords, isCtrLE, isCtr32, c0, c1, c2, c3, src32, dst32, n32) {
    let ctrNum = (isCtrLE ? c0 : byteSwap(c3)) >>> 0;
    if (n32 <= 8) {
      for (let p2 = 0; p2 < n32; p2 += 4) {
        if (isCtrLE)
          c0 = ctrNum;
        else
          c3 = byteSwap(ctrNum);
        aesEncBlockXK(c0, c1, c2, c3, totalWords);
        dst32[p2] = src32[p2] ^ BLK[0];
        dst32[p2 + 1] = src32[p2 + 1] ^ BLK[1];
        dst32[p2 + 2] = src32[p2 + 2] ^ BLK[2];
        dst32[p2 + 3] = src32[p2 + 3] ^ BLK[3];
        ctrNum = ctrNum + 1 >>> 0;
        if (!isCtr32 && !isCtrLE && ctrNum === 0) {
          const w2 = byteSwap(c2) + 1 >>> 0;
          c2 = byteSwap(w2);
          if (w2 === 0) {
            const w1 = byteSwap(c1) + 1 >>> 0;
            c1 = byteSwap(w1);
            if (w1 === 0)
              c0 = byteSwap(byteSwap(c0) + 1 >>> 0);
          }
        }
      }
      if (isCtrLE)
        c0 = ctrNum;
      else
        c3 = byteSwap(ctrNum);
      BLK[0] = c0;
      BLK[1] = c1;
      BLK[2] = c2;
      BLK[3] = c3;
      return;
    }
    const k0 = XK[0], k1 = XK[1], k2 = XK[2], k3 = XK[3];
    const k4 = XK[4], k5 = XK[5], k6 = XK[6], k7 = XK[7];
    const k8 = XK[8], k9 = XK[9], k10 = XK[10], k11 = XK[11];
    const o = totalWords - 32;
    const kb = isCtrLE ? k0 & 255 : k3 >>> 24;
    let r1_t0_base, r1_t1_part, r1_t2_part, r1_t3_part;
    if (isCtrLE) {
      const s1c = c1 ^ k1, s2c = c2 ^ k2, s3c = c3 ^ k3;
      r1_t0_base = TE1[s1c >>> 8 & 255] ^ TE2[s2c >>> 16 & 255] ^ TE3[s3c >>> 24] ^ k4;
      r1_t1_part = TE0[s1c & 255] ^ TE1[s2c >>> 8 & 255] ^ TE2[s3c >>> 16 & 255] ^ k5;
      r1_t2_part = TE0[s2c & 255] ^ TE1[s3c >>> 8 & 255] ^ TE3[s1c >>> 24] ^ k6;
      r1_t3_part = TE0[s3c & 255] ^ TE2[s1c >>> 16 & 255] ^ TE3[s2c >>> 24] ^ k7;
    } else {
      const s0c = c0 ^ k0, s1c = c1 ^ k1, s2c = c2 ^ k2;
      r1_t0_base = TE0[s0c & 255] ^ TE1[s1c >>> 8 & 255] ^ TE2[s2c >>> 16 & 255] ^ k4;
      r1_t1_part = TE0[s1c & 255] ^ TE1[s2c >>> 8 & 255] ^ TE3[s0c >>> 24] ^ k5;
      r1_t2_part = TE0[s2c & 255] ^ TE2[s0c >>> 16 & 255] ^ TE3[s1c >>> 24] ^ k6;
      r1_t3_part = TE1[s0c >>> 8 & 255] ^ TE2[s1c >>> 16 & 255] ^ TE3[s2c >>> 24] ^ k7;
    }
    let p = 0;
    while (p < n32) {
      const lo = ctrNum & 255;
      const remWords = 256 - lo << 2;
      const end = p + remWords < n32 ? p + remWords : n32;
      let t1i, t2i, t3i;
      if (isCtrLE) {
        const s0i = ctrNum ^ k0;
        t1i = r1_t1_part ^ TE3[s0i >>> 24];
        t2i = r1_t2_part ^ TE2[s0i >>> 16 & 255];
        t3i = r1_t3_part ^ TE1[s0i >>> 8 & 255];
      } else {
        const s3i = byteSwap(ctrNum) ^ k3;
        t1i = r1_t1_part ^ TE2[s3i >>> 16 & 255];
        t2i = r1_t2_part ^ TE1[s3i >>> 8 & 255];
        t3i = r1_t3_part ^ TE0[s3i & 255];
      }
      const u0_base = TE1[t1i >>> 8 & 255] ^ TE2[t2i >>> 16 & 255] ^ TE3[t3i >>> 24] ^ k8;
      const u1_base = TE0[t1i & 255] ^ TE1[t2i >>> 8 & 255] ^ TE2[t3i >>> 16 & 255] ^ k9;
      const u2_base = TE0[t2i & 255] ^ TE1[t3i >>> 8 & 255] ^ TE3[t1i >>> 24] ^ k10;
      const u3_base = TE0[t3i & 255] ^ TE2[t1i >>> 16 & 255] ^ TE3[t2i >>> 24] ^ k11;
      ctrChunkR12Univ(r1_t0_base, u0_base, u1_base, u2_base, u3_base, lo, kb, isCtrLE, src32, dst32, p, end, o);
      const blocksDone = end - p >>> 2;
      const nextCtr = ctrNum + blocksDone >>> 0;
      if (!isCtr32 && !isCtrLE && nextCtr < ctrNum) {
        const w2 = byteSwap(c2) + 1 >>> 0;
        c2 = byteSwap(w2);
        if (w2 === 0) {
          const w1 = byteSwap(c1) + 1 >>> 0;
          c1 = byteSwap(w1);
          if (w1 === 0)
            c0 = byteSwap(byteSwap(c0) + 1 >>> 0);
        }
        const s0c = c0 ^ k0, s1c = c1 ^ k1, s2c = c2 ^ k2;
        r1_t0_base = TE0[s0c & 255] ^ TE1[s1c >>> 8 & 255] ^ TE2[s2c >>> 16 & 255] ^ k4;
        r1_t1_part = TE0[s1c & 255] ^ TE1[s2c >>> 8 & 255] ^ TE3[s0c >>> 24] ^ k5;
        r1_t2_part = TE0[s2c & 255] ^ TE2[s0c >>> 16 & 255] ^ TE3[s1c >>> 24] ^ k6;
        r1_t3_part = TE1[s0c >>> 8 & 255] ^ TE2[s1c >>> 16 & 255] ^ TE3[s2c >>> 24] ^ k7;
      }
      ctrNum = nextCtr;
      p = end;
    }
    if (isCtrLE)
      c0 = ctrNum;
    else
      c3 = byteSwap(ctrNum);
    BLK[0] = c0;
    BLK[1] = c1;
    BLK[2] = c2;
    BLK[3] = c3;
  }
  var MAX_ALIGNED_CHUNK = 1073741824;
  function ctrCoreXK(totalWords, isCtrLE, isCtr32, c0, c1, c2, c3, src, dst) {
    const len = src.length;
    const full = len - len % BLOCK_SIZE2;
    if (full > 0) {
      if (isLE && ((src.byteOffset | dst.byteOffset) & 3) === 0) {
        let off = 0;
        while (off < full) {
          const chunk = full - off > MAX_ALIGNED_CHUNK ? MAX_ALIGNED_CHUNK : full - off;
          const n32 = chunk >>> 2;
          const s32 = new Int32Array(src.buffer, src.byteOffset + off, n32);
          const d32 = new Int32Array(dst.buffer, dst.byteOffset + off, n32);
          ctrWordsXK(totalWords, isCtrLE, isCtr32, c0, c1, c2, c3, s32, d32, n32);
          c0 = BLK[0];
          c1 = BLK[1];
          c2 = BLK[2];
          c3 = BLK[3];
          off += chunk;
        }
      } else {
        try {
          let off = 0;
          while (off < full) {
            const chunk = full - off > 4096 ? 4096 : full - off;
            const n32 = chunk >>> 2;
            for (let i = 0, p = off; i < n32; i++, p += 4)
              IO_CHUNK[i] = le32(src, p);
            ctrWordsXK(totalWords, isCtrLE, isCtr32, c0, c1, c2, c3, IO_CHUNK, IO_CHUNK, n32);
            c0 = BLK[0];
            c1 = BLK[1];
            c2 = BLK[2];
            c3 = BLK[3];
            for (let i = 0, p = off; i < n32; i++, p += 4)
              putLE32(dst, p, IO_CHUNK[i]);
            off += chunk;
          }
        } finally {
          IO_CHUNK.fill(0);
        }
      }
    }
    if (full < len) {
      aesEncBlockXK(c0, c1, c2, c3, totalWords);
      try {
        putLE32(CTR_TAIL, 0, BLK[0]);
        putLE32(CTR_TAIL, 4, BLK[1]);
        putLE32(CTR_TAIL, 8, BLK[2]);
        putLE32(CTR_TAIL, 12, BLK[3]);
        for (let i = full, pos = 0; i < len; i++, pos++)
          dst[i] = src[i] ^ CTR_TAIL[pos];
      } finally {
        CTR_TAIL.fill(0);
      }
    }
    BLK[0] = c0;
    BLK[1] = c1;
    BLK[2] = c2;
    BLK[3] = c3;
  }
  function feedAeadLengths(wipeLen, aadLen, dataLen, rev) {
    const aBits = aadLen * 8;
    const dBits = dataLen * 8;
    const ahi = Math.floor(aBits / 4294967296) | 0;
    const alo = aBits | 0;
    const dhi = Math.floor(dBits / 4294967296) | 0;
    const dlo = dBits | 0;
    if (rev)
      _ghashScratchWord(wipeLen, dhi, dlo, ahi, alo);
    else
      _ghashScratchWord(wipeLen, ahi, alo, dhi, dlo);
  }
  var gcm = /* @__PURE__ */ wrapCipher({ blockSize: 16, nonceLength: 12, tagLength: 16, withAAD: true, varSizeNonce: true }, function aesgcm(key, nonce, AAD, ...extra) {
    _checkExtraAAD(extra, true);
    if (nonce.length < 8)
      throw new Error("aes/gcm: invalid nonce length");
    const tagLength = 16;
    const is96 = nonce.length === 12;
    function initGcm(tw, dataLen) {
      const aadLen = AAD ? AAD.length : 0;
      aesEncBlockXK(0, 0, 0, 0, tw);
      const macLen = is96 ? dataLen + aadLen : dataLen + aadLen + nonce.length;
      const wipeLen = _ghashScratchInit(byteSwap(BLK[0]), byteSwap(BLK[1]), byteSwap(BLK[2]), byteSwap(BLK[3]), macLen);
      let j0;
      let j1;
      let j2;
      let j3;
      if (is96) {
        j0 = le32(nonce, 0);
        j1 = le32(nonce, 4);
        j2 = le32(nonce, 8);
        j3 = 16777216;
      } else {
        _ghashScratchUpdate(wipeLen, nonce, false);
        const nb = nonce.length * 8;
        _ghashScratchWord(wipeLen, 0, 0, Math.floor(nb / 4294967296) | 0, nb | 0);
        const st = _ghashScratchState();
        j0 = byteSwap(st[0]);
        j1 = byteSwap(st[1]);
        j2 = byteSwap(st[2]);
        j3 = byteSwap(st[3]);
        _ghashScratchReset();
      }
      aesEncBlockXK(j0, j1, j2, j3, tw);
      const tm0 = byteSwap(BLK[0]);
      const tm1 = byteSwap(BLK[1]);
      const tm2 = byteSwap(BLK[2]);
      const tm3 = byteSwap(BLK[3]);
      const c3 = byteSwap(byteSwap(j3) + 1 >>> 0);
      return { wipeLen, aadLen, j0, j1, j2, c3, tm0, tm1, tm2, tm3 };
    }
    return {
      encrypt(plaintext) {
        const len = plaintext.length;
        let wipeLen = 0;
        try {
          const tw = expandKeyInto(key, XK);
          const out = new Uint8Array(len + tagLength);
          const g = initGcm(tw, len);
          wipeLen = g.wipeLen;
          const ct = out.subarray(0, len);
          ctrCoreXK(tw, false, true, g.j0, g.j1, g.j2, g.c3, plaintext, ct);
          if (AAD && g.aadLen)
            _ghashScratchUpdate(wipeLen, AAD, false);
          if (len)
            _ghashScratchUpdate(wipeLen, ct, false);
          feedAeadLengths(wipeLen, g.aadLen, len, false);
          _ghashScratchDigest(out, len, g.tm0, g.tm1, g.tm2, g.tm3, false);
          return out;
        } finally {
          XK.fill(0);
          BLK.fill(0);
          if (wipeLen)
            _ghashScratchWipe(wipeLen);
        }
      },
      decrypt(ciphertext) {
        const data = ciphertext.subarray(0, -tagLength);
        const passedTag = ciphertext.subarray(-tagLength);
        const len = data.length;
        let wipeLen = 0;
        try {
          const tw = expandKeyInto(key, XK);
          const g = initGcm(tw, len);
          wipeLen = g.wipeLen;
          if (AAD && g.aadLen)
            _ghashScratchUpdate(wipeLen, AAD, false);
          if (len)
            _ghashScratchUpdate(wipeLen, data, false);
          feedAeadLengths(wipeLen, g.aadLen, len, false);
          _ghashScratchDigest(AEAD_TAG, 0, g.tm0, g.tm1, g.tm2, g.tm3, false);
          if (!equalBytes(AEAD_TAG, passedTag))
            throw new Error("aes-gcm: invalid tag");
          const out = new Uint8Array(len);
          ctrCoreXK(tw, false, true, g.j0, g.j1, g.j2, g.c3, data, out);
          return out;
        } finally {
          XK.fill(0);
          BLK.fill(0);
          AEAD_TAG.fill(0);
          if (wipeLen)
            _ghashScratchWipe(wipeLen);
        }
      }
    };
  });

  // node_modules/@noble/hashes/hmac.js
  var _HMAC = class {
    constructor(hash, key) {
      __publicField(this, "oHash");
      __publicField(this, "iHash");
      __publicField(this, "blockLen");
      __publicField(this, "outputLen");
      __publicField(this, "canXOF", false);
      __publicField(this, "finished", false);
      __publicField(this, "destroyed", false);
      ahash(hash);
      abytes(key, void 0, "key");
      this.iHash = hash.create();
      if (typeof this.iHash.update !== "function")
        throw new Error("expected Hash instance");
      this.blockLen = this.iHash.blockLen;
      this.outputLen = this.iHash.outputLen;
      const blockLen = this.blockLen;
      const pad = new Uint8Array(blockLen);
      let hashedKey;
      let oHash;
      try {
        if (key.length > blockLen) {
          const keyHash = hash.create();
          try {
            hashedKey = new Uint8Array(_checkOutputLength(keyHash.outputLen));
            keyHash.update(key).digestInto(hashedKey);
          } finally {
            keyHash.destroy();
          }
        }
        pad.set(hashedKey ?? key);
        for (let i = 0; i < pad.length; i++)
          pad[i] ^= 54;
        this.iHash.update(pad);
        this.oHash = oHash = hash.create();
        for (let i = 0; i < pad.length; i++)
          pad[i] ^= 54 ^ 92;
        oHash.update(pad);
      } catch (error) {
        this.iHash.destroy();
        oHash?.destroy();
        throw error;
      } finally {
        clean(pad);
        if (hashedKey)
          clean(hashedKey);
      }
    }
    update(buf) {
      aexists(this);
      this.iHash.update(buf);
      return this;
    }
    digestInto(out) {
      aexists(this);
      aoutput(out, this);
      this.finished = true;
      const buf = out.subarray(0, this.outputLen);
      this.iHash.digestInto(buf);
      this.oHash.update(buf);
      this.oHash.digestInto(buf);
      this.destroy();
    }
    digest() {
      aexists(this);
      return _digestOutput(this);
    }
    _cloneInto(to) {
      const existing = to;
      to || (to = Object.create(Object.getPrototypeOf(this), {}));
      const { oHash, iHash, finished, destroyed, blockLen, outputLen, canXOF } = this;
      to = to;
      to.finished = finished;
      to.destroyed = destroyed;
      to.blockLen = blockLen;
      to.outputLen = outputLen;
      to.canXOF = canXOF;
      to.oHash = oHash._cloneInto(existing?.oHash);
      to.iHash = iHash._cloneInto(existing?.iHash);
      return to;
    }
    clone() {
      return this._cloneInto();
    }
    destroy() {
      this.destroyed = true;
      this.oHash.destroy();
      this.iHash.destroy();
    }
  };
  var hmac = /* @__PURE__ */ (() => {
    const hmac_ = ((hash, key, message) => _hashOnce(new _HMAC(hash, key), message));
    hmac_.create = (hash, key) => new _HMAC(hash, key);
    return hmac_;
  })();

  // src/noise.js
  var PROTOCOL = "Noise_XX_25519_AESGCM_SHA256";
  var DHLEN = 32;
  var TAGLEN = 16;
  var EMPTY = new Uint8Array(0);
  var concat = (...parts) => {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  };
  function hkdf2(ck, ikm) {
    const temp = hmac(sha256, ck, ikm);
    const out1 = hmac(sha256, temp, Uint8Array.of(1));
    const out2 = hmac(sha256, temp, concat(out1, Uint8Array.of(2)));
    return [out1, out2];
  }
  var CipherState = class {
    constructor(key = null) {
      this.k = key;
      this.n = 0n;
    }
    hasKey() {
      return this.k !== null;
    }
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
      const out = gcm(this.k, this.nonce(), ad).decrypt(ciphertext);
      this.n += 1n;
      return out;
    }
  };
  var SymmetricState = class {
    constructor() {
      const name = new TextEncoder().encode(PROTOCOL);
      this.h = name.length <= 32 ? concat(name, new Uint8Array(32 - name.length)) : sha256(name);
      this.ck = this.h;
      this.cs = new CipherState();
    }
    mixHash(data) {
      this.h = sha256(concat(this.h, data));
    }
    mixKey(ikm) {
      const [ck, k] = hkdf2(this.ck, ikm);
      this.ck = ck;
      this.cs = new CipherState(k);
    }
    encryptAndHash(pt) {
      const ct = this.cs.encrypt(this.h, pt);
      this.mixHash(ct);
      return ct;
    }
    decryptAndHash(ct) {
      const pt = this.cs.decrypt(this.h, ct);
      this.mixHash(ct);
      return pt;
    }
    split() {
      const [k1, k2] = hkdf2(this.ck, EMPTY);
      return [new CipherState(k1), new CipherState(k2)];
    }
  };
  var NoiseXXInitiator = class {
    constructor({ staticKey, ephemeralKey } = {}) {
      this.s = staticKey ?? x25519.utils.randomSecretKey();
      this.e = ephemeralKey ?? x25519.utils.randomSecretKey();
      this.ss = new SymmetricState();
      this.ss.mixHash(EMPTY);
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
      this.re = msg.slice(o, o += DHLEN);
      this.ss.mixHash(this.re);
      this.ss.mixKey(x25519.getSharedSecret(this.e, this.re));
      this.rs = this.ss.decryptAndHash(msg.slice(o, o += DHLEN + TAGLEN));
      this.ss.mixKey(x25519.getSharedSecret(this.e, this.rs));
      this.ss.decryptAndHash(msg.slice(o));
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
    get handshakeHash() {
      return this.ss.h;
    }
    encrypt(pt) {
      return this.send.encrypt(EMPTY, pt);
    }
    decrypt(ct) {
      return this.recv.decrypt(EMPTY, ct);
    }
  };

  // src/proto.js
  var enc = new TextEncoder();
  var dec = new TextDecoder();
  var Writer = class {
    constructor() {
      this.parts = [];
      this.len = 0;
    }
    push(bytes) {
      this.parts.push(bytes);
      this.len += bytes.length;
    }
    varint(v) {
      let n = BigInt.asUintN(64, BigInt(v));
      const out = [];
      do {
        let b = Number(n & 0x7fn);
        n >>= 7n;
        if (n) b |= 128;
        out.push(b);
      } while (n);
      this.push(Uint8Array.from(out));
    }
    tag(field, wire) {
      this.varint(field << 3 | wire);
    }
    // proto3 rules: a plain field at its default is left out; `always` is for
    // fields declared `optional`, which are written even when zero.
    uint(field, v, always = false) {
      if (always || BigInt(v) !== 0n) {
        this.tag(field, 0);
        this.varint(v);
      }
    }
    bool(field, v) {
      if (v) {
        this.tag(field, 0);
        this.varint(1);
      }
    }
    bytes(field, b, always = false) {
      if (!always && !b.length) return;
      this.tag(field, 2);
      this.varint(b.length);
      this.push(b);
    }
    string(field, s) {
      this.bytes(field, enc.encode(s));
    }
    finish() {
      const out = new Uint8Array(this.len);
      let o = 0;
      for (const p of this.parts) {
        out.set(p, o);
        o += p.length;
      }
      return out;
    }
  };
  function parseFields(buf) {
    const fields = /* @__PURE__ */ new Map();
    let i = 0;
    const varint = () => {
      let r = 0n, shift = 0n, b;
      do {
        if (i >= buf.length) throw new Error("protobuf: truncated varint");
        b = buf[i++];
        r |= BigInt(b & 127) << shift;
        shift += 7n;
      } while (b & 128);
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
        v = buf.subarray(i, i + n);
        i += n;
      } else if (wire === 1) {
        i += 8;
        continue;
      } else if (wire === 5) {
        i += 4;
        continue;
      } else throw new Error(`protobuf: wire type ${wire} not supported`);
      if (!fields.has(field)) fields.set(field, []);
      fields.get(field).push(v);
    }
    return fields;
  }
  var one = (f, n, d) => (f.get(n) ?? [d]).at(-1);
  var str = (f, n) => dec.decode(one(f, n, new Uint8Array(0)));
  var headersOf = (f, n) => Object.fromEntries((f.get(n) ?? []).map((h) => {
    const hf = parseFields(h);
    return [str(hf, 1).toLowerCase(), str(hf, 2)];
  }));
  function encodeTransportFrame({ chunkId, chunkIndex = 0, totalChunks = 1, payload }) {
    const w = new Writer();
    w.uint(1, chunkId, true);
    w.uint(2, chunkIndex, true);
    w.uint(3, totalChunks, true);
    w.bytes(4, payload, true);
    return w.finish();
  }
  function decodeTransportFrame(buf) {
    const f = parseFields(buf);
    return {
      chunkId: BigInt.asIntN(64, one(f, 1, 0n)),
      chunkIndex: Number(one(f, 2, 0n)),
      totalChunks: Number(one(f, 3, 0n)),
      payload: one(f, 4, new Uint8Array(0))
    };
  }
  function encodeServiceRequest(service, payload) {
    const w = new Writer();
    w.uint(1, service);
    w.bytes(2, payload);
    return w.finish();
  }
  function encodeRequestFrame(streamId, { verb, path, headers = [], body = new Uint8Array(0), endBody = true }) {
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
  function decodeServiceResponse(buf) {
    return one(parseFields(buf), 1, new Uint8Array(0));
  }
  function decodeServiceFrame(buf) {
    const f = parseFields(buf);
    const out = { streamId: Number(BigInt.asIntN(64, one(f, 1, 0n))), kind: null };
    if (f.has(3)) {
      const r = parseFields(one(f, 3));
      Object.assign(out, {
        kind: "response",
        status: Number(BigInt.asIntN(32, one(r, 1, 0n))),
        headers: headersOf(r, 2),
        body: one(r, 3, new Uint8Array(0)),
        endBody: one(r, 4, 0n) !== 0n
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

  // src/routes.json
  var routes_default = [
    {
      method: "shopping.merchant_details",
      http: "GET",
      path: "/api/shopping"
    },
    {
      method: "shopping.product_details",
      http: "GET",
      path: "/api/shopping"
    },
    {
      method: "shopping.cart",
      http: "GET",
      path: "/api/shopping/cart"
    },
    {
      method: "shopping.events",
      http: "POST",
      path: "/api/shopping/events"
    },
    {
      method: "saved.default_status",
      http: "GET",
      path: "/api/saved/default"
    },
    {
      method: "saved.default_save",
      http: "POST",
      path: "/api/saved/default"
    },
    {
      method: "saved.item_delete",
      http: "DELETE",
      path: "/api/saved/items/{item_id}"
    },
    {
      method: "hotels.results",
      http: "GET",
      path: "/api/hotels/results",
      service: "daemon",
      noiseOnly: true,
      channel: "main",
      maxResponseBytes: 2097152
    },
    {
      method: "hotels.details",
      http: "GET",
      path: "/api/hotels/details",
      service: "daemon",
      noiseOnly: true,
      channel: "main",
      maxResponseBytes: 2097152
    },
    {
      method: "hotels.events",
      http: "POST",
      path: "/api/hotels/events",
      service: "daemon",
      noiseOnly: true,
      channel: "main",
      maxResponseBytes: 16384
    },
    {
      method: "rv_migration.enable_import",
      http: "POST",
      path: "/rv-migration/enable-import",
      service: "vault",
      noiseOnly: true,
      requestBody: "empty",
      requestTimeoutMs: 4e4,
      maxResponseBytes: 16384
    },
    {
      method: "rv_migration.enable_export",
      http: "POST",
      path: "/yolk/v1/rv-migration/enable-export",
      service: "yolk",
      noiseOnly: true,
      requestBody: "empty",
      requestTimeoutMs: 12e4,
      maxResponseBytes: 16384
    },
    {
      method: "vault.luks_status",
      http: "GET",
      path: "/luks/status",
      service: "vault",
      noiseOnly: true
    },
    {
      method: "link_preview",
      http: "POST",
      path: "/api/link-preview",
      noiseOnly: true,
      maxResponseBytes: 196608
    },
    {
      method: "browser_activity.snapshot",
      http: "GET",
      path: "/api/browser-activity/actions/{action_id}/snapshot",
      responseType: "binary",
      channel: "media"
    },
    {
      method: "computer.preview",
      http: "GET",
      path: "/api/computer/previews/{task_id}/{sha256}",
      responseType: "binary",
      channel: "media"
    },
    {
      method: "chat.history",
      http: "GET",
      path: "/chat/history"
    },
    {
      method: "professional_consent.resume",
      http: "POST",
      path: "/api/professional-consent/resume"
    },
    {
      method: "chat.mark_seen",
      http: "POST",
      path: "/api/chat/{thread_id}/seen"
    },
    {
      method: "chat.sxs.select",
      http: "POST",
      path: "/api/chat/sxs/select"
    },
    {
      method: "avatar.videos",
      http: "GET",
      path: "/avatar/videos",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "sharing.eligibility",
      http: "GET",
      path: "/api/sharing/eligibility",
      service: "daemon",
      noiseOnly: true,
      requestTimeoutMs: 15e3
    },
    {
      method: "sharing.attempt",
      http: "POST",
      path: "/api/sharing/attempt",
      service: "daemon",
      noiseOnly: true,
      requestTimeoutMs: 35e3
    },
    {
      method: "sharing.prepare",
      http: "POST",
      path: "/api/sharing/prepare",
      service: "daemon",
      noiseOnly: true,
      requestTimeoutMs: 3e4
    },
    {
      method: "sharing.publish",
      http: "POST",
      path: "/api/sharing/publish",
      service: "daemon",
      noiseOnly: true,
      requestTimeoutMs: 6e4
    },
    {
      method: "activity.list",
      http: "GET",
      path: "/activity"
    },
    {
      method: "activity.get",
      http: "GET",
      path: "/activity/{id}"
    },
    {
      method: "activity.goal_actions",
      http: "GET",
      path: "/activity/goals/{goal_id}/actions"
    },
    {
      method: "activity.subscribe",
      http: "POST",
      path: "/activity/subscribe",
      noiseOnly: true,
      streamMode: "subscription"
    },
    {
      method: "tasks.list",
      http: "GET",
      path: "/tasks"
    },
    {
      method: "tasks.runs",
      http: "GET",
      path: "/tasks/runs"
    },
    {
      method: "tasks.run",
      http: "POST",
      path: "/tasks/{job_id}/run"
    },
    {
      method: "tasks.pause",
      http: "POST",
      path: "/api/tasks/{job_id}/pause",
      requestBody: "empty"
    },
    {
      method: "tasks.resume",
      http: "POST",
      path: "/api/tasks/{job_id}/resume",
      requestBody: "empty"
    },
    {
      method: "tasks.delete",
      http: "DELETE",
      path: "/api/tasks/{job_id}",
      requestBody: "empty"
    },
    {
      method: "sessions.list",
      http: "GET",
      path: "/api/session/list"
    },
    {
      method: "sessions.get",
      http: "GET",
      path: "/api/session/list/{id}"
    },
    {
      method: "skills.list",
      http: "GET",
      path: "/skills"
    },
    {
      method: "skills.disconnect",
      http: "POST",
      path: "/skills/disconnect"
    },
    {
      method: "skills.set_disabled",
      http: "POST",
      path: "/skills/set-disabled"
    },
    {
      method: "subagents.list",
      http: "GET",
      path: "/subagents"
    },
    {
      method: "subagents.status",
      http: "GET",
      path: "/subagents/status"
    },
    {
      method: "config.get",
      http: "GET",
      path: "/config"
    },
    {
      method: "config.update",
      http: "PATCH",
      path: "/config"
    },
    {
      method: "vm.health",
      http: "GET",
      path: "/health"
    },
    {
      method: "bug_report_logs.create",
      http: "POST",
      path: "/api/debug/bug-report-logs",
      noiseOnly: true,
      requestTimeoutMs: 9e5
    },
    {
      method: "bug_report_logs.download",
      http: "GET",
      path: "/api/debug/bug-report-logs/{file_id}",
      noiseOnly: true,
      responseType: "binary",
      maxResponseBytes: 7864320,
      requestTimeoutMs: 12e4,
      channel: "media"
    },
    {
      method: "home_link_bug_reports.collect",
      http: "POST",
      path: "/api/debug/home-link-bug-reports",
      requestBody: "empty",
      noiseOnly: true,
      requestTimeoutMs: 35e3
    },
    {
      method: "dyi.export",
      http: "POST",
      path: "/api/dyi/export",
      service: "daemon",
      requestBody: "empty",
      noiseOnly: true,
      responseType: "binary",
      requestTimeoutMs: 39e5,
      responseIdleTimeoutMs: 39e5,
      channel: "media"
    },
    {
      method: "product_improvements.get",
      http: "GET",
      path: "/api/product-improvements",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "product_improvements.set",
      http: "POST",
      path: "/api/product-improvements",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "email.mailbox.get",
      http: "GET",
      path: "/api/email/mailbox",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "email.mailbox.setup",
      http: "GET",
      path: "/api/email/mailbox/setup",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "email.mailbox.create",
      http: "POST",
      path: "/api/email/mailbox",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "email.mailbox.update",
      http: "PATCH",
      path: "/api/email/mailbox",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "email.mailbox.address_availability",
      http: "GET",
      path: "/api/email/mailbox/address-availability",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "email.mailbox.setup.end",
      http: "POST",
      path: "/api/email/mailbox/setup/end",
      service: "daemon",
      noiseOnly: true,
      requestBody: "empty"
    },
    {
      method: "email.mailbox.delete",
      http: "DELETE",
      path: "/api/email/mailbox",
      service: "daemon",
      noiseOnly: true,
      requestBody: "empty"
    },
    {
      method: "email.messages.get",
      http: "GET",
      path: "/api/email/messages/{message_id}",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "email.messages.delete",
      http: "DELETE",
      path: "/api/email/messages/{message_id}",
      service: "daemon",
      noiseOnly: true,
      requestBody: "empty"
    },
    {
      method: "email.attachment.get",
      http: "GET",
      path: "/api/email/messages/{message_id}/attachments/{index}",
      service: "daemon",
      noiseOnly: true,
      maxResponseBytes: 37748736
    },
    {
      method: "email.threads.list",
      http: "GET",
      path: "/api/email/threads",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "email.threads.get",
      http: "GET",
      path: "/api/email/threads/{thread_id}",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "email.owners.list",
      http: "GET",
      path: "/api/email/owners",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "email.owners.revoke",
      http: "DELETE",
      path: "/api/email/owners/{owner_id}",
      service: "daemon",
      noiseOnly: true,
      requestBody: "empty"
    },
    {
      method: "email.owner_challenges.create",
      http: "POST",
      path: "/api/email/owners/challenges",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "email.owner_challenges.verify",
      http: "POST",
      path: "/api/email/owners/challenges/{challenge_id}/verify",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "email.settings.get",
      http: "GET",
      path: "/api/email/settings",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "email.settings.update",
      http: "PATCH",
      path: "/api/email/settings",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "email.owner_candidates.list",
      http: "GET",
      path: "/api/email/owner-candidates",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "invite.badge.get",
      http: "GET",
      path: "/api/invite/badge",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "invite.badge.seen",
      http: "POST",
      path: "/api/invite/badge/seen",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "vm.enrollment_health",
      http: "GET",
      path: "/health/enrollment"
    },
    {
      method: "voice.user_speech_started",
      http: "POST",
      path: "/api/voice/user-speech-started"
    },
    {
      method: "voice.calls.user_speech",
      http: "POST",
      path: "/api/voice/calls/user-speech"
    },
    {
      method: "voice.active_voice",
      http: "GET",
      path: "/api/voice/active-voice"
    },
    {
      method: "voice.active_voice.save",
      http: "POST",
      path: "/api/voice/active-voice"
    },
    {
      method: "voice.calls.media_endpoint",
      http: "GET",
      path: "/api/voice/calls/media-endpoint"
    },
    {
      method: "voice.available_voices",
      http: "GET",
      path: "/api/voice/available-voices"
    },
    {
      method: "voice.catalog",
      http: "GET",
      path: "/api/voice/catalog"
    },
    {
      method: "voice.catalog_filters",
      http: "GET",
      path: "/api/voice/catalog/filters"
    },
    {
      method: "voice.speak",
      http: "POST",
      path: "/api/voice/speak",
      noiseOnly: true,
      channel: "media",
      responseType: "binary",
      maxResponseBytes: 4194304,
      requestTimeoutMs: 2e4,
      responseIdleTimeoutMs: 3e4
    },
    {
      method: "voice.custom_voices.list",
      http: "GET",
      path: "/api/voice/custom-voices"
    },
    {
      method: "voice.custom_voices.rename",
      http: "PATCH",
      path: "/api/voice/custom-voices/{saved_voice_id}"
    },
    {
      method: "voice.custom_voices.delete",
      http: "DELETE",
      path: "/api/voice/custom-voices/{saved_voice_id}",
      requestBody: "empty"
    },
    {
      method: "voice.pipeline_profiles",
      http: "GET",
      path: "/api/voice/pipeline-profiles"
    },
    {
      method: "voice.select_pipeline_profile",
      http: "POST",
      path: "/api/voice/pipeline-profile"
    },
    {
      method: "voice.s2s_prompts",
      http: "GET",
      path: "/api/voice/s2s-prompts"
    },
    {
      method: "voice.select_s2s_prompt",
      http: "POST",
      path: "/api/voice/s2s-prompt"
    },
    {
      method: "voice.companion_models",
      http: "GET",
      path: "/api/voice/companion-models"
    },
    {
      method: "voice.select_companion_model",
      http: "POST",
      path: "/api/voice/companion-model"
    },
    {
      method: "voice.avatar_video.prepare",
      http: "POST",
      path: "/api/voice/avatar-video/prepare",
      noiseOnly: true,
      requestTimeoutMs: 8e3
    },
    {
      method: "client.runtime_state",
      http: "POST",
      path: "/api/client/runtime-state",
      noiseOnly: true
    },
    {
      method: "voice.start_call",
      http: "POST",
      path: "/api/voice/start-call"
    },
    {
      method: "voice.end_call",
      http: "POST",
      path: "/api/voice/end-call"
    },
    {
      method: "voice.onboarding.reset",
      http: "POST",
      path: "/api/voice/onboarding/reset"
    },
    {
      method: "voice.announcement",
      http: "GET",
      path: "/api/voice/announcement",
      requestTimeoutMs: 3e3
    },
    {
      method: "messenger.fb-check",
      http: "GET",
      path: "/api/messenger/fb-check"
    },
    {
      method: "messenger.pin_status",
      http: "GET",
      path: "/api/messenger_companion/pin-status"
    },
    {
      method: "messenger_companion.unlock",
      http: "POST",
      path: "/api/messenger_companion/unlock"
    },
    {
      method: "messenger-read.unlock",
      http: "POST",
      path: "/api/messenger-read/unlock"
    },
    {
      method: "foa.accounts",
      http: "GET",
      path: "/api/foa/accounts"
    },
    {
      method: "foa_auth.callback",
      http: "POST",
      path: "/api/foa_auth/callback",
      service: "authd"
    },
    {
      method: "channels.status",
      http: "GET",
      path: "/channels/status"
    },
    {
      method: "channels.link",
      http: "POST",
      path: "/channels/link"
    },
    {
      method: "channels.unlink",
      http: "POST",
      path: "/channels/unlink"
    },
    {
      method: "shared_agents.list",
      http: "GET",
      path: "/shared-agents"
    },
    {
      method: "shared_agents.capabilities",
      http: "GET",
      path: "/shared-agents/capabilities"
    },
    {
      method: "shared_agents.detail",
      http: "GET",
      path: "/shared-agents/{shared_agent_id}"
    },
    {
      method: "shared_agents.delete",
      http: "DELETE",
      path: "/shared-agents/{shared_agent_id}"
    },
    {
      method: "shared_agents.state.update",
      http: "PATCH",
      path: "/shared-agents/{shared_agent_id}/state"
    },
    {
      method: "shared_agents.identity.update",
      http: "PATCH",
      path: "/shared-agents/{shared_agent_id}/identity"
    },
    {
      method: "shared_agents.definition",
      http: "GET",
      path: "/shared-agents/{shared_agent_id}/definition"
    },
    {
      method: "shared_agents.create",
      http: "POST",
      path: "/shared-agents/create-idempotent"
    },
    {
      method: "shared_agents.definition.update",
      http: "PATCH",
      path: "/shared-agents/{shared_agent_id}/definition"
    },
    {
      method: "shared_agents.shares.list",
      http: "GET",
      path: "/shared-agents/{shared_agent_id}/shares"
    },
    {
      method: "shared_agents.shares.create",
      http: "POST",
      path: "/shared-agents/{shared_agent_id}/shares"
    },
    {
      method: "shared_agents.shares.conversation",
      http: "GET",
      path: "/shared-agents/{shared_agent_id}/shares/{share_id}/conversation"
    },
    {
      method: "shared_agents.shares.revoke",
      http: "POST",
      path: "/shared-agents/{shared_agent_id}/shares/{share_id}/revoke"
    },
    {
      method: "shared_agents.remote.open",
      http: "POST",
      path: "/api/shared-agents/remote/open",
      noiseOnly: true,
      streamMode: "subscription",
      connectionClass: "shared_agent"
    },
    {
      method: "shared_agents.remote.send",
      http: "POST",
      path: "/api/shared-agents/remote/send",
      noiseOnly: true,
      connectionClass: "shared_agent"
    },
    {
      method: "memory.search",
      http: "POST",
      path: "/memory/search"
    },
    {
      method: "memory.get",
      http: "POST",
      path: "/memory/get"
    },
    {
      method: "memory.consolidate",
      http: "POST",
      path: "/memory/consolidate"
    },
    {
      method: "memory.reindex",
      http: "POST",
      path: "/memory/reindex"
    },
    {
      method: "appeals.packet",
      http: "GET",
      path: "/api/safety-appeals/file",
      service: "daemon",
      noiseOnly: true,
      responseType: "binary"
    },
    {
      method: "appeals.submit",
      http: "POST",
      path: "/api/safety-appeals",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "bootstrap.reset",
      http: "POST",
      path: "/bootstrap/reset"
    },
    {
      method: "subscription.callback",
      http: "POST",
      path: "/subscription/callback"
    },
    {
      method: "subscription.redeem_complimentary",
      http: "POST",
      path: "/subscription/redeem-complimentary",
      requestTimeoutMs: 9e4
    },
    {
      method: "reactions.toggle",
      http: "POST",
      path: "/reactions/toggle"
    },
    {
      method: "oauth.callback",
      http: "POST",
      path: "/oauth/callback",
      service: "authd"
    },
    {
      method: "ac_oauth.callback",
      http: "POST",
      path: "/ac_oauth/callback"
    },
    {
      method: "github.installation.callback",
      http: "POST",
      path: "/api/github/installation/callback"
    },
    {
      method: "api_key_auth.callback",
      http: "POST",
      path: "/api_key_auth/callback",
      service: "authd"
    },
    {
      method: "custom_connectors.register",
      http: "POST",
      path: "/v1/custom-connectors/register",
      service: "authd",
      aliases: [
        "custom_oauth_connector.register"
      ]
    },
    {
      method: "custom_connectors.list",
      http: "POST",
      path: "/v1/custom-connectors/list",
      service: "authd"
    },
    {
      method: "custom_connectors.delete",
      http: "POST",
      path: "/v1/custom-connectors/delete",
      service: "authd"
    },
    {
      method: "vm_migrations.latest",
      http: "GET",
      path: "/api/vm-migrations/latest",
      noiseOnly: true
    },
    {
      method: "connectors.accounts",
      http: "GET",
      path: "/connectors/{id}/accounts"
    },
    {
      method: "connectors.accounts_unlink",
      http: "POST",
      path: "/connectors/{id}/accounts/{account_id}/unlink"
    },
    {
      method: "connectors.accounts_link",
      http: "POST",
      path: "/connectors/{id}/accounts/link?capabilities={capabilities}"
    },
    {
      method: "connectors.list",
      http: "GET",
      path: "/connectors"
    },
    {
      method: "connectors.homepage",
      http: "GET",
      path: "/connectors/homepage"
    },
    {
      method: "announcements.get",
      http: "GET",
      path: "/announcements"
    },
    {
      method: "announcements.seen",
      http: "POST",
      path: "/announcements/seen"
    },
    {
      method: "connectors.get",
      http: "GET",
      path: "/connectors/{id}"
    },
    {
      method: "connectors.connect_info",
      http: "GET",
      path: "/connectors/{id}/connect/info"
    },
    {
      method: "connectors.connect",
      http: "POST",
      path: "/connectors/{id}/connect"
    },
    {
      method: "connectors.permissions",
      http: "GET",
      path: "/connectors/{id}/permissions"
    },
    {
      method: "connectors.scope_link",
      http: "POST",
      path: "/connectors/{id}/scopes/{method}/link"
    },
    {
      method: "connectors.scope_status",
      http: "POST",
      path: "/connectors/{id}/scopes/{method}/status"
    },
    {
      method: "connectors.reconnect",
      http: "POST",
      path: "/connectors/{id}/reconnect"
    },
    {
      method: "connectors.accounts_reconnect",
      http: "POST",
      path: "/connectors/{id}/accounts/{account_id}/reconnect"
    },
    {
      method: "connectors.disconnect",
      http: "POST",
      path: "/connectors/{id}/disconnect"
    },
    {
      method: "connectors.webhooks",
      http: "GET",
      path: "/connectors/{id}/webhooks"
    },
    {
      method: "connectors.webhook_setup_start",
      http: "POST",
      path: "/connectors/{id}/webhooks/{source_id}/setup"
    },
    {
      method: "connectors.webhook_setup_retry",
      http: "POST",
      path: "/connectors/{id}/webhooks/setups/{binding_id}/retry"
    },
    {
      method: "connectors.webhook_setup_cancel",
      http: "POST",
      path: "/connectors/{id}/webhooks/setups/{binding_id}/cancel"
    },
    {
      method: "consent_auth.callback",
      http: "POST",
      path: "/consent_auth/callback"
    },
    {
      method: "username_password_auth.callback",
      http: "POST",
      path: "/username_password_auth/callback",
      service: "authd"
    },
    {
      method: "whatsapp.login",
      http: "POST",
      path: "/whatsapp/login"
    },
    {
      method: "whatsapp.install",
      http: "POST",
      path: "/whatsapp/install"
    },
    {
      method: "whatsapp_companion.link",
      http: "POST",
      path: "/whatsapp_companion/link"
    },
    {
      method: "whatsapp_companion.status",
      http: "GET",
      path: "/whatsapp_companion/status"
    },
    {
      method: "browser_stream.attach",
      http: "POST",
      path: "/api/browser-task/{task_id}/websockify?mode=attach",
      noiseOnly: true
    },
    {
      method: "voice.dictation",
      http: "POST",
      path: "/api/voice/dictation?sample_rate_hz={sample_rate_hz}",
      noiseOnly: true
    },
    {
      method: "browser_task.get",
      http: "GET",
      path: "/api/browser-task/{task_id}"
    },
    {
      method: "browser_task.clipboard.readiness",
      http: "POST",
      path: "/api/browser-task/{task_id}/clipboard/readiness",
      noiseOnly: true,
      maxResponseBytes: 2048
    },
    {
      method: "browser_task.clipboard.copy",
      http: "POST",
      path: "/api/browser-task/{task_id}/clipboard/copy",
      noiseOnly: true,
      maxResponseBytes: 370688
    },
    {
      method: "browser_task.clipboard.paste",
      http: "POST",
      path: "/api/browser-task/{task_id}/clipboard/paste",
      noiseOnly: true,
      maxResponseBytes: 2048
    },
    {
      method: "browser_task.takeover",
      http: "POST",
      path: "/api/browser-task/{task_id}/takeover"
    },
    {
      method: "browser_task.present",
      http: "POST",
      path: "/api/browser-task/{task_id}/present"
    },
    {
      method: "browser_task.viewer",
      http: "PATCH",
      path: "/api/browser-task/{task_id}/viewer",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "browser_task.heartbeat",
      http: "POST",
      path: "/api/browser-task/{task_id}/heartbeat"
    },
    {
      method: "browser_task.close",
      http: "POST",
      path: "/api/browser-task/{task_id}/close"
    },
    {
      method: "browser_task.release",
      http: "POST",
      path: "/api/browser-task/{task_id}/release"
    },
    {
      method: "browser_task.stop",
      http: "POST",
      path: "/api/browser-task/{task_id}/stop"
    },
    {
      method: "browser_task.refresh_environment",
      http: "POST",
      path: "/api/browser-task/{task_id}/refresh-environment",
      requestTimeoutMs: 15e4
    },
    {
      method: "browser_task.end_and_release",
      http: "POST",
      path: "/api/browser-task/{task_id}/end-and-release",
      requestTimeoutMs: 12e4
    },
    {
      method: "browser_task.lease_info",
      http: "GET",
      path: "/api/browser-task/{task_id}/lease"
    },
    {
      method: "browser.debug_access.get",
      http: "GET",
      path: "/api/browser/debug-access",
      noiseOnly: true
    },
    {
      method: "browser.lease_overrides.get",
      http: "GET",
      path: "/api/browser/lease-overrides",
      noiseOnly: true
    },
    {
      method: "browser.lease_overrides.set",
      http: "PATCH",
      path: "/api/browser/lease-overrides",
      noiseOnly: true
    },
    {
      method: "browser.lease_overrides.release",
      http: "POST",
      path: "/api/browser/lease-overrides/release",
      noiseOnly: true,
      requestTimeoutMs: 12e4
    },
    {
      method: "search.debug_overrides.get",
      http: "GET",
      path: "/api/search/debug-overrides",
      noiseOnly: true
    },
    {
      method: "search.debug_overrides.set",
      http: "PATCH",
      path: "/api/search/debug-overrides",
      noiseOnly: true
    },
    {
      method: "browser.lease",
      http: "POST",
      path: "/api/browser/lease",
      requestTimeoutMs: 12e4
    },
    {
      method: "computer.context",
      http: "GET",
      path: "/api/computer/context"
    },
    {
      method: "browser.cookies.clear",
      http: "POST",
      path: "/api/browser/cookies/clear",
      noiseOnly: true,
      requestTimeoutMs: 31e4
    },
    {
      method: "browser.local_testing.get",
      http: "GET",
      path: "/api/browser/local-testing",
      noiseOnly: true,
      requestTimeoutMs: 9e4
    },
    {
      method: "browser.local_testing.set",
      http: "PATCH",
      path: "/api/browser/local-testing",
      noiseOnly: true,
      requestTimeoutMs: 9e4
    },
    {
      method: "identity",
      http: "GET",
      path: "/identity"
    },
    {
      method: "avatar.assets",
      http: "GET",
      path: "/avatar/assets"
    },
    {
      method: "chat.themes",
      http: "GET",
      path: "/api/chat/themes"
    },
    {
      method: "chat.themes.set",
      http: "POST",
      path: "/api/chat/themes/set"
    },
    {
      method: "iframe.call",
      http: "POST",
      path: "/call"
    },
    {
      method: "voice.calls.join",
      http: "POST",
      path: "/voice/calls/join"
    },
    {
      method: "artifacts.share",
      http: "POST",
      path: "/artifacts/share"
    },
    {
      method: "artifacts.remove",
      http: "POST",
      path: "/artifacts/remove"
    },
    {
      method: "artifacts.fetch_url",
      http: "GET",
      path: "/artifacts/fetch_url"
    },
    {
      method: "artifacts.list",
      http: "GET",
      path: "/api/artifacts"
    },
    {
      method: "artifacts.pin",
      http: "POST",
      path: "/api/artifacts/pin",
      noiseOnly: true
    },
    {
      method: "artifacts.slides.rebuild",
      http: "POST",
      path: "/api/artifacts/slides/rebuild",
      noiseOnly: true,
      requestTimeoutMs: 18e4
    },
    {
      method: "onboarding.variants",
      http: "GET",
      path: "/api/onboarding/variants"
    },
    {
      method: "onboarding.pages.start",
      http: "POST",
      path: "/onboarding/pages"
    },
    {
      method: "onboarding.complete",
      http: "POST",
      path: "/onboarding/complete"
    },
    {
      method: "onboarding.reset",
      http: "POST",
      path: "/onboarding/reset"
    },
    {
      method: "onboarding.tasks",
      http: "GET",
      path: "/onboarding/tasks"
    },
    {
      method: "onboarding.identity",
      http: "GET",
      path: "/onboarding/identity"
    },
    {
      method: "onboarding.identity.set",
      http: "POST",
      path: "/onboarding/identity"
    },
    {
      method: "goal_prompt",
      http: "POST",
      path: "/goal_prompt"
    },
    {
      method: "goals.list",
      http: "GET",
      path: "/goals"
    },
    {
      method: "goals.get",
      http: "GET",
      path: "/goals/{id}"
    },
    {
      method: "goals.update",
      http: "PATCH",
      path: "/goals/{id}"
    },
    {
      method: "goals.reorder",
      http: "PATCH",
      path: "/goals/{id}/order"
    },
    {
      method: "goals.delete",
      http: "DELETE",
      path: "/goals/{id}"
    },
    {
      method: "podcasts.episodes.list",
      http: "GET",
      path: "/api/podcasts/episodes"
    },
    {
      method: "podcasts.feed.get",
      http: "GET",
      path: "/api/podcasts/feed"
    },
    {
      method: "podcasts.feeds.list",
      http: "GET",
      path: "/api/podcasts/feeds"
    },
    {
      method: "podcasts.episode.delete",
      http: "DELETE",
      path: "/api/podcasts/episodes/{slug}"
    },
    {
      method: "goals.suggestions.decide",
      http: "POST",
      path: "/goals/{goal_id}/suggestions/{suggestion_id}/decision"
    },
    {
      method: "api.idea-cards.list",
      http: "GET",
      path: "/api/idea-cards"
    },
    {
      method: "api.ideas.reset",
      http: "POST",
      path: "/api/ideas/reset"
    },
    {
      method: "api.ideas.engagement",
      http: "POST",
      path: "/api/ideas/{id}/engagement"
    },
    {
      method: "api.ideas.feedback",
      http: "POST",
      path: "/api/ideas/{id}/feedback"
    },
    {
      method: "api.idea-cards.detail",
      http: "GET",
      path: "/api/idea-cards/{ideaCardId}"
    },
    {
      method: "api.idea-cards.execute",
      http: "POST",
      path: "/api/idea-cards/{ideaCardId}/execute"
    },
    {
      method: "api.idea-cards.share",
      http: "POST",
      path: "/api/idea-cards/{ideaCardId}/share",
      noiseOnly: true
    },
    {
      method: "api.idea-cards.share-preview",
      http: "GET",
      path: "/api/idea-cards/{ideaCardId}/share-preview",
      noiseOnly: true
    },
    {
      method: "api.idea-cards.debug",
      http: "GET",
      path: "/api/idea-cards/{ideaCardId}/debug"
    },
    {
      method: "ads.details",
      http: "GET",
      path: "/api/ads/details"
    },
    {
      method: "feed.list",
      http: "GET",
      path: "/api/feed"
    },
    {
      method: "feed.infinite",
      http: "GET",
      path: "/api/feed/infinite",
      noiseOnly: true,
      streamMode: "records"
    },
    {
      method: "feed.status",
      http: "GET",
      path: "/api/feed/status"
    },
    {
      method: "feed.search",
      http: "GET",
      path: "/api/feed/search"
    },
    {
      method: "feed.unit",
      http: "GET",
      path: "/api/feed/units/{unit_id}"
    },
    {
      method: "feed.unit.delete",
      http: "DELETE",
      path: "/api/feed/units/{unit_id}"
    },
    {
      method: "feed.unit.reaction",
      http: "POST",
      path: "/api/feed/units/{unit_id}/reaction"
    },
    {
      method: "feed.unit.tap",
      http: "POST",
      path: "/api/feed/units/{unit_id}/tap"
    },
    {
      method: "feed.units.seen",
      http: "POST",
      path: "/api/feed/units/seen"
    },
    {
      method: "feed.reorder",
      http: "POST",
      path: "/api/feed/reorder"
    },
    {
      method: "feed.regenerate",
      http: "POST",
      path: "/api/feed/regenerate"
    },
    {
      method: "feed.prompt.get",
      http: "GET",
      path: "/api/feed/prompt"
    },
    {
      method: "feed.prompt.update",
      http: "PATCH",
      path: "/api/feed/prompt"
    },
    {
      method: "feed.prompts.delete",
      http: "DELETE",
      path: "/api/feed/prompts/{prompt_id}"
    },
    {
      method: "feed.social_source_icon",
      http: "GET",
      path: "/api/feed/social-source-icon/{source}",
      responseType: "binary",
      channel: "media"
    },
    {
      method: "feed.unit.media",
      http: "GET",
      path: "/api/feed/units/{unit_id}/media/{handle}",
      responseType: "binary",
      channel: "media"
    },
    {
      method: "redteam.mocks.apply",
      http: "POST",
      path: "/redteam/mocks"
    },
    {
      method: "redteam.mocks.clear",
      http: "DELETE",
      path: "/redteam/mocks"
    },
    {
      method: "redteam.mocks.get",
      http: "GET",
      path: "/redteam/mocks"
    },
    {
      method: "redteam.sidecar.tail",
      http: "GET",
      path: "/redteam/mocks/sidecar"
    },
    {
      method: "check",
      http: "GET",
      path: "/check"
    },
    {
      method: "session.start",
      http: "POST",
      path: "/session/start"
    },
    {
      method: "session.archive",
      http: "POST",
      path: "/session/archive"
    },
    {
      method: "session.unarchive",
      http: "POST",
      path: "/session/unarchive"
    },
    {
      method: "session.pin",
      http: "POST",
      path: "/session/pin"
    },
    {
      method: "session.unpin",
      http: "POST",
      path: "/session/unpin"
    },
    {
      method: "session.rename",
      http: "POST",
      path: "/session/rename"
    },
    {
      method: "session.delete",
      http: "POST",
      path: "/session/delete"
    },
    {
      method: "chat.unread_count",
      http: "GET",
      path: "/chat/unread-count"
    },
    {
      method: "chat.poke",
      http: "POST",
      path: "/chat/poke"
    },
    {
      method: "onboarding.state",
      http: "GET",
      path: "/onboarding"
    },
    {
      method: "onboarding.questions",
      http: "GET",
      path: "/onboarding/questions"
    },
    {
      method: "spaces.list",
      http: "GET",
      path: "/spaces/v2"
    },
    {
      method: "spaces.side_chat.get",
      http: "GET",
      path: "/api/spaces/{space_id}/side-chat",
      noiseOnly: true
    },
    {
      method: "spaces.side_chat.set",
      http: "PUT",
      path: "/api/spaces/{space_id}/side-chat",
      noiseOnly: true
    },
    {
      method: "spaces.rename",
      http: "POST",
      path: "/spaces/rename"
    },
    {
      method: "spaces.delete",
      http: "DELETE",
      path: "/spaces/v2/{slug}"
    },
    {
      method: "spaces.owned.delete",
      http: "DELETE",
      path: "/spaces/v2/{slug}?source=space"
    },
    {
      method: "spaces.saved.delete",
      http: "DELETE",
      path: "/spaces/v2/{slug}?source=saved_space"
    },
    {
      method: "spaces.save",
      http: "POST",
      path: "/spaces/v2/{slug}/save"
    },
    {
      method: "artifacts.save",
      http: "POST",
      path: "/api/artifacts/save",
      noiseOnly: true
    },
    {
      method: "artifacts.participation.get",
      http: "GET",
      path: "/api/artifacts/participation",
      noiseOnly: true
    },
    {
      method: "artifacts.participation.update",
      http: "POST",
      path: "/api/artifacts/participation",
      noiseOnly: true
    },
    {
      method: "spaces.share.review",
      http: "GET",
      path: "/spaces/share/{slug}/review"
    },
    {
      method: "spaces.share",
      http: "POST",
      path: "/spaces/share/{slug}",
      requestTimeoutMs: 6e5
    },
    {
      method: "spaces.share.settings",
      http: "GET",
      path: "/spaces/share/{slug}/settings"
    },
    {
      method: "spaces.sharing.settings",
      http: "GET",
      path: "/spaces/share/{slug}/settings",
      requestTimeoutMs: 6e5
    },
    {
      method: "spaces.audience.get",
      http: "GET",
      path: "/spaces/share/{slug}/audience",
      requestTimeoutMs: 6e5
    },
    {
      method: "spaces.audience.set",
      http: "POST",
      path: "/spaces/share/{slug}/audience/update",
      requestTimeoutMs: 6e5
    },
    {
      method: "spaces.share.settings.save",
      http: "POST",
      path: "/spaces/share/{slug}/settings",
      requestTimeoutMs: 6e5
    },
    {
      method: "spaces.share.status",
      http: "GET",
      path: "/spaces/share/{slug}"
    },
    {
      method: "spaces.unshare",
      http: "DELETE",
      path: "/spaces/share/{slug}"
    },
    {
      method: "spaces.share.fix",
      http: "POST",
      path: "/spaces/share/{slug}/fix"
    },
    {
      method: "spaces.share.template.publish",
      http: "POST",
      path: "/api/spaces/share/{slug}/template",
      noiseOnly: true
    },
    {
      method: "spaces.share.template.withdraw",
      http: "DELETE",
      path: "/api/spaces/share/{slug}/template",
      noiseOnly: true
    },
    {
      method: "spaces.share.template.tables",
      http: "POST",
      path: "/api/spaces/share/{slug}/template/tables",
      noiseOnly: true,
      requestTimeoutMs: 11e4
    },
    {
      method: "spaces.templates.card",
      http: "POST",
      path: "/api/spaces/templates/card",
      noiseOnly: true
    },
    {
      method: "spaces.debug.summary",
      http: "GET",
      path: "/spaces/{slug}/debug/summary"
    },
    {
      method: "spaces.debug.invocations",
      http: "GET",
      path: "/spaces/{slug}/debug/invocations"
    },
    {
      method: "spaces.debug.invocation",
      http: "GET",
      path: "/spaces/{slug}/debug/invocations/{invocation_id}"
    },
    {
      method: "spaces.debug.log",
      http: "GET",
      path: "/spaces/{slug}/debug/log"
    },
    {
      method: "spaces.export_html",
      http: "GET",
      path: "/spaces/{slug}/export.html",
      responseType: "binary",
      channel: "media"
    },
    {
      method: "spaces.cvm.render",
      http: "GET",
      path: "/spaces/cvm/{slug}/",
      responseType: "binary",
      channel: "media"
    },
    {
      method: "spaces.cvm.get",
      http: "GET",
      path: "/spaces/cvm/{slug}/{*subpath}",
      responseType: "binary",
      channel: "media"
    },
    {
      method: "spaces.cvm.post",
      http: "POST",
      path: "/spaces/cvm/{slug}/{*subpath}",
      responseType: "binary"
    },
    {
      method: "fs.stats",
      http: "POST",
      path: "/fs/stats"
    },
    {
      method: "fs.list",
      http: "POST",
      path: "/fs/list"
    },
    {
      method: "fs.stat",
      http: "POST",
      path: "/fs/stat"
    },
    {
      method: "fs.read",
      http: "POST",
      path: "/fs/read"
    },
    {
      method: "fs.reads",
      http: "POST",
      path: "/fs/reads"
    },
    {
      method: "fs.write",
      http: "POST",
      path: "/fs/write"
    },
    {
      method: "fs.delete",
      http: "POST",
      path: "/fs/delete"
    },
    {
      method: "fs.rename",
      http: "POST",
      path: "/fs/rename"
    },
    {
      method: "fs.mkdir",
      http: "POST",
      path: "/fs/mkdir"
    },
    {
      method: "fs.library",
      http: "POST",
      path: "/fs/library"
    },
    {
      method: "fs.export",
      http: "POST",
      path: "/fs/export",
      responseType: "binary"
    },
    {
      method: "fs.raw",
      http: "GET",
      path: "/fs/raw/{*path}",
      responseType: "binary",
      channel: "media"
    },
    {
      method: "fs.thumbnail",
      http: "GET",
      path: "/fs/thumbnail/{*path}",
      responseType: "binary",
      maxResponseBytes: 614400,
      channel: "media"
    },
    {
      method: "idea-cards.media",
      http: "GET",
      path: "/api/idea-cards/media/{handle}",
      responseType: "binary",
      channel: "media"
    },
    {
      method: "fs.search",
      http: "POST",
      path: "/fs/search"
    },
    {
      method: "git.log",
      http: "POST",
      path: "/git/log"
    },
    {
      method: "git.show_file",
      http: "POST",
      path: "/git/show_file"
    },
    {
      method: "nodes.invoke_result",
      http: "POST",
      path: "/nodes/invoke-result"
    },
    {
      method: "nodes.invoke_ack",
      http: "POST",
      path: "/nodes/invoke-ack"
    },
    {
      method: "nodes.sync",
      http: "POST",
      path: "/nodes/sync"
    },
    {
      method: "node.list",
      http: "POST",
      path: "/api/nodes/list",
      aliases: [
        "/nodes/list"
      ]
    },
    {
      method: "node.register",
      http: "POST",
      path: "/api/nodes/register",
      aliases: [
        "/nodes/register"
      ]
    },
    {
      method: "node.heartbeat",
      http: "POST",
      path: "/api/nodes/heartbeat",
      aliases: [
        "/nodes/heartbeat"
      ]
    },
    {
      method: "node.unpair",
      http: "POST",
      path: "/api/nodes/unpair",
      aliases: [
        "/nodes/unpair"
      ]
    },
    {
      method: "node.rename",
      http: "POST",
      path: "/api/nodes/rename"
    },
    {
      method: "node.disconnect",
      http: "POST",
      path: "/api/nodes/disconnect",
      aliases: [
        "/nodes/disconnect"
      ]
    },
    {
      method: "pin.update",
      http: "POST",
      path: "/api/pin-reminder/update"
    },
    {
      method: "pin.reminder_confirm",
      http: "POST",
      path: "/api/pin-reminder/confirm"
    },
    {
      method: "wallet.get",
      http: "GET",
      path: "/wallet"
    },
    {
      method: "wallet.set",
      http: "POST",
      path: "/wallet"
    },
    {
      method: "wallet.checkout_info",
      http: "GET",
      path: "/wallet/checkout-info"
    },
    {
      method: "egress.approvals",
      http: "GET",
      path: "/approvals",
      service: "sentinel"
    },
    {
      method: "egress.approval",
      http: "GET",
      path: "/approvals/{approval_id}",
      service: "sentinel"
    },
    {
      method: "egress.approval.editable_message",
      http: "GET",
      path: "/approvals/{approval_id}/editable-message",
      service: "sentinel"
    },
    {
      method: "egress.approval.decide",
      http: "POST",
      path: "/approvals/{approval_id}/decide",
      service: "sentinel"
    },
    {
      method: "egress.approval.edit_message",
      http: "POST",
      path: "/approvals/{approval_id}/edit-message",
      service: "sentinel"
    },
    {
      method: "egress.approval.history",
      http: "GET",
      path: "/approvals/history",
      service: "sentinel"
    },
    {
      method: "egress.permissions",
      http: "GET",
      path: "/permissions",
      service: "sentinel"
    },
    {
      method: "permissions.settings",
      http: "GET",
      path: "/permissions/settings",
      service: "sentinel"
    },
    {
      method: "permissions.inventory",
      http: "GET",
      path: "/permissions/inventory",
      service: "daemon"
    },
    {
      method: "permissions.settings.update",
      http: "PATCH",
      path: "/permissions/settings",
      service: "sentinel"
    },
    {
      method: "egress.permissions.hitl",
      http: "PATCH",
      path: "/permissions/hitl",
      service: "sentinel"
    },
    {
      method: "egress.permissions.hitl.snooze.delete",
      http: "DELETE",
      path: "/permissions/hitl/snooze",
      service: "sentinel"
    },
    {
      method: "egress.permissions.tproxy",
      http: "PATCH",
      path: "/permissions/tproxy",
      service: "sentinel"
    },
    {
      method: "egress.permissions.mitm",
      http: "PATCH",
      path: "/permissions/mitm",
      service: "sentinel"
    },
    {
      method: "egress.permissions.sni_rejection",
      http: "PATCH",
      path: "/permissions/sni-rejection",
      service: "sentinel"
    },
    {
      method: "egress.permissions.active",
      http: "GET",
      path: "/permissions/active",
      service: "sentinel"
    },
    {
      method: "egress.permissions.active.update",
      http: "PATCH",
      path: "/permissions/active",
      service: "sentinel"
    },
    {
      method: "egress.permissions.scoped",
      http: "GET",
      path: "/permissions/scopes/{scope_type}/{scope_id}",
      service: "sentinel"
    },
    {
      method: "egress.permissions.scoped.update",
      http: "PATCH",
      path: "/permissions/scopes/{scope_type}/{scope_id}",
      service: "sentinel"
    },
    {
      method: "egress.permissions.revoke",
      http: "POST",
      path: "/permissions/revoke",
      service: "sentinel"
    },
    {
      method: "egress.permissions.reset",
      http: "POST",
      path: "/permissions/reset",
      service: "sentinel"
    },
    {
      method: "egress.permissions.network_rules",
      http: "PATCH",
      path: "/permissions/network-rules",
      service: "sentinel"
    },
    {
      method: "egress.permissions.connector",
      http: "PATCH",
      path: "/permissions/connectors/{connector}",
      service: "sentinel"
    },
    {
      method: "egress.permissions.connector.reset",
      http: "DELETE",
      path: "/permissions/connectors/{connector}",
      service: "sentinel"
    },
    {
      method: "ssh.operator.enable",
      http: "POST",
      path: "/v1/ssh/operator/enable",
      service: "ssh_access",
      requestBody: "empty",
      noiseOnly: true
    },
    {
      method: "ssh.operator.disable",
      http: "POST",
      path: "/v1/ssh/operator/disable",
      service: "ssh_access",
      requestBody: "empty",
      noiseOnly: true
    },
    {
      method: "credentials.list",
      http: "GET",
      path: "/v1/credentials/list",
      service: "authd"
    },
    {
      method: "credentials.catalog",
      http: "GET",
      path: "/v1/credentials/catalog",
      service: "authd",
      noiseOnly: true
    },
    {
      method: "credentials.catalog.details",
      http: "GET",
      path: "/v1/credentials/catalog/details",
      service: "authd",
      noiseOnly: true
    },
    {
      method: "credentials.catalog.update",
      http: "POST",
      path: "/v1/credentials/catalog/update",
      service: "authd",
      noiseOnly: true
    },
    {
      method: "credentials.catalog.delete",
      http: "POST",
      path: "/v1/credentials/catalog/delete",
      service: "authd",
      noiseOnly: true
    },
    {
      method: "credentials.register",
      http: "POST",
      path: "/v1/credentials/register",
      service: "authd"
    },
    {
      method: "credentials.capture",
      http: "POST",
      path: "/v1/credentials/capture",
      service: "authd",
      noiseOnly: true
    },
    {
      method: "credentials.capture.update",
      http: "PUT",
      path: "/v1/credentials/capture",
      service: "authd",
      noiseOnly: true
    },
    {
      method: "credentials.capture.external_provider.request",
      http: "POST",
      path: "/v1/credentials/capture/external-provider/request",
      service: "authd",
      noiseOnly: true
    },
    {
      method: "credentials.capture.external_provider.fulfill",
      http: "POST",
      path: "/v1/credentials/capture/external-provider/fulfill",
      service: "authd",
      noiseOnly: true
    },
    {
      method: "widgets.credential_capture_completed",
      http: "POST",
      path: "/widgets/credential-capture-completed",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "credentials.delete",
      http: "POST",
      path: "/v1/credentials/delete",
      service: "authd"
    },
    {
      method: "travelers.list",
      http: "GET",
      path: "/api/travelers",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "travelers.form",
      http: "GET",
      path: "/api/travelers/form",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "travelers.save",
      http: "POST",
      path: "/api/travelers/save",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "travelers.delete",
      http: "POST",
      path: "/api/travelers/delete",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "chat.history_window",
      http: "GET",
      path: "/chat/history-window",
      noiseOnly: true
    },
    {
      method: "chat.cancel",
      http: "POST",
      path: "/chat/cancel",
      noiseOnly: true
    },
    {
      method: "chat.delete_turn",
      http: "POST",
      path: "/api/chat/delete-turn",
      noiseOnly: true
    },
    {
      method: "chat.delete_message",
      http: "POST",
      path: "/api/chat/delete-message",
      noiseOnly: true
    },
    {
      method: "chats.warmup",
      http: "POST",
      path: "/api/chats/warmup",
      noiseOnly: true
    },
    {
      method: "phone_call.watch",
      http: "POST",
      path: "/api/phone-call/{phone_call_id}/subscribe",
      noiseOnly: true,
      streamMode: "subscription"
    },
    {
      method: "phone_call.stop",
      http: "POST",
      path: "/api/phone-call/{phone_call_id}/stop"
    },
    {
      method: "chat.message_get",
      http: "GET",
      path: "/chat/message",
      noiseOnly: true
    },
    {
      method: "chat.search",
      http: "GET",
      path: "/chat/search",
      noiseOnly: true
    },
    {
      method: "client.register_capabilities",
      http: "POST",
      path: "/client/register-capabilities",
      noiseOnly: true
    },
    {
      method: "client.invoke.result",
      http: "POST",
      path: "/client/invoke-result",
      noiseOnly: true
    },
    {
      method: "connection.ping",
      http: "POST",
      path: "/api/ping",
      noiseOnly: true
    },
    {
      method: "model.get",
      http: "GET",
      path: "/model",
      noiseOnly: true
    },
    {
      method: "model.set",
      http: "POST",
      path: "/model",
      noiseOnly: true
    },
    {
      method: "widgets.state.set",
      http: "POST",
      path: "/widgets/state",
      noiseOnly: true
    },
    {
      method: "widgets.state.patch",
      http: "POST",
      path: "/widgets/state/patch",
      noiseOnly: true
    },
    {
      method: "navigation.subscribe",
      http: "POST",
      path: "/navigation/subscribe",
      noiseOnly: true,
      streamMode: "subscription"
    },
    {
      method: "navigation.recents.touch",
      http: "POST",
      path: "/navigation/recents/touch",
      noiseOnly: true
    },
    {
      method: "navigation.pinned.set",
      http: "POST",
      path: "/navigation/pinned/set",
      noiseOnly: true
    },
    {
      method: "navigation.tab_order.get",
      http: "GET",
      path: "/api/navigation/tab-order",
      noiseOnly: true
    },
    {
      method: "navigation.tab_order.set",
      http: "PUT",
      path: "/api/navigation/tab-order",
      noiseOnly: true
    },
    {
      method: "artifacts.placement.set",
      http: "POST",
      path: "/api/artifacts/placement",
      noiseOnly: true
    },
    {
      method: "spaces.glyph",
      http: "GET",
      path: "/api/spaces/icons/{asset}",
      responseType: "binary",
      channel: "media"
    },
    {
      method: "chat.stream",
      http: "POST",
      path: "/chat/stream",
      noiseOnly: true,
      streamMode: "subscription"
    },
    {
      method: "chat.stream_events",
      http: "POST",
      path: "/chat/stream-events",
      noiseOnly: true,
      streamMode: "subscription"
    },
    {
      method: "chat.subscribe",
      http: "POST",
      path: "/chat/subscribe",
      noiseOnly: true,
      streamMode: "subscription",
      requestTimeoutMs: 3e4
    },
    {
      method: "fs.subscribe",
      http: "POST",
      path: "/api/fs/subscribe",
      noiseOnly: true,
      streamMode: "subscription"
    },
    {
      method: "identity.subscribe",
      http: "POST",
      path: "/identity/subscribe",
      noiseOnly: true,
      streamMode: "subscription"
    },
    {
      method: "spaces.subscribe",
      http: "POST",
      path: "/spaces/subscribe",
      noiseOnly: true,
      streamMode: "subscription"
    },
    {
      method: "artifacts.subscribe",
      http: "POST",
      path: "/api/artifacts/subscribe",
      noiseOnly: true,
      streamMode: "subscription"
    },
    {
      method: "tasks.subscribe",
      http: "POST",
      path: "/tasks/subscribe",
      noiseOnly: true,
      streamMode: "subscription"
    },
    {
      method: "theme.subscribe",
      http: "POST",
      path: "/themes/subscribe",
      noiseOnly: true,
      streamMode: "subscription"
    },
    {
      method: "computer.subscribe",
      http: "POST",
      path: "/api/computer/subscribe",
      noiseOnly: true,
      streamMode: "subscription"
    },
    {
      method: "peers.status",
      http: "GET",
      path: "/peers/status",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.list",
      http: "GET",
      path: "/peers",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.invites.list",
      http: "GET",
      path: "/peers/invites",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.disconnect",
      http: "DELETE",
      path: "/peers/{muse_id}?relationship_generation_id={relationship_generation_id}&relationship_revision={relationship_revision}&relationship_started_at_ms={relationship_started_at_ms}&request_expires_at_ms={request_expires_at_ms}",
      requestBody: "empty",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.update",
      http: "PATCH",
      path: "/peers/{muse_id}",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.reset_conversation",
      http: "POST",
      path: "/peers/{muse_id}/reset_conversation",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.requests.list",
      http: "GET",
      path: "/peers/requests",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.invites.create",
      http: "POST",
      path: "/peers/invites",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.suggestions",
      http: "GET",
      path: "/peers/suggestions",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.suggestions.search",
      http: "POST",
      path: "/peers/suggestions/search",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.invites.link",
      http: "GET",
      path: "/peers/invites/{invite_id}/link",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.invites.accept",
      http: "POST",
      path: "/peers/invites/accept",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.invites.open",
      http: "POST",
      path: "/peers/invites/open",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.invites.decline",
      http: "POST",
      path: "/peers/invites/decline",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.invites.opened",
      http: "GET",
      path: "/peers/invites/opened",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.inbox.deliver",
      http: "POST",
      path: "/peers/inbox/deliver",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.inbox.list",
      http: "GET",
      path: "/peers/inbox",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.inbox.decline",
      http: "POST",
      path: "/peers/inbox/decline",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.inbox.acceptById",
      http: "POST",
      path: "/peers/inbox/{delivery_id}/accept",
      requestBody: "empty",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.invites.delivery",
      http: "POST",
      path: "/peers/invites/{invite_id}/delivery",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.activity.list",
      http: "GET",
      path: "/peers/activity",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.activity.dismiss",
      http: "POST",
      path: "/peers/activity/{activity_id}/dismiss",
      requestBody: "empty",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.rules.list",
      http: "GET",
      path: "/peers/{muse_id}/rules",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.connections.get",
      http: "GET",
      path: "/peers/connections/{connection_id}",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.connections.list",
      http: "GET",
      path: "/peers/connections",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.connections.related",
      http: "GET",
      path: "/peers/connections/{connection_id}/related",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.connections.resources",
      http: "GET",
      path: "/peers/connections/{connection_id}/resources",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.connections.disconnect",
      http: "POST",
      path: "/peers/connections/{connection_id}/disconnect",
      requestBody: "empty",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.shared.target",
      http: "GET",
      path: "/peers/shared/{share_id}/target",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.connections.connect",
      http: "POST",
      path: "/peers/connections/{connection_id}/connect",
      requestBody: "empty",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.rules.delete",
      http: "DELETE",
      path: "/peers/{muse_id}/rules/{rule_id}",
      requestBody: "empty",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.invites.revoke",
      http: "DELETE",
      path: "/peers/invites/{invite_id}",
      requestBody: "empty",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.requests.sas",
      http: "GET",
      path: "/peers/requests/{relationship_generation_id}/sas",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.requests.sas.confirm",
      http: "POST",
      path: "/peers/requests/{relationship_generation_id}/sas/confirm",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.requests.confirm",
      http: "POST",
      path: "/peers/requests/{relationship_generation_id}/confirm",
      requestBody: "empty",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peers.discretion.write",
      http: "POST",
      path: "/fs/write",
      noiseOnly: true,
      requestTimeoutMs: 36e4
    },
    {
      method: "peers.photo",
      http: "GET",
      path: "/peers/{muse_id}/photo/{sha256}",
      service: "daemon",
      noiseOnly: true,
      responseType: "binary",
      maxResponseBytes: 32768,
      channel: "media"
    },
    {
      method: "peers.groupPicture",
      http: "GET",
      path: "/peers/{connection_id}/photo/{sha256}",
      service: "daemon",
      noiseOnly: true,
      responseType: "binary",
      maxResponseBytes: 2097152,
      channel: "media"
    },
    {
      method: "peers.avatar",
      http: "GET",
      path: "/peers/{muse_id}/avatar/{sha256}",
      service: "daemon",
      noiseOnly: true,
      responseType: "binary",
      maxResponseBytes: 131072,
      channel: "media"
    },
    {
      method: "peerSpaces.share",
      http: "POST",
      path: "/peer-spaces/share",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peerSpaces.unshare",
      http: "POST",
      path: "/peer-spaces/unshare",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peerGoals.unshare",
      http: "POST",
      path: "/peer-goals/unshare",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peerSpaces.shares.list",
      http: "GET",
      path: "/peer-spaces/shares/{slug}",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peerSpaces.sharedWithMe.list",
      http: "GET",
      path: "/peer-spaces/shared-with-me",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peerSpaces.invited.get",
      http: "GET",
      path: "/peer-spaces/invited/{host_muse}/{space_id}",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peerSpaces.accessRequest",
      http: "POST",
      path: "/peer-spaces/by-id/{host_muse}/{space_id}/_access_request",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peerSpaces.collaborators.get",
      http: "GET",
      path: "/peer-spaces/collaborators/{slug}",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peerSpaces.collaborators.set",
      http: "PUT",
      path: "/peer-spaces/collaborators/{slug}",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peerSpaces.members",
      http: "GET",
      path: "/peer-spaces/by-id/{host_muse}/{space_id}/_members",
      service: "daemon",
      noiseOnly: true
    },
    {
      method: "peerSpaces.document",
      http: "GET",
      path: "/peer-spaces/{host_muse}/{slug}/",
      service: "daemon",
      noiseOnly: true,
      responseType: "binary",
      maxResponseBytes: 8388608,
      channel: "media"
    },
    {
      method: "peerSpaces.asset",
      http: "GET",
      path: "/peer-spaces/{host_muse}/{slug}/{*subpath}",
      service: "daemon",
      noiseOnly: true,
      responseType: "binary",
      maxResponseBytes: 8388608,
      channel: "media"
    },
    {
      method: "peerSpaces.get",
      http: "GET",
      path: "/peer-spaces/by-id/{host_muse}/{space_id}/{*subpath}",
      service: "daemon",
      noiseOnly: true,
      responseType: "binary",
      maxResponseBytes: 8388608,
      channel: "media"
    },
    {
      method: "peerSpaces.export_html",
      http: "GET",
      path: "/peer-spaces/by-id/{host_muse}/{space_id}/export.html",
      service: "daemon",
      noiseOnly: true,
      responseType: "binary",
      channel: "media"
    },
    {
      method: "peerSpaces.post",
      http: "POST",
      path: "/peer-spaces/by-id/{host_muse}/{space_id}/{*subpath}",
      service: "daemon",
      noiseOnly: true,
      responseType: "binary",
      maxResponseBytes: 8388608
    }
  ];

  // src/gateway.js
  var ROUTES = Object.fromEntries(routes_default.map((r) => [r.method, r]));
  var SERVICE_IDS = { daemon: 0, sentinel: 1, vault: 2, authd: 3, ssh_access: 4, yolk: 5 };
  var MUSE = "https://muse.ai";
  var GATEWAY = "wss://hatch.metaaivm.com";
  var APP_ID = "hatch-web";
  var UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36";
  var RETRYABLE = /* @__PURE__ */ new Set([502, 503, 504]);
  var TOKEN_TTL_MS = 14 * 60 * 1e3;
  var DEFAULT_TIMEOUT_MS = 3e4;
  var MAX_TIMEOUT_MS = 5e4;
  var LONG_TIMEOUT_MS = 24e4;
  var AuthError = class extends Error {
  };
  var GatewayError = class extends Error {
    constructor(status, message) {
      super(message);
      this.status = status;
    }
  };
  var enc2 = new TextEncoder();
  var dec2 = new TextDecoder();
  var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  var uuid4 = () => {
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = b[6] & 15 | 64;
    b[8] = b[8] & 63 | 128;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  };
  var randomInt64 = () => new DataView(crypto.getRandomValues(new Uint8Array(8)).buffer).getBigInt64(0, true);
  function parseCookieSetting(raw) {
    const text = String(raw ?? "").trim();
    if (!text) throw new AuthError("Add your muse.ai session cookie in this plugin's settings first.");
    if (text.startsWith("{")) {
      try {
        let d = JSON.parse(text);
        if (d && typeof d.cookies === "object") d = d.cookies;
        if (d && typeof d === "object") return Object.entries(d).map(([k, v]) => `${k}=${v}`).join("; ");
      } catch {
      }
    }
    const jar = [];
    for (let line2 of text.split(/\r?\n/)) {
      line2 = line2.replace(/^#HttpOnly_/, "");
      if (!line2.trim() || line2.trimStart().startsWith("#")) continue;
      const cols = line2.split("	");
      if (cols.length >= 7 && ["muse.ai", ".muse.ai"].includes(cols[0].toLowerCase())) jar.push(`${cols[5]}=${cols[6]}`);
    }
    if (jar.length) return jar.join("; ");
    const line = text.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith("#")) ?? "";
    const cleaned = line.replace(/^cookie:\s*/i, "");
    if (cleaned.includes("=")) return cleaned;
    return `hatch_sess=${cleaned}`;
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
      const form = (t) => encodeURIComponent(t).replace(/%20/g, "+");
      const pairs = [];
      for (const [k, v] of Object.entries(query)) {
        if (v === void 0 || v === null) continue;
        for (const item of Array.isArray(v) ? v : [v]) pairs.push(`${form(k)}=${form(String(item))}`);
      }
      const s = pairs.join("&");
      if (s) path += (path.includes("?") ? "&" : "?") + s;
    }
    return path;
  }
  var Gateway = class {
    constructor({ cookie, fetch: fetchFn = globalThis.fetch, WebSocket: WS = globalThis.WebSocket, log: log2 = () => {
    }, saved = null }) {
      this.pasted = parseCookieSetting(cookie);
      this.cookie = this.pasted;
      this.saved = saved;
      this.restored = false;
      this.fetch = fetchFn;
      this.WS = WS;
      this.log = log2;
      this.tokens = null;
      this.conn = null;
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
        Cookie: this.cookie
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
        if (pair.slice(name.length + 1) === "" || /max-age=0/i.test(c)) continue;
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
          body: method === "GET" ? void 0 : body === void 0 ? "" : JSON.stringify(body)
        });
      } catch {
        throw new GatewayError(-1, "Couldn't reach muse.ai. Check the connection and try again.");
      }
      await this.rememberCookies(res);
      const text = await res.text();
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
      }
      return { status: res.status, json, text };
    }
    async signIn() {
      if (!this.restored) {
        this.restored = true;
        this.cookie = await this.saved?.load() || this.pasted;
      }
      let session = await this.muse("/api/session", { method: "GET" });
      if ((session.status === 401 || session.status === 403) && this.cookie !== this.pasted) {
        this.cookie = this.pasted;
        await this.saved?.clear();
        session = await this.muse("/api/session", { method: "GET" });
      }
      if (session.status === 401 || session.status === 403) throw new AuthError(
        "muse.ai didn't accept your session cookie. Sign in at muse.ai, copy a fresh hatch_sess cookie, and paste it into this plugin's settings."
      );
      if (session.status !== 200 || !session.json) throw new GatewayError(session.status, `muse.ai answered ${session.status} when looking up your agent. Try again in a moment.`);
      const vmId = session.json.vm_id;
      if (!vmId) throw new GatewayError(-1, "Your Muse agent is restarting. Try again in a minute.");
      const check = await this.muse("/api/auth/check");
      const accessToken = check.json?.access_token;
      if (check.status !== 200 || typeof accessToken !== "string") throw new AuthError(
        "muse.ai refused the sign-in. Copy a fresh hatch_sess cookie from muse.ai into this plugin's settings."
      );
      const hatch = await this.muse("/api/hatch/token", {
        accessToken,
        body: { vmAddress: `wss://${vmId}.metaaivm.com/`, vmName: vmId }
      });
      const hatchToken = hatch.json?.token;
      if (hatch.status !== 200 || typeof hatchToken !== "string") throw new AuthError(
        `muse.ai wouldn't open a connection to your agent (${hatch.status}). Sign in at muse.ai again and update the cookie.`
      );
      this.tokens = { vmId, accessToken, hatchToken, at: Date.now() };
      return this.tokens;
    }
    async wake() {
      if (!this.tokens) return;
      try {
        await this.muse("/api/hatch/vm/wake", { accessToken: this.tokens.accessToken, body: { vm_id: this.tokens.vmId, retry_count: 0 } });
      } catch {
      }
    }
    // -- the tunnel ----------------------------------------------------------
    async connection() {
      if (this.conn) {
        try {
          const c = await this.conn;
          if (c.open) return c;
        } catch {
        }
      }
      this.conn = this.openTunnel();
      return this.conn;
    }
    async openTunnel() {
      let fresh = false;
      if (!this.tokens || Date.now() - this.tokens.at > TOKEN_TTL_MS) {
        await this.signIn();
        fresh = true;
      }
      try {
        return await this.openWithRetry();
      } catch (e) {
        if (fresh || !(e instanceof GatewayError) || RETRYABLE.has(e.status)) throw e;
        await this.signIn();
        return await this.openWithRetry();
      }
    }
    async openWithRetry() {
      const deadline = Date.now() + 2e4;
      let woke = false;
      for (const delay of [2e3, 3e3, null]) {
        try {
          return await this.openOnce(deadline);
        } catch (e) {
          if (!(e instanceof GatewayError) || !RETRYABLE.has(e.status) || delay === null || Date.now() + delay >= deadline) throw e;
          if (!woke) {
            woke = true;
            await this.wake();
          }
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
        try {
          ws = new this.WS(url);
        } catch (e) {
          reject(new GatewayError(-1, `Couldn't open a connection to your Muse agent: ${e.message}`));
          return;
        }
        ws.binaryType = "arraybuffer";
        const conn = new Tunnel(ws, this.log);
        const timer = setTimeout(() => {
          ws.close();
          reject(new TimeoutError("Your Muse agent didn't answer in 20 seconds."));
        }, Math.max(1e3, deadline - Date.now()));
        conn.onHandshake = (err) => {
          clearTimeout(timer);
          if (err) reject(err);
          else resolve(conn);
        };
        ws.onopen = () => conn.startHandshake();
        ws.onmessage = (ev) => conn.receive(new Uint8Array(ev.data));
        ws.onerror = () => {
        };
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
      if (route.http === "GET" && body && typeof body === "object") {
        query = { ...body, ...query ?? {} };
        body = void 0;
      }
      if (route.requestBody === "empty") body = void 0;
      const raw = body === void 0 || body === null ? new Uint8Array(0) : body instanceof Uint8Array ? body : enc2.encode(JSON.stringify(body));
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
      try {
        d = raw.length ? JSON.parse(dec2.decode(raw)) : {};
      } catch {
        throw new GatewayError(-1, `Muse sent an answer that isn't JSON for ${method}.`);
      }
      if (d && typeof d === "object" && d.ok === false) throw new GatewayError(-1, `Muse said: ${JSON.stringify(d.error)}`);
      return d && typeof d === "object" && "result" in d ? d.result : d;
    }
    // A file in the agent's sandbox: sandbox://workspace/..., a /media/raw/ path or a media URL.
    async downloadFile(ref, timeoutMs = 5e4, { sink, longCall } = {}) {
      return this.request({ method: "media.raw", http: "GET", path: mediaPath(ref) }, { timeoutMs, sink, longCall });
    }
    close() {
      this.conn?.then((c) => c.ws.close(), () => {
      });
      this.conn = null;
    }
  };
  var TimeoutError = class extends Error {
  };
  function mediaPath(ref) {
    let rel = String(ref ?? "");
    if (rel.startsWith("sandbox://")) rel = rel.slice("sandbox://".length);
    else if (/^https?:\/\//.test(rel)) rel = new URL(rel).pathname;
    rel = rel.replace(/^\/+/, "");
    if (rel.startsWith("media/raw/")) rel = rel.slice("media/raw/".length);
    try {
      rel = decodeURIComponent(rel);
    } catch {
    }
    if (!rel || rel.split("/").includes("..")) throw new Error(`That isn't a file path from Muse: ${ref}`);
    return "/media/raw/" + rel.split("/").map(encodeURIComponent).join("/");
  }
  var Tunnel = class {
    constructor(ws, log2) {
      this.ws = ws;
      this.log = log2;
      this.noise = new NoiseXXInitiator();
      this.step = 0;
      this.open = false;
      this.nextStream = 1;
      this.streams = /* @__PURE__ */ new Map();
      this.chunks = /* @__PURE__ */ new Map();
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
        const t = decodeTransportFrame(this.noise.decrypt(data));
        let payload = t.payload;
        if (t.totalChunks > 1) {
          const key = t.chunkId.toString();
          const parts = this.chunks.get(key) ?? new Array(t.totalChunks);
          parts[t.chunkIndex] = payload;
          this.chunks.set(key, parts);
          for (let i = 0; i < t.totalChunks; i++) if (!parts[i]) return;
          this.chunks.delete(key);
          payload = concatBytes4(parts);
        }
        const frame = decodeServiceFrame(decodeServiceResponse(payload));
        this.streams.get(frame.streamId)?.(frame);
      } catch (e) {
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
        if (!this.open) {
          reject(new GatewayError(-1, "The connection to your Muse agent closed. Try again."));
          return;
        }
        const sid = this.nextStream++;
        let status = null;
        let settled = false;
        const body = [];
        let sinkError = null;
        const take = (chunk) => {
          if (!chunk.length) return;
          if (sink && status >= 200 && status < 300) {
            if (sinkError) return;
            try {
              sink(chunk);
            } catch (e) {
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
          if (err) {
            reject(err);
            return;
          }
          const data = concatBytes4(body);
          if (sinkError) reject(sinkError);
          else if (status < 200 || status >= 300) reject(new GatewayError(status, describeError(status, data, name)));
          else resolve(data);
        };
        let timer = setTimeout(() => finish(new TimeoutError(`Muse didn't finish answering ${name} in ${Math.round(timeoutMs / 1e3)} seconds.`)), timeoutMs);
        this.streams.set(sid, (f) => {
          if (f.kind === "response") {
            status = f.status;
            take(f.body);
            if (f.endBody) finish();
            else if (untilHeaders && status >= 200 && status < 300 && !settled) {
              settled = true;
              clearTimeout(timer);
              resolve(concatBytes4(body));
              timer = setTimeout(() => this.streams.delete(sid), 6e5);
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
        const frame = encodeRequestFrame(sid, req);
        const envelope = encodeServiceRequest(service, frame);
        for (const frame2 of transportFrames(envelope)) this.ws.send(this.noise.encrypt(frame2));
      });
    }
  };
  var FRAME_PAYLOAD_MAX = 65489;
  var MAX_FRAMES = 256;
  function transportFrames(payload) {
    const total = Math.max(1, Math.ceil(payload.length / FRAME_PAYLOAD_MAX));
    if (total > MAX_FRAMES) throw new GatewayError(-1, `That request is too big for Muse (${Math.round(payload.length / 1048576)} MB).`);
    const chunkId = randomInt64();
    return Array.from({ length: total }, (_, i) => encodeTransportFrame({
      chunkId,
      chunkIndex: i,
      totalChunks: total,
      payload: payload.subarray(i * FRAME_PAYLOAD_MAX, Math.min((i + 1) * FRAME_PAYLOAD_MAX, payload.length))
    }));
  }
  function concatBytes4(parts) {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  }
  function describeError(status, data, name) {
    const text = dec2.decode(data.subarray(0, 500));
    let detail = text;
    try {
      const j = JSON.parse(text);
      detail = j.detail ?? j.message ?? (typeof j.error === "string" ? j.error : j.error?.message) ?? text;
    } catch {
    }
    if (status === 401 || status === 403) {
      if (/not_enabled|disabled/.test(text)) return `This Muse feature isn't turned on for your account (${detail}).`;
    }
    if (status === 404) return `Muse found nothing there (${detail || "not found"}).`;
    return `Muse answered ${status} for ${name}${detail ? `: ${detail}` : ""}.`;
  }

  // src/tool-defs.js
  var READ = { readOnlyHint: true, destructiveHint: false };
  var limit = (max, dflt) => ({ type: "integer", minimum: 1, maximum: max, description: `How many to return, 1 to ${max} (default ${dflt})` });
  var chatId = { type: "string", description: "A side chat's session_id, from list_chats. Leave out for the main chat." };
  var addr = (what) => ({ type: "string", description: `${what}: a sandbox://workspace/... address, to pass on as-is` });
  var resultSchema = (made) => ({
    type: "object",
    properties: {
      status: { type: "string", enum: ["done", "working"], description: "done = Muse finished. working = not yet: call get_reply with job_id" },
      ...made.includes("image") ? { image_id: addr("The picture Muse made") } : {},
      ...made.includes("video") ? { video_id: addr("The video Muse made") } : {},
      job_id: { type: "string", description: "This request, for get_reply" },
      reply: { type: "string", description: "Muse's answer" },
      message_id: { type: "string", description: "The answer's message_id" },
      session_id: { type: "string", description: "The side chat it went to, if not the main chat" },
      after_seq: { type: "integer", description: "Same as job_id, as a number" },
      files: { type: "array", description: "Everything Muse made, each with its path, kind and image_id or video_id", items: { type: "object" } },
      note: { type: "string", description: "What to tell the person, e.g. why a file isn't shown" },
      not_attached: { type: "array", description: "Files Muse made that aren't shown here (path, kind, reason too_big or unavailable, bytes)", items: { type: "object" } }
    },
    required: ["status", "job_id"]
  });
  var READ_DEFS = [
    {
      name: "muse_status",
      description: "Check that your Muse agent is reachable: its id, how many chats it has, unread messages and who it is. Changes nothing.",
      inputSchema: { type: "object", properties: {} }
    },
    {
      name: "list_chats",
      description: "List your Muse chats: the main chat and side chats, with each one's session_id and title. Changes nothing.",
      inputSchema: {
        type: "object",
        properties: { include_archived: { type: "boolean", description: "Only if they asked for archived chats too" } }
      }
    },
    {
      name: "read_chat_history",
      description: "Read the latest messages in a Muse chat, oldest first, with any files Muse made. Changes nothing; doesn't mark them read.",
      inputSchema: { type: "object", properties: { session_id: chatId, limit: limit(100, 20) } }
    },
    {
      name: "search_messages",
      description: "Search your Muse messages for some words, across all chats or in one. Changes nothing.",
      inputSchema: {
        type: "object",
        properties: { query: { type: "string", description: "The words to look for" }, session_id: chatId, limit: limit(50, 10) },
        required: ["query"]
      }
    },
    {
      name: "list_feed",
      description: "List the stories in your Muse feed, newest first, each with its unit_id. Changes nothing.",
      inputSchema: { type: "object", properties: { limit: limit(50, 10) } }
    },
    {
      name: "list_goals",
      description: "List the goals your Muse agent is working on, each with its goal_id and status. Changes nothing.",
      inputSchema: { type: "object", properties: {} }
    },
    {
      name: "get_goal",
      description: "Show one Muse goal in full, with its recent actions. Changes nothing.",
      inputSchema: {
        type: "object",
        properties: { goal_id: { type: "string", description: "The goal's goal_id, from list_goals" } },
        required: ["goal_id"]
      }
    },
    {
      name: "list_ideas",
      description: "List the idea cards your Muse agent suggested, each with its idea_id. Changes nothing.",
      inputSchema: { type: "object", properties: {} }
    },
    {
      name: "get_idea",
      description: "Show one Muse idea card in full. Changes nothing; doesn't act on it.",
      inputSchema: {
        type: "object",
        properties: { idea_id: { type: "string", description: "The idea's idea_id, from list_ideas" } },
        required: ["idea_id"]
      }
    },
    {
      name: "list_tasks",
      description: "List your Muse scheduled tasks (reminders, recurring jobs), each with its task_id and next run. Changes nothing.",
      inputSchema: { type: "object", properties: {} }
    },
    {
      name: "list_task_runs",
      description: "List recent runs of your Muse scheduled tasks, with how each went. Changes nothing.",
      inputSchema: {
        type: "object",
        properties: { task_id: { type: "string", description: "One task's task_id, from list_tasks. Leave out for all tasks." }, limit: limit(50, 10) }
      }
    },
    {
      name: "list_mail",
      description: "List the threads in your Muse Mail inbox, newest first, each with its thread_id. Changes nothing.",
      inputSchema: {
        type: "object",
        properties: { cursor: { type: "string", description: "The next_cursor from an earlier list_mail, only for the next page" } }
      }
    },
    {
      name: "read_mail_thread",
      description: "Read the messages in one Muse Mail thread. Changes nothing.",
      inputSchema: {
        type: "object",
        properties: { thread_id: { type: "string", description: "The thread's thread_id, from list_mail" } },
        required: ["thread_id"]
      }
    },
    {
      name: "list_activity",
      description: "List what your Muse agent did recently, day by day. Changes nothing.",
      inputSchema: { type: "object", properties: { limit: limit(100, 20) } }
    },
    {
      name: "list_connectors",
      description: "List the services your Muse agent can connect to (calendar, mail and others) and which are connected. Changes nothing.",
      inputSchema: {
        type: "object",
        properties: {
          connected_only: { type: "boolean", description: "Only if they asked for the connected ones" },
          search: { type: "string", description: "A word to filter by name, only if they named a service" }
        }
      }
    },
    {
      name: "list_spaces",
      description: "List your Muse Spaces (the apps and pages your agent built), each with its slug. Changes nothing.",
      inputSchema: { type: "object", properties: {} }
    },
    {
      name: "get_file",
      description: "Get a picture, video, sound or other file Muse made, by its path from read_chat_history. Changes nothing.",
      inputSchema: {
        type: "object",
        properties: { path: { type: "string", description: "The file's path, a sandbox://workspace/... address from read_chat_history" } },
        required: ["path"]
      }
    },
    {
      name: "get_reply",
      description: "Get what Muse sent after a message you sent, with the files it made, for a reply that wasn't ready yet. Changes nothing.",
      inputSchema: {
        type: "object",
        properties: {
          job_id: { type: "string", description: "The job_id from send_message or a make_ tool" },
          after_seq: { type: "integer", description: "Or the after_seq it returned (older answers)" },
          session_id: chatId,
          include_files: { type: "boolean", description: "Only if they want to see the pictures or videos themselves (default true)" }
        }
      },
      outputSchema: resultSchema(["image", "video"])
    }
  ].map((t) => ({ ...t, annotations: READ }));
  var WRITE = { readOnlyHint: false, destructiveHint: false };
  var DELETE = { readOnlyHint: false, destructiveHint: true };
  var prompt = (what) => ({ type: "string", description: what });
  var source = (kind, idName) => ({ type: "string", description: `A ${kind} already in Muse: the ${idName} a make_ tool, get_reply or read_chat_history returned (a sandbox://workspace/... address). Leave out when the person attached one.` });
  var upload = (what) => ({ type: "string", contentEncoding: "base64", description: `${what} from the phone, as base64 (a data: URL works too), at most 8 MB. Its contents decide the kind, not its name.` });
  var fileName = { type: "string", description: `The file's name, e.g. "beach.jpg" (optional)` };
  var waitSec = { type: "integer", minimum: 5, maximum: 220, description: "How long to wait for Muse, in seconds (default 120 for text, 220 for pictures and video)" };
  var mark = (kind) => ({ "batiyao/kind": kind, "batiyao/model": "muse.ai/muse-agent", "batiyao/host": "external:muse.ai" });
  var shape = (list) => ({ type: "string", enum: list, description: "The shape, only if they ask for one: 1:1 = square, 4:5 = slightly tall, 9:16 = tall, 16:9 = wide".replace(list.includes("4:5") ? "" : "1:1 = square, 4:5 = slightly tall, ", "") });
  var seconds = { type: "integer", enum: [5], description: "5 = about 5 seconds long. Only if they ask for 5 seconds; put any other length in the prompt" };
  var WRITE_DEFS = [
    {
      name: "send_message",
      description: "Send a message to your Muse agent, optionally with ONE picture, video clip, audio clip or document, and wait for its reply. Muse may act on it, as when you chat in the app.",
      inputSchema: {
        type: "object",
        properties: {
          text: prompt("What to say to Muse"),
          file: upload("A picture, video clip, audio clip or document to send with it"),
          file_id: source("file", "file_id or image_id"),
          filename: fileName,
          session_id: chatId,
          reply_to_message_id: { type: "string", description: "A message_id to quote, only if they reply to a particular message" },
          wait_seconds: waitSec
        },
        required: ["text"]
      },
      outputSchema: resultSchema([]),
      annotations: WRITE
    },
    {
      name: "write_text",
      description: "Have Muse write text (a note, post, email, story or summary) from what you describe, and get the text back.",
      inputSchema: { type: "object", properties: { prompt: prompt('What to write, e.g. "a short birthday note for my sister"'), session_id: chatId, wait_seconds: waitSec }, required: ["prompt"] },
      outputSchema: resultSchema([]),
      annotations: WRITE
    },
    {
      name: "make_image",
      description: "Have Muse make a picture from a description, and get the picture back.",
      inputSchema: { type: "object", properties: { prompt: prompt("What the picture shows"), aspect_ratio: shape(["1:1", "4:5", "9:16", "16:9"]), session_id: chatId, wait_seconds: waitSec }, required: ["prompt"] },
      outputSchema: resultSchema(["image"]),
      annotations: WRITE,
      _meta: mark("image.generate")
    },
    {
      name: "make_video",
      description: "Have Muse make a short video from a description, and get the video back (or a job_id to fetch it later).",
      inputSchema: { type: "object", properties: { prompt: prompt("What happens in the video"), duration_s: seconds, aspect_ratio: shape(["9:16", "16:9"]), session_id: chatId, wait_seconds: waitSec }, required: ["prompt"] },
      outputSchema: resultSchema(["video"]),
      annotations: WRITE,
      _meta: mark("video.generate")
    },
    {
      name: "edit_image",
      description: "Send ONE picture (PNG, JPEG, WebP, GIF or HEIC, from the phone or already in Muse) and have Muse make a new picture from it, changed as you describe. The original stays. Give image or image_id.",
      inputSchema: { type: "object", properties: { image: upload("The picture"), image_id: source("picture", "image_id"), filename: fileName, prompt: prompt("How to change it"), session_id: chatId, wait_seconds: waitSec }, required: ["prompt"] },
      outputSchema: resultSchema(["image"]),
      annotations: WRITE,
      _meta: mark("image.edit")
    },
    {
      name: "animate_image",
      description: "Send ONE picture (from the phone or already in Muse) and have Muse make a short video from it, moving as you describe. Give image or image_id.",
      inputSchema: { type: "object", properties: { image: upload("The picture"), image_id: source("picture", "image_id"), filename: fileName, prompt: prompt("What should move or happen"), duration_s: seconds, session_id: chatId, wait_seconds: waitSec } },
      outputSchema: resultSchema(["video"]),
      annotations: WRITE,
      _meta: mark("video.animate")
    },
    {
      name: "image_from_video",
      description: "Send ONE video clip (MP4, MOV or WebM, from the phone or already in Muse) and have Muse make a picture from it: a still, a thumbnail or a poster, as you describe. Give video or video_id.",
      inputSchema: { type: "object", properties: { video: upload("The video clip"), video_id: source("video clip", "video_id"), filename: fileName, prompt: prompt('What picture to make from it, e.g. "a poster from the best moment"'), session_id: chatId, wait_seconds: waitSec } },
      outputSchema: resultSchema(["image"]),
      annotations: WRITE
    },
    {
      name: "start_chat",
      description: "Start a new Muse side chat, optionally with a title, and get its session_id.",
      inputSchema: { type: "object", properties: { title: { type: "string", description: "A title for the chat, only if they gave one" } } },
      annotations: WRITE
    },
    {
      name: "rename_chat",
      description: "Rename a Muse side chat.",
      inputSchema: { type: "object", properties: { session_id: { type: "string", description: "The chat's session_id, from list_chats" }, title: { type: "string", description: "The new title" } }, required: ["session_id", "title"] },
      annotations: WRITE
    },
    {
      name: "organize_chat",
      description: "Pin, unpin, archive or unarchive a Muse side chat. Deletes nothing.",
      inputSchema: {
        type: "object",
        properties: { session_id: { type: "string", description: "The chat's session_id, from list_chats" }, action: { type: "string", enum: ["pin", "unpin", "archive", "unarchive"], description: "What to do" } },
        required: ["session_id", "action"]
      },
      annotations: WRITE
    },
    {
      name: "mark_chat_read",
      description: "Mark a Muse chat as read.",
      inputSchema: { type: "object", properties: { session_id: { type: "string", description: "The chat's session_id, from list_chats" } }, required: ["session_id"] },
      annotations: WRITE
    },
    {
      name: "react_to_story",
      description: "Like, love or dislike a story in your Muse feed, which shapes what Muse shows you next.",
      inputSchema: {
        type: "object",
        properties: { unit_id: { type: "string", description: "The story's unit_id, from list_feed" }, reaction: { type: "string", enum: ["like", "love", "dislike"], description: "The reaction" } },
        required: ["unit_id", "reaction"]
      },
      annotations: WRITE
    },
    {
      name: "act_on_idea",
      description: "Have your Muse agent act on one of its idea cards now. Muse starts work in your main chat.",
      inputSchema: { type: "object", properties: { idea_id: { type: "string", description: "The idea's idea_id, from list_ideas" } }, required: ["idea_id"] },
      annotations: WRITE
    },
    {
      name: "run_task",
      description: "Run one of your Muse scheduled tasks now, outside its schedule.",
      inputSchema: { type: "object", properties: { task_id: { type: "string", description: "The task's task_id, from list_tasks" } }, required: ["task_id"] },
      annotations: WRITE
    },
    {
      name: "pause_task",
      description: "Pause a recurring Muse scheduled task, so it stops running until resumed.",
      inputSchema: { type: "object", properties: { task_id: { type: "string", description: "The task's task_id, from list_tasks" } }, required: ["task_id"] },
      annotations: WRITE
    },
    {
      name: "resume_task",
      description: "Resume a paused Muse scheduled task.",
      inputSchema: { type: "object", properties: { task_id: { type: "string", description: "The task's task_id, from list_tasks" } }, required: ["task_id"] },
      annotations: WRITE
    },
    {
      name: "delete_task",
      description: "Delete a Muse scheduled task for good.",
      inputSchema: { type: "object", properties: { task_id: { type: "string", description: "The task's task_id, from list_tasks" } }, required: ["task_id"] },
      annotations: DELETE
    },
    {
      name: "delete_chat",
      description: "Delete a Muse side chat and its messages for good.",
      inputSchema: { type: "object", properties: { session_id: { type: "string", description: "The chat's session_id, from list_chats" } }, required: ["session_id"] },
      annotations: DELETE
    },
    {
      name: "delete_message",
      description: "Delete one of your messages to Muse and Muse's reply to it, for good.",
      inputSchema: {
        type: "object",
        properties: { message_id: { type: "string", description: "The message's message_id, from read_chat_history" }, session_id: chatId },
        required: ["message_id"]
      },
      annotations: DELETE
    }
  ];
  var TOOL_DEFS = [...READ_DEFS, ...WRITE_DEFS];

  // src/format.js
  var UserError = class extends Error {
  };
  var obj = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
  var plain = (s) => typeof s === "string" ? s.replace(/[\u2068\u2069]/g, "").trim() : s;
  var clamp = (v, max, dflt) => Math.max(1, Math.min(max, Number.isInteger(v) ? v : dflt));
  var drop = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== void 0 && v !== null && v !== ""));
  var when = (ts) => {
    if (typeof ts !== "number" || ts <= 0) return null;
    return new Date(ts > 1e11 ? ts : ts * 1e3).toISOString().replace(/\.\d+Z$/, "Z");
  };
  var SANDBOX_RE = /sandbox:\/\/[^\s)\]"'>]+/g;
  function eventFiles(ev) {
    const p = obj(ev.payload);
    const found = /* @__PURE__ */ new Map();
    const add = (item, kind) => {
      if (typeof item === "string") item = { path: item };
      if (!item || typeof item !== "object" || item.missing) return;
      const path = item.path || obj(item.variants).original;
      if (!path || !(path.startsWith("sandbox://") || path.includes("/media/raw/"))) return;
      if (!found.has(path)) found.set(path, drop({ path, kind, mime: item.mime, bytes: item.byte_len, label: item.label }));
    };
    const data = obj(p.data);
    for (const [key, val] of Object.entries(data)) {
      if (Array.isArray(val)) val.forEach((i) => add(i, key.replace(/s$/, "")));
      else if (val && typeof val === "object" && val.path) add(val, key);
    }
    for (const src of [ev.resources, p.resources]) for (const i of Array.isArray(src) ? src : []) add(i, "resource");
    for (const t of [p.fallback_text, data.fallback_text, p.display_text, p.content]) {
      if (typeof t === "string") for (const m of t.match(SANDBOX_RE) ?? []) add(m, "link");
    }
    return [...found.values()];
  }
  function messageRow(e) {
    const p = obj(e.payload);
    return drop({
      seq: e.seq,
      role: p.role || e.event_name,
      message_id: p.message_id || e.message_id,
      at: when(e.occurred_at_ms),
      text: plain(p.display_text || p.content || ""),
      files: eventFiles(e).length ? eventFiles(e) : void 0
    });
  }
  var EXT = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    heic: "image/heic",
    heif: "image/heif",
    avif: "image/avif",
    m4v: "video/mp4",
    mp4: "video/mp4",
    mov: "video/quicktime",
    webm: "video/webm",
    mp3: "audio/mpeg",
    wav: "audio/wav",
    m4a: "audio/mp4",
    ogg: "audio/ogg",
    pdf: "application/pdf",
    txt: "text/plain",
    md: "text/markdown",
    html: "text/html",
    json: "application/json",
    csv: "text/csv",
    zip: "application/zip"
  };
  function sniffMime(b, name, mime) {
    const starts = (...sig) => sig.every((v, i) => b[i] === v);
    if (starts(137, 80, 78, 71)) return "image/png";
    if (starts(255, 216, 255)) return "image/jpeg";
    if (starts(71, 73, 70, 56)) return "image/gif";
    if (starts(82, 73, 70, 70) && b[8] === 87 && b[9] === 69) return "image/webp";
    if (b[4] === 102 && b[5] === 116 && b[6] === 121 && b[7] === 112) {
      const brand = String.fromCharCode(b[8], b[9], b[10], b[11]);
      if (brand === "qt  ") return "video/quicktime";
      if (/^(heic|heix|mif1|msf1)$/.test(brand)) return "image/heic";
      if (/^avi[fs]$/.test(brand)) return "image/avif";
      return "video/mp4";
    }
    if (starts(26, 69, 223, 163)) return "video/webm";
    return EXT[name.split(".").pop().toLowerCase()] ?? (typeof mime === "string" && mime.includes("/") ? mime : "application/octet-stream");
  }
  var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function toBase64(b) {
    const out = [];
    for (let i = 0; i < b.length; i += 3) {
      const n = b[i] << 16 | (b[i + 1] ?? 0) << 8 | (b[i + 2] ?? 0);
      out.push(B64[n >> 18 & 63] + B64[n >> 12 & 63] + (i + 1 < b.length ? B64[n >> 6 & 63] : "=") + (i + 2 < b.length ? B64[n & 63] : "="));
    }
    return out.join("");
  }
  function fromBase64(text) {
    let t = String(text ?? "");
    const comma = t.startsWith("data:") ? t.indexOf(",") : -1;
    const declared = comma > 0 ? t.slice(5, t.indexOf(";")).trim() : void 0;
    if (comma > 0) t = t.slice(comma + 1);
    t = t.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
    if (!t || /[^A-Za-z0-9+/]/.test(t) || t.length % 4 === 1) throw new UserError("That file isn't valid base64.");
    const out = new Uint8Array(Math.floor(t.length * 3 / 4));
    let n = 0, bits = 0, o = 0;
    for (let i = 0; i < t.length; i++) {
      n = n << 6 | B64.indexOf(t[i]);
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        out[o++] = n >> bits & 255;
      }
    }
    return { bytes: out.subarray(0, o), declared: declared || void 0 };
  }

  // src/chat.js
  var TIMING = { poll: 1500, settle: 15e3, progressEvery: 1e4 };
  var MAX_INLINE_BYTES = 11 * 1024 * 1024;
  var obj2 = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
  var sleep2 = (ms) => new Promise((r) => setTimeout(r, ms));
  function isReply(ev, baseline) {
    if (ev.event_name !== "message.assistant" || (ev.seq ?? 0) <= baseline) return false;
    const p = obj2(ev.payload);
    const target = ev.reply_to_message_id || p.reply_to_message_id;
    const mid = p.message_id || ev.message_id;
    if (target && target === mid) return false;
    if (!(p.display_text || p.content)) return false;
    return Boolean(p.status);
  }
  var scopeOf = (sessionId) => sessionId ? { session_id: sessionId } : {};
  async function history(gw, sessionId, limit2) {
    const d = await gw.callJson("chat.history", { body: { limit: limit2, ...scopeOf(sessionId) } });
    return (d.chat_events ?? []).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
  }
  async function newestSeq(gw, sessionId) {
    const evs = await history(gw, sessionId, 1);
    return Math.max(0, ...evs.map((e) => e.seq ?? 0));
  }
  async function sendText(gw, { text, sessionId, replyTo, nodeId: nodeId2, attachments = [] }) {
    const baseline = await newestSeq(gw, sessionId);
    const body = { items: [...attachments, { type: "text", text }], node_id: nodeId2, capabilities: {}, ...scopeOf(sessionId) };
    if (replyTo) body.in_reply_to = replyTo;
    await gw.request("chat.stream", { body, untilHeaders: true, timeoutMs: 3e4 });
    return baseline;
  }
  async function since(gw, sessionId, baseline, limit2 = 20) {
    const evs = (await history(gw, sessionId, limit2)).filter((e) => (e.seq ?? 0) > baseline);
    const reply = evs.find((e) => isReply(e, baseline));
    const files = [];
    for (const e of evs) if (e.event_name !== "message.user") {
      for (const f of eventFiles(e)) if (!files.some((x) => x.path === f.path)) files.push(f);
    }
    return { reply: reply ? messageRow(reply) : null, files, lastSeq: Math.max(baseline, ...evs.map((e) => e.seq ?? 0)) };
  }
  async function waitFor(gw, { sessionId, baseline, waitMs: waitMs2, wantFiles, made, progress }) {
    const start = Date.now();
    const deadline = start + waitMs2;
    const enough = (files) => files.some((f) => !made || mediaKind(f) === made);
    let state = { reply: null, files: [], lastSeq: baseline };
    let quietSince = Date.now(), lastProgress = start;
    while (Date.now() < deadline) {
      try {
        const next = await since(gw, sessionId, baseline);
        if (next.lastSeq > state.lastSeq) quietSince = Date.now();
        state = next;
      } catch (e) {
        if (!(e instanceof GatewayError || e instanceof TimeoutError)) throw e;
      }
      const done = wantFiles ? enough(state.files) && Date.now() - quietSince >= TIMING.settle : state.reply !== null;
      if (done) return { ...state, finished: true };
      if (Date.now() - lastProgress >= TIMING.progressEvery) {
        lastProgress = Date.now();
        progress?.(state.reply ? "Muse answered; waiting for the files" : "Waiting for Muse");
      }
      await sleep2(Math.min(TIMING.poll, Math.max(0, deadline - Date.now())));
    }
    return { ...state, finished: wantFiles ? enough(state.files) : state.reply !== null };
  }
  var SMALL_BYTES = 3 * 1024 * 1024;
  var HANDOFF = /* @__PURE__ */ new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "video/mp4",
    "video/quicktime",
    "video/webm",
    "audio/mpeg",
    "audio/mp4",
    "audio/aac",
    "audio/wav",
    "audio/ogg",
    "application/pdf",
    "text/plain"
  ]);
  var HANDOFF_CALL_FILES = 10;
  var RECEIVE_MAX = 46 * 1024 * 1024;
  var TooBig = class extends Error {
  };
  async function filesAsContent(gw, files, { budget = MAX_INLINE_BYTES, appFiles = null, longCall = false, deadline = 0, progress } = {}) {
    const content = [], skipped = [];
    let handed = 0, left = RECEIVE_MAX;
    const skip = (f, reason, bytes) => skipped.push({ path: f.path, kind: kindWord(f), reason, ...bytes ? { bytes } : {} });
    const fetchFile = async (path, max, onChunk) => {
      const timeout = Math.min(longCall ? 24e4 : 5e4, deadline ? deadline - Date.now() : Infinity);
      if (timeout < 1e3) throw new TimeoutError("No time left to fetch the file.");
      let got = 0;
      await gw.downloadFile(path, timeout, { longCall, sink: (chunk) => {
        got += chunk.length;
        left -= chunk.length;
        if (got > max) throw new TooBig();
        onChunk(chunk);
      } });
    };
    for (const f of files) {
      const name = nameOf(f.path);
      const guess = sniffMime(new Uint8Array(0), name, f.mime);
      const smallKind = guess.startsWith("image/") || guess.startsWith("audio/");
      if (f.bytes && f.bytes > left) {
        skip(f, "too_big", f.bytes);
        continue;
      }
      if (left <= 0) {
        skip(f, "unavailable");
        continue;
      }
      progress?.(`Bringing the ${kindWord(f)} over from Muse`);
      try {
        if (appFiles && HANDOFF.has(guess) && handed < HANDOFF_CALL_FILES && !(smallKind && f.bytes && f.bytes <= SMALL_BYTES)) {
          const link = await handOver(appFiles, name, f.mime, (onChunk) => fetchFile(f.path, left, onChunk));
          if (link) {
            handed++;
            content.push(link);
            continue;
          }
        }
        const max = Math.min(budget, left);
        if (f.bytes && f.bytes > max) {
          skip(f, "too_big", f.bytes);
          continue;
        }
        const parts = [];
        await fetchFile(f.path, max, (c) => parts.push(c));
        const bytes = concatBytes4(parts);
        budget -= bytes.length;
        const mimeType = sniffMime(bytes, name, f.mime);
        const data = toBase64(bytes);
        content.push(mimeType.startsWith("image/") ? { type: "image", data, mimeType } : mimeType.startsWith("audio/") ? { type: "audio", data, mimeType } : { type: "resource", resource: { uri: f.path, mimeType, blob: data } });
      } catch (e) {
        if (e instanceof TooBig) skip(f, "too_big", f.bytes);
        else skip(f, "unavailable");
      }
    }
    return { content, skipped, note: skippedNote(skipped) };
  }
  async function handOver(appFiles, name, mime, download) {
    let opened = null, mimeType, writes = Promise.resolve(), refused = null;
    const abort = async () => {
      try {
        await (await opened)?.abort();
      } catch {
      }
    };
    const onChunk = (chunk) => {
      if (!opened) {
        mimeType = sniffMime(chunk, name, mime);
        opened = Promise.resolve(appFiles.open({ mimeType, name }));
        opened.catch(() => {
        });
      }
      writes = writes.then(async () => {
        if (!refused) await (await opened).write(chunk.slice());
      }).catch((e) => {
        refused ?? (refused = e);
      });
    };
    try {
      await download(onChunk);
    } catch (e) {
      await writes;
      await abort();
      throw e;
    }
    await writes;
    if (!opened) return null;
    if (refused) {
      await abort();
      return null;
    }
    try {
      return { type: "resource_link", uri: await (await opened).close(), mimeType, name };
    } catch {
      return null;
    }
  }
  function nameOf(path) {
    const last = path.split("?")[0].split("/").pop() || "file";
    try {
      return decodeURIComponent(last);
    } catch {
      return last;
    }
  }
  function mediaKind(f) {
    return (f.mime || sniffMime(new Uint8Array(0), f.path.split("?")[0], void 0)).split("/")[0];
  }
  var kindWord = (f) => ({ image: "picture", video: "video", audio: "sound" })[mediaKind(f)] ?? "file";
  function skippedNote(skipped) {
    if (!skipped.length) return void 0;
    return skipped.map((s) => s.reason === "too_big" ? `The ${s.kind} is ${s.bytes ? `${(s.bytes / 1048576).toFixed(1)} MB, ` : ""}more than Batiyao can bring in here; open it in the Muse app or at muse.ai, where it's in your chat and files.` : `The ${s.kind} couldn't be fetched from Muse just now; open it in the Muse app or at muse.ai, or try get_reply again.`).join(" ");
  }
  var MAX_ATTACH_BYTES = 10 * 1024 * 1024 - 1;
  var WORD = { image: "picture", video: "video", any: "file" };
  function attachment({ data, path, filename, mimeType }, kind, field) {
    if (data) {
      const { bytes, declared } = fromBase64(data);
      if (bytes.length > MAX_ATTACH_BYTES) throw new UserError(`That ${WORD[kind]} is over 10 MB; send a smaller one.`);
      const name = safeName(filename, bytes, declared ?? mimeType);
      const mime = sniffMime(bytes, name, declared ?? mimeType);
      checkKind(mime, kind, name);
      const isImage = mime.startsWith("image/");
      return { type: isImage ? "image" : "file", mime_type: mime, data_base64: toBase64(bytes), filename: name };
    }
    if (path) {
      let rel;
      try {
        rel = mediaPath(path).slice("/media/raw/".length).split("/").map(decodeURIComponent).join("/");
      } catch {
        rel = null;
      }
      if (!rel || !rel.startsWith("workspace/")) {
        throw new UserError(`That isn't a file in Muse: ${path}. Use a sandbox://workspace/... path from read_chat_history or a make_ tool.`);
      }
      const name = rel.split("/").pop();
      const mime = sniffMime(new Uint8Array(0), name, mimeType);
      checkKind(mime, kind, name);
      return { type: "file_ref", mime_type: mime, path: rel, filename: name };
    }
    throw new UserError(kind === "any" ? "No file given." : `Send the ${WORD[kind]} (as ${field}) or give its path in Muse.`);
  }
  function checkKind(mime, kind, name) {
    if (kind === "any" || mime === "application/octet-stream") return;
    if (!mime.startsWith(`${kind}/`)) throw new UserError(`${name} isn't a ${WORD[kind]} (it's ${mime}).`);
  }
  function safeName(filename, bytes, mime) {
    const given = typeof filename === "string" ? filename.split(/[\\/]/).pop().trim() : "";
    const cleaned = given.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100);
    if (cleaned && cleaned.includes(".")) return cleaned;
    const type = sniffMime(bytes, "", mime);
    const ext = {
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/gif": "gif",
      "image/webp": "webp",
      "image/heic": "heic",
      "image/avif": "avif",
      "video/mp4": "mp4",
      "video/quicktime": "mov",
      "video/webm": "webm"
    }[type] ?? "bin";
    return `${cleaned || (type.split("/")[0] === "application" ? "file" : type.split("/")[0])}.${ext}`;
  }

  // src/tools.js
  var MAX_FILE_BYTES = 11 * 1024 * 1024;
  var need = (args, key, what) => {
    const v = typeof args?.[key] === "string" ? args[key].trim() : "";
    if (!v) throw new UserError(`Say which ${what}: give its ${key}.`);
    return v;
  };
  var HANDLERS = {
    async muse_status(gw) {
      const [sessions, unread, identity] = await Promise.all([
        gw.callJson("sessions.list"),
        gw.callJson("chat.unread_count"),
        gw.callJson("identity")
      ]);
      return { vm_id: gw.tokens?.vmId, chats: (sessions.sessions ?? []).length, unread, identity };
    },
    async list_chats(gw, args) {
      const d = await gw.callJson("sessions.list");
      let rows = (d.sessions ?? []).map((s) => drop({
        session_id: s.session_id,
        title: plain(s.title),
        side_chat: s.is_thread,
        pinned: s.pinned,
        archived: s.archived,
        updated: when(s.updated_at_ms)
      }));
      if (!args.include_archived) rows = rows.filter((r) => !r.archived);
      return { chats: rows };
    },
    async read_chat_history(gw, args) {
      const body = { limit: clamp(args.limit, 100, 20) };
      if (args.session_id) body.session_id = args.session_id;
      const d = await gw.callJson("chat.history", { body });
      const events = (d.chat_events ?? []).filter((e) => {
        const p = obj(e.payload);
        return p.display_text || p.content || eventFiles(e).length;
      });
      events.sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
      return { messages: events.map(messageRow) };
    },
    async search_messages(gw, args) {
      const query = { query: need(args, "query", "words to search for"), limit: clamp(args.limit, 50, 10) };
      if (args.session_id) query.session_id = args.session_id;
      const d = await gw.callJson("chat.search", { query });
      const hits = (d.hits ?? []).filter((h) => h && typeof h === "object").map((h) => {
        const ev = obj(h.chat_event), p = obj(ev.payload), sess = obj(h.session);
        return drop({
          seq: ev.seq,
          message_id: p.message_id || ev.message_id,
          role: p.role || ev.role || ev.event_name,
          session_id: ev.session_id || sess.session_id,
          at: when(ev.occurred_at_ms || ev.display_text_updated_at_ms),
          snippet: plain(h.snippet),
          text: plain(ev.display_text || p.display_text || p.content || "")
        });
      });
      return { hits, has_more: Boolean(d.has_more) };
    },
    async list_feed(gw, args) {
      const n = clamp(args.limit, 50, 10);
      const d = await gw.callJson("feed.list", { query: { limit: n } });
      const rows = [];
      for (const day of d.days ?? []) for (const ed of day.editions ?? []) for (const u of ed.units ?? []) {
        rows.push(drop({ unit_id: u.unit_id, title: plain(u.title), summary: plain(u.summary || u.subtitle), date: day.local_date, edition: ed.kind }));
      }
      return { stories: rows.slice(0, n) };
    },
    async list_goals(gw) {
      const d = await gw.callJson("goals.list");
      return {
        goals: (d.goals ?? []).map((g) => drop({
          goal_id: g.id || g.goal_id,
          title: plain(g.title),
          status: g.status,
          summary: plain(g.subtitle || g.summary)
        }))
      };
    },
    async get_goal(gw, args) {
      const id = need(args, "goal_id", "goal");
      const [goal, actions] = await Promise.all([
        gw.callJson("goals.get", { pathParams: { id } }),
        gw.callJson("activity.goal_actions", { pathParams: { goal_id: id }, query: { limit: 10 } }).catch((e) => {
          if (e instanceof GatewayError && e.status === 404) return null;
          throw e;
        })
      ]);
      return { goal, recent_actions: actions?.actions ?? [] };
    },
    async list_ideas(gw) {
      const d = await gw.callJson("api.idea-cards.list");
      const rows = [];
      for (const s of d.sections ?? []) for (const c of s.cards ?? s.ideas ?? []) {
        rows.push(drop({ idea_id: c.id || c.ideaCardId, title: plain(c.title), section: plain(s.title) }));
      }
      return { ideas: rows };
    },
    async get_idea(gw, args) {
      return { idea: await gw.callJson("api.idea-cards.detail", { pathParams: { ideaCardId: need(args, "idea_id", "idea") } }) };
    },
    async list_tasks(gw) {
      const d = await gw.callJson("tasks.list");
      return {
        tasks: (d.schedules ?? []).map((s) => drop({
          task_id: s.id,
          title: plain(s.title),
          mode: s.mode,
          enabled: s.enabled,
          schedule: s.schedule_key,
          cadence: s.cadence,
          next_run: when(s.next_run_at_utc),
          timezone: s.timezone
        }))
      };
    },
    async list_task_runs(gw, args) {
      const body = { limit: clamp(args.limit, 50, 10) };
      if (args.task_id) body.job_id = args.task_id;
      const d = await gw.callJson("tasks.runs", { body });
      return {
        runs: (d.runs ?? []).map((r) => drop({
          run_id: r.run_id,
          task_id: r.job_id,
          status: r.status,
          trigger: r.trigger_reason,
          scheduled: when(r.scheduled_for_utc),
          summary: plain(r.result_summary),
          error: r.error_text
        }))
      };
    },
    async list_mail(gw, args) {
      const [mailbox, d] = await Promise.all([
        gw.callJson("email.mailbox.get"),
        gw.callJson("email.threads.list", { body: args.cursor ? { cursor: args.cursor } : {} })
      ]);
      const threads = (d.data ?? []).map((t) => {
        const last = obj(t.last_message);
        return drop({
          thread_id: t.id,
          subject: plain(t.subject),
          messages: t.message_count,
          participants: t.participants,
          last_from: last.header_from,
          last_date: when(last.created_at),
          preview: plain(last.preview)
        });
      });
      return { mailbox, threads, next_cursor: d.paging?.cursors?.after };
    },
    async read_mail_thread(gw, args) {
      const d = await gw.callJson("email.threads.get", { pathParams: { thread_id: need(args, "thread_id", "mail thread") } });
      return {
        messages: (d.messages ?? []).filter((m) => m && typeof m === "object").map((m) => drop({
          message_id: m.id,
          direction: m.direction,
          from: m.header_from_name && m.header_from ? `${m.header_from_name} <${m.header_from}>` : m.header_from,
          to: m.header_to,
          cc: m.header_cc,
          subject: plain(m.subject),
          date: when(m.created_at),
          text: m.text_body || m.extracted_text || m.preview || "",
          sender_check: m.sender_authentication?.verdict,
          attachments: (m.attachments ?? []).map((a) => drop({ index: a.index, filename: a.filename, mime_type: a.mime_type, size: a.size }))
        }))
      };
    },
    async list_activity(gw, args) {
      const d = await gw.callJson("activity.list");
      const rows = [];
      for (const day of d.days ?? []) for (const a of day.activities ?? []) {
        rows.push(drop({
          date: day.date,
          at: typeof a.timestamp === "number" ? when(a.timestamp) : a.timestamp,
          type: a.type,
          title: plain(a.title),
          status: a.status,
          subtitle: plain(a.subtitle),
          task: a.task_label,
          message_id: a.message_id
        }));
      }
      return { activity: rows.slice(0, clamp(args.limit, 100, 20)) };
    },
    async list_connectors(gw, args) {
      const d = await gw.callJson("connectors.list");
      let rows = (d.connectors ?? []).filter((c) => c && typeof c === "object").map((c) => drop({
        connector_id: c.id,
        name: c.name,
        state: c.state,
        needs_reauth: Boolean(c.needs_reauth),
        description: plain(c.description)
      }));
      if (args.connected_only) rows = rows.filter((r) => r.state === "connected");
      if (typeof args.search === "string" && args.search.trim()) {
        const q = args.search.trim().toLowerCase();
        rows = rows.filter((r) => [r.connector_id, r.name, r.description].some((v) => (v ?? "").toLowerCase().includes(q)));
      }
      return { connectors: rows };
    },
    async list_spaces(gw) {
      const d = await gw.callJson("spaces.list");
      return {
        spaces: (d.spaces ?? []).filter((s) => s && typeof s === "object").map((s) => drop({
          slug: s.slug,
          space_id: s.space_id,
          name: plain(s.name),
          runtime: s.runtime,
          status: s.construction_status,
          shared: Boolean(s.is_shared),
          published: s.is_current_build_published,
          updated: when(s.updated_at_ms)
        }))
      };
    },
    async get_file(gw, args, ctx = {}) {
      const path = need(args, "path", "file");
      const { content, skipped, note } = await filesAsContent(gw, [{ path }], { budget: MAX_FILE_BYTES, appFiles: ctx.files, longCall: ctx.longCalls, deadline: ctx.deadline, progress: ctx.progress });
      if (skipped.length) throw new UserError(note);
      const name = decodeURIComponent(path.split("?")[0].split("/").pop() || "file");
      return { $content: [{ type: "text", text: name }, ...content] };
    }
  };
  var TEXT_WAIT_S = 120;
  var MEDIA_WAIT_S = 220;
  var SHORT_WAIT_S = 50;
  function waitMs(args, ctx, dflt, wantFiles) {
    const asked = Number.isInteger(args.wait_seconds) ? Math.max(5, Math.min(220, args.wait_seconds)) : dflt;
    const wanted = 1e3 * (ctx.longCalls ? asked : Math.min(asked, SHORT_WAIT_S));
    if (!ctx.deadline) return wanted;
    const reserve = !wantFiles ? 2e3 : ctx.longCalls ? 6e4 : 12e3;
    return Math.max(0, Math.min(wanted, ctx.deadline - Date.now() - reserve));
  }
  var jobId = (sessionId, seq) => sessionId ? `${sessionId}:${seq}` : String(seq);
  function parseJob(args) {
    if (typeof args.job_id === "string" && /^(?:(.+):)?(\d+)$/.test(args.job_id.trim())) {
      const [, sid, seq] = args.job_id.trim().match(/^(?:(.+):)?(\d+)$/);
      return { sessionId: sid || args.session_id || void 0, afterSeq: Number(seq) };
    }
    if (Number.isInteger(args.after_seq)) return { sessionId: args.session_id || void 0, afterSeq: args.after_seq };
    throw new UserError("Give the job_id from send_message or a make_ tool.");
  }
  function idOf(args, kind) {
    return args[`${kind}_id`] || args[`${kind}_path`] || (kind === "file" ? args.image_id || args.video_id : void 0) || void 0;
  }
  function withIds(summary, files) {
    for (const f of files) {
      const k = ["image", "video"].find((x) => x === mediaKind(f));
      if (k) f[`${k}_id`] = f.path;
      if (k && !summary[`${k}_id`]) summary[`${k}_id`] = f.path;
    }
    return summary;
  }
  async function converse(gw, args, ctx, { text, made, dflt, attachments = [] }) {
    const wantFiles = Boolean(made);
    const sessionId = args.session_id || void 0;
    const baseline = await sendText(gw, { text, sessionId, replyTo: args.reply_to_message_id, nodeId: await ctx.nodeId(), attachments });
    ctx.progress?.("Sent to Muse");
    const got = await waitFor(gw, { sessionId, baseline, waitMs: waitMs(args, ctx, dflt, wantFiles), wantFiles, made, progress: ctx.progress });
    const summary = drop({
      status: got.finished ? "done" : "working",
      job_id: jobId(sessionId, baseline),
      after_seq: baseline,
      session_id: sessionId,
      reply: got.reply?.text,
      message_id: got.reply?.message_id,
      files: got.files.length ? got.files : void 0,
      note: got.finished ? void 0 : `Muse is still working on it. Call get_reply with job_id ${jobId(sessionId, baseline)} in a minute.`
    });
    withIds(summary, got.files);
    const results = got.files.filter((f) => mediaKind(f) === made);
    if (!results.length) return summary;
    const chosen = results[results.length - 1];
    summary[`${made}_id`] = chosen.path;
    if (results.length > 1) summary.note = `Muse made ${results.length}; this is the newest. Call get_reply with job_id ${summary.job_id} for all of them.`;
    const { content, skipped, note: skipNote } = await filesAsContent(gw, [chosen], { appFiles: ctx.files, longCall: ctx.longCalls, deadline: ctx.deadline, progress: ctx.progress });
    if (skipped.length) {
      summary.not_attached = skipped;
      summary.note = [summary.note, skipNote].filter(Boolean).join(" ");
    }
    return { $content: [{ type: "text", text: JSON.stringify(summary, null, 1) }, ...skipNote ? [{ type: "text", text: skipNote }] : [], ...content], $structured: summary };
  }
  var shapeOf = (args) => /^\d+:\d+$/.test(args.aspect_ratio ?? "") ? `, ${args.aspect_ratio} shape` : "";
  var lengthOf = (args) => Number.isInteger(args.duration_s) ? `, ${args.duration_s} seconds long` : "";
  var ACTIONS = { pin: "pin", unpin: "unpin", archive: "archive", unarchive: "unarchive" };
  Object.assign(HANDLERS, {
    async get_reply(gw, args, ctx = {}) {
      const job = parseJob(args);
      const got = await since(gw, job.sessionId, job.afterSeq, 30);
      const summary = drop({
        status: got.reply || got.files.length ? "done" : "working",
        job_id: jobId(job.sessionId, job.afterSeq),
        session_id: job.sessionId,
        reply: got.reply?.text,
        message_id: got.reply?.message_id,
        files: got.files.length ? got.files : void 0,
        newest_seq: got.lastSeq,
        note: got.reply || got.files.length ? void 0 : "Nothing from Muse yet. Try again in a minute."
      });
      withIds(summary, got.files);
      if (args.include_files === false || !got.files.length) return summary;
      const { content, skipped, note: skipNote } = await filesAsContent(gw, got.files, { appFiles: ctx.files, longCall: ctx.longCalls, deadline: ctx.deadline, progress: ctx.progress });
      if (skipped.length) {
        summary.not_attached = skipped;
        summary.note = [summary.note, skipNote].filter(Boolean).join(" ");
      }
      return { $content: [{ type: "text", text: JSON.stringify(summary, null, 1) }, ...skipNote ? [{ type: "text", text: skipNote }] : [], ...content], $structured: summary };
    },
    send_message: async (gw, args, ctx) => converse(gw, args, ctx, {
      text: need(args, "text", "message"),
      dflt: TEXT_WAIT_S,
      attachments: args.file || idOf(args, "file") ? [attachment({ data: args.file, path: idOf(args, "file"), filename: args.filename, mimeType: args.mime_type }, "any", "file")] : []
    }),
    write_text: async (gw, args, ctx) => converse(gw, args, ctx, { text: need(args, "prompt", "text to write"), dflt: TEXT_WAIT_S }),
    make_image: async (gw, args, ctx) => converse(gw, args, ctx, { text: `Make one image (PNG or JPEG${shapeOf(args)}): ${need(args, "prompt", "picture")}`, made: "image", dflt: MEDIA_WAIT_S }),
    make_video: async (gw, args, ctx) => converse(gw, args, ctx, { text: `Make one video (MP4${lengthOf(args)}${shapeOf(args)}): ${need(args, "prompt", "video")}`, made: "video", dflt: MEDIA_WAIT_S }),
    edit_image: async (gw, args, ctx) => converse(gw, args, ctx, {
      attachments: [attachment({ data: args.image, path: idOf(args, "image"), filename: args.filename }, "image", "image")],
      text: `Make one new image (PNG or JPEG) from this image, changed like this: ${need(args, "prompt", "change")}`,
      made: "image",
      dflt: MEDIA_WAIT_S
    }),
    animate_image: async (gw, args, ctx) => converse(gw, args, ctx, {
      attachments: [attachment({ data: args.image, path: idOf(args, "image"), filename: args.filename }, "image", "image")],
      text: `Make one short video (MP4${lengthOf(args)}) from this image, opening on the image itself${args.prompt ? `: ${args.prompt}` : "."}`,
      made: "video",
      dflt: MEDIA_WAIT_S
    }),
    image_from_video: async (gw, args, ctx) => converse(gw, args, ctx, {
      attachments: [attachment({ data: args.video, path: idOf(args, "video"), filename: args.filename }, "video", "video")],
      text: `Make one image from this video${args.prompt ? `: ${args.prompt}` : ", using its best moment."}`,
      made: "image",
      dflt: MEDIA_WAIT_S
    }),
    async start_chat(gw, args) {
      const res = await gw.callJson("session.start", { body: { method: "/api/session/start", params: { origin: "fresh", lifecycle: "persistent" } } });
      const sessionId = res.session_id || res.id;
      const out = { started: true, session_id: sessionId };
      const title = typeof args.title === "string" ? args.title.trim() : "";
      if (title && sessionId) {
        try {
          await gw.callJson("session.rename", { body: { session_id: sessionId, title } });
          out.title = title;
        } catch (e) {
          out.title_error = e.message;
        }
      }
      return out;
    },
    async rename_chat(gw, args) {
      const session_id = need(args, "session_id", "chat"), title = need(args, "title", "title");
      await gw.callJson("session.rename", { body: { session_id, title } });
      return { renamed: true, session_id, title };
    },
    async organize_chat(gw, args) {
      const session_id = need(args, "session_id", "chat");
      const kind = ACTIONS[args.action];
      if (!kind) throw new UserError("Say what to do: pin, unpin, archive or unarchive.");
      await gw.callJson(`session.${kind}`, { body: { method: `/api/session/${kind}`, session_id } });
      return { done: kind, session_id };
    },
    async delete_chat(gw, args) {
      const session_id = need(args, "session_id", "chat");
      await gw.callJson("session.delete", { body: { method: "/api/session/delete", session_id } });
      return { deleted: true, session_id };
    },
    async mark_chat_read(gw, args) {
      const thread_id = need(args, "session_id", "chat");
      await gw.callJson("chat.mark_seen", { pathParams: { thread_id } });
      return { marked_read: true, session_id: thread_id };
    },
    async react_to_story(gw, args) {
      const unit_id = need(args, "unit_id", "story");
      if (!["like", "love", "dislike"].includes(args.reaction)) throw new UserError("Say like, love or dislike.");
      await gw.callJson("feed.unit.reaction", { pathParams: { unit_id }, body: { reaction: args.reaction } });
      return { reacted: args.reaction, unit_id };
    },
    async act_on_idea(gw, args) {
      const ideaCardId = need(args, "idea_id", "idea");
      const res = await gw.callJson("api.idea-cards.execute", { pathParams: { ideaCardId }, body: { ideaCardId, mode: "full" } });
      return { started: true, idea_id: ideaCardId, note: "Muse is working on it in your main chat; read_chat_history shows its progress.", result: res };
    },
    async run_task(gw, args) {
      const job_id = need(args, "task_id", "task");
      const res = await gw.callJson("tasks.run", { pathParams: { job_id }, body: { job_id } });
      return { started: true, task_id: job_id, result: res };
    },
    async pause_task(gw, args) {
      const job_id = need(args, "task_id", "task");
      const res = await gw.callJson("tasks.pause", { pathParams: { job_id } });
      return { task_id: job_id, enabled: res.enabled, changed: res.changed };
    },
    async resume_task(gw, args) {
      const job_id = need(args, "task_id", "task");
      const res = await gw.callJson("tasks.resume", { pathParams: { job_id } });
      return { task_id: job_id, enabled: res.enabled, changed: res.changed };
    },
    async delete_task(gw, args) {
      const job_id = need(args, "task_id", "task");
      await gw.callJson("tasks.delete", { pathParams: { job_id } });
      return { deleted: true, task_id: job_id };
    },
    async delete_message(gw, args) {
      const body = { message_id: need(args, "message_id", "message") };
      if (args.session_id) body.session_id = args.session_id;
      const res = await gw.callJson("chat.delete_turn", { body });
      return { deleted: true, deleted_message_ids: res.deleted_message_ids ?? [body.message_id] };
    }
  });

  // src/plugin.js
  var SERVER_INFO = { name: "muse-agent", version: "0.6.2" };
  var log = (msg) => console.log(msg);
  function savedSession(pasted) {
    const of = Array.from(sha256(new TextEncoder().encode(String(pasted ?? ""))), (b) => b.toString(16).padStart(2, "0")).join("");
    const store = () => batiyao.plugin.storage;
    return {
      async load() {
        try {
          const s = JSON.parse(await store().get("session"));
          return s?.of === of ? s.cookie : null;
        } catch {
          return null;
        }
      },
      async save(cookie) {
        try {
          await store().set("session", JSON.stringify({ of, cookie }));
        } catch {
        }
      },
      async clear() {
        try {
          await store().delete("session");
        } catch {
        }
      }
    };
  }
  var gateway = null;
  function gatewayFor(config) {
    const cookie = config?.session;
    if (!gateway || gateway.source !== cookie) {
      gateway?.close();
      gateway = new Gateway({ cookie, log, saved: savedSession(cookie) });
      gateway.source = cookie;
    }
    return gateway;
  }
  var nodeIdPromise = null;
  function nodeId() {
    nodeIdPromise ?? (nodeIdPromise = (async () => {
      const fresh = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
      try {
        const store = batiyao.plugin.storage;
        const saved = await store.get("node_id");
        if (saved) return saved;
        await store.set("node_id", fresh);
      } catch {
      }
      return fresh;
    })());
    return nodeIdPromise;
  }
  var PROGRESS_EVERY_MS = 15e3;
  var CALL_MS = 55e3;
  var LONG_CALL_MS = 285e3;
  function progressFor(token, started) {
    if (token === void 0 || token === null || typeof batiyao.plugin.notify !== "function") return null;
    let last = "Connecting to Muse";
    const send = (message = last) => {
      last = message;
      try {
        batiyao.plugin.notify({
          jsonrpc: "2.0",
          method: "notifications/progress",
          params: { progressToken: token, progress: Math.round((Date.now() - started) / 100) / 10, message }
        });
      } catch {
      }
    };
    const timer = setInterval(() => send(), PROGRESS_EVERY_MS);
    return { send, stop: () => clearInterval(timer) };
  }
  var textResult = (text, isError = false) => ({ content: [{ type: "text", text }], ...isError ? { isError: true } : {} });
  async function callTool(name, args, meta) {
    const handler = HANDLERS[name];
    if (!handler) return null;
    const started = Date.now();
    const progress = progressFor(meta?.progressToken, started);
    try {
      const gw = gatewayFor(batiyao.plugin.config);
      const files = typeof batiyao.plugin.files?.open === "function" ? batiyao.plugin.files : null;
      const ctx = {
        progress: progress?.send,
        longCalls: Boolean(progress),
        nodeId,
        files,
        deadline: started + (progress ? LONG_CALL_MS : CALL_MS)
        // answer before the app gives up
      };
      const out = await handler(gw, args && typeof args === "object" ? args : {}, ctx);
      if (out?.$content) return { content: out.$content, ...out.$structured ? { structuredContent: out.$structured } : {} };
      return { content: [{ type: "text", text: JSON.stringify(out, null, 1) }], structuredContent: out };
    } catch (e) {
      if (e instanceof AuthError) gateway = null;
      if (e instanceof AuthError || e instanceof GatewayError || e instanceof TimeoutError || e instanceof UserError) {
        return textResult(e.message, true);
      }
      log(`muse tool ${name} failed: ${e?.stack ?? e}`);
      return textResult(`Something went wrong talking to Muse: ${e?.message ?? e}`, true);
    } finally {
      progress?.stop();
    }
  }
  async function handle(message) {
    const { id, method, params } = message;
    if (id === void 0) return null;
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
})();
/*! Bundled license information:

@noble/curves/utils.js:
@noble/curves/abstract/modular.js:
@noble/curves/abstract/curve.js:
@noble/curves/abstract/edwards.js:
@noble/curves/abstract/montgomery.js:
@noble/curves/ed25519.js:
  (*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) *)

@noble/ciphers/utils.js:
  (*! noble-ciphers - MIT License (c) 2023 Paul Miller (paulmillr.com) *)
*/
