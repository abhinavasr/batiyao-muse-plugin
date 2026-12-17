// Shaping gateway answers into short rows, and file helpers.

// An error the person can act on; its message is shown as is.
export class UserError extends Error {}
export const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
export const plain = (s) => (typeof s === "string" ? s.replace(/[\u2068\u2069]/g, "").trim() : s);
export const clamp = (v, max, dflt) => Math.max(1, Math.min(max, Number.isInteger(v) ? v : dflt));
export const drop = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ""));
export const when = (ts) => {
  if (typeof ts !== "number" || ts <= 0) return null;
  return new Date(ts > 1e11 ? ts : ts * 1000).toISOString().replace(/\.\d+Z$/, "Z");
};

// Files referenced by one chat event (muse-cli's event_resources).
const SANDBOX_RE = /sandbox:\/\/[^\s)\]"'>]+/g;
export function eventFiles(ev) {
  const p = obj(ev.payload);
  const found = new Map();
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

export function messageRow(e) {
  const p = obj(e.payload);
  return drop({
    seq: e.seq,
    role: p.role || e.event_name,
    message_id: p.message_id || e.message_id,
    at: when(e.occurred_at_ms),
    text: plain(p.display_text || p.content || ""),
    files: eventFiles(e).length ? eventFiles(e) : undefined,
  });
}

const EXT = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  heic: "image/heic", heif: "image/heif", avif: "image/avif", m4v: "video/mp4",
  mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", mp3: "audio/mpeg", wav: "audio/wav",
  m4a: "audio/mp4", ogg: "audio/ogg", pdf: "application/pdf", txt: "text/plain", md: "text/markdown",
  html: "text/html", json: "application/json", csv: "text/csv", zip: "application/zip",
};
export function sniffMime(b, name, mime) {
  const starts = (...sig) => sig.every((v, i) => b[i] === v);
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x47, 0x49, 0x46, 0x38)) return "image/gif";
  if (starts(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45) return "image/webp";
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) { // ISO media "ftyp"
    const brand = String.fromCharCode(b[8], b[9], b[10], b[11]);
    if (brand === "qt  ") return "video/quicktime";
    if (/^(heic|heix|mif1|msf1)$/.test(brand)) return "image/heic";
    if (/^avi[fs]$/.test(brand)) return "image/avif";
    return "video/mp4";
  }
  if (starts(0x1a, 0x45, 0xdf, 0xa3)) return "video/webm";
  return EXT[name.split(".").pop().toLowerCase()] ?? (typeof mime === "string" && mime.includes("/") ? mime : "application/octet-stream");
}

export const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function toBase64(b) {
  const out = [];
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    out.push(B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : "=") + (i + 2 < b.length ? B64[n & 63] : "="));
  }
  return out.join("");
}

// Base64 to bytes, without atob (not in the sandbox). Takes a data: URL too,
// and ignores whitespace; anything else that isn't base64 is refused.
export function fromBase64(text) {
  let t = String(text ?? "");
  const comma = t.startsWith("data:") ? t.indexOf(",") : -1;
  const declared = comma > 0 ? t.slice(5, t.indexOf(";")).trim() : undefined;
  if (comma > 0) t = t.slice(comma + 1);
  t = t.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  if (!t || /[^A-Za-z0-9+/]/.test(t) || t.length % 4 === 1) throw new UserError("That file isn't valid base64.");
  const out = new Uint8Array(Math.floor((t.length * 3) / 4));
  let n = 0, bits = 0, o = 0;
  for (let i = 0; i < t.length; i++) {
    n = (n << 6) | B64.indexOf(t[i]); bits += 6;
    if (bits >= 8) { bits -= 8; out[o++] = (n >> bits) & 255; }
  }
  return { bytes: out.subarray(0, o), declared: declared || undefined };
}
