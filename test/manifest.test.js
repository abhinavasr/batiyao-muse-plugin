// Checks batiyao-plugin.json and the files it lists against every rule in
// AI plugin spec 1.1 (developer.batiyao.com/ai-plugins), so a release is
// one the Batiyao app will accept. Run after `npm run build`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync, existsSync } from "node:fs";
import { extname } from "node:path";

const root = new URL("../", import.meta.url);
const m = JSON.parse(readFileSync(new URL("batiyao-plugin.json", root), "utf8"));
const LIMITS = { files: 20 * 1024 * 1024, entry: 5 * 1024 * 1024, icon: 256 * 1024 };
const TYPES = [".js", ".mjs", ".wasm", ".json", ".txt", ".md", ".png"];

test("identity fields", () => {
  assert.equal(m.batiyao_plugin, "1.1");
  assert.match(m.name, /^[a-z0-9-]{3,40}$/);
  assert.ok(m.display_name.length >= 1 && m.display_name.length <= 40, "display_name: 1 to 40 characters");
  assert.ok(m.description.length >= 1 && m.description.length <= 300, `description: ${m.description.length} characters, at most 300`);
  assert.match(m.version, /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/);
  assert.equal(m.version, JSON.parse(readFileSync(new URL("package.json", root), "utf8")).version);
  assert.equal(m.repository, "https://github.com/abhinavasr/batiyao-muse-plugin");
  assert.ok(m.author?.name && m.license);
  assert.match(m.privacy_policy, /^https:\/\//);
  assert.ok(["4+", "9+", "13+", "18+"].includes(m.age_rating));
  assert.deepEqual(m.capabilities, []);
  assert.equal(typeof m.storage, "boolean");
});

test("files: listed, present, allowed types and sizes", () => {
  assert.ok(m.files.includes(m.entry_point), "entry_point is listed in files");
  let total = 0;
  for (const f of m.files) {
    assert.ok(TYPES.includes(extname(f)), `${f}: type not allowed`);
    assert.ok(existsSync(new URL(f, root)), `${f} is missing; run npm run build`);
    total += statSync(new URL(f, root)).size;
  }
  assert.ok(total <= LIMITS.files);
  assert.ok(statSync(new URL(m.entry_point, root)).size <= LIMITS.entry);
});

test("the logo: required, a square PNG of 256 to 1024 pixels, at most 256 KB", () => {
  assert.ok(m.icon, "every plugin needs a logo");
  const png = readFileSync(new URL(m.icon, root));
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], "a PNG");
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  assert.equal(w, h, "square");
  assert.ok(w >= 256 && w <= 1024, `${w} px; 256 to 1024`);
  assert.ok(png.length <= LIMITS.icon);
});

test("the entry point is one self-contained file", () => {
  const src = readFileSync(new URL(m.entry_point, root), "utf8");
  assert.doesNotMatch(src, /\brequire\(|^\s*import\s|\bimport\(/m, "no require or import: everything bundled");
  assert.doesNotMatch(src, /\beval\(|new Function\(/, "no eval");
  assert.match(src, /batiyao\.plugin\.serve\(/);
});

test("hosts: https or wss origins, at most 5, public, each with a purpose", () => {
  assert.ok(m.allowed_hosts.length <= 5);
  for (const h of m.allowed_hosts) {
    const u = new URL(h);
    assert.ok(["https:", "wss:"].includes(u.protocol), `${h}: https or wss only`);
    assert.equal(`${u.protocol}//${u.host}`, h, `${h}: an origin, no path`);
    assert.doesNotMatch(u.hostname, /(^|\.)batiyao\.com$|^localhost$|^\d+\.\d+\.\d+\.\d+$|^\[/);
  }
  assert.deepEqual(Object.keys(m.host_purposes).sort(), [...m.allowed_hosts].sort());
  for (const p of Object.values(m.host_purposes)) assert.ok(p.length >= 1 && p.length <= 100, `purpose over 100 characters: ${p}`);
});

test("settings: typed, titled, secrets go only to listed hosts", () => {
  for (const [key, c] of Object.entries(m.user_config)) {
    assert.ok(["string", "number", "boolean"].includes(c.type), `${key}: type`);
    assert.ok(c.title, `${key}: title`);
    if (c.sensitive) {
      assert.ok(Array.isArray(c.sent_to) && c.sent_to.length, `${key}: sensitive settings need sent_to`);
      for (const o of c.sent_to) assert.ok(m.allowed_hosts.includes(o), `${key}: ${o} is not in allowed_hosts`);
    }
  }
});

test("tools: named, described, schemas and both hints", () => {
  const names = new Set();
  for (const t of m.tools) {
    assert.match(t.name, /^[a-z][a-z0-9_]{0,63}$/);
    assert.ok(!names.has(t.name), `duplicate tool ${t.name}`);
    names.add(t.name);
    assert.ok(t.description && t.description.length <= 300);
    assert.equal(t.inputSchema.type, "object");
    for (const r of t.inputSchema.required ?? []) assert.ok(r in t.inputSchema.properties, `${t.name}: required ${r} not in properties`);
    assert.equal(typeof t.annotations.readOnlyHint, "boolean");
    assert.equal(typeof t.annotations.destructiveHint, "boolean");
    if (t.annotations.readOnlyHint) assert.equal(t.annotations.destructiveHint, false);
  }
  assert.ok(m.tools.filter((t) => t.annotations.destructiveHint).every((t) => t.name.startsWith("delete_")));
});

test("tool rules 2, 3 and 5: files as base64 with a size, <kind>_id not paths, makers declare their id", () => {
  const KIND = /^(image|video|audio|file|photo|picture|document|pdf)$|_file$/;
  for (const t of m.tools) {
    const props = t.inputSchema.properties ?? {};
    const required = t.inputSchema.required ?? [];
    for (const [k, v] of Object.entries(props)) {
      if (!KIND.test(k)) continue;
      assert.equal(v.contentEncoding, "base64", `${t.name}.${k}`);
      assert.match(v.description, /\d\s*(KB|MB|GB)/i, `${t.name}.${k} says its size`);
      const kind = k.replace(/_file$/, "");
      for (const other of Object.keys(props)) assert.ok(!(other.startsWith(kind) && /_(path|url|uri|link)$/.test(other)), `${t.name}.${other}`);
      for (const r of [k, `${kind}_id`]) assert.ok(!required.includes(r), `${t.name}: ${r} not required`);
    }
    if (/^(create|make|generate|add|upload)_/.test(t.name)) {
      assert.ok(Object.keys(t.outputSchema?.properties ?? {}).some((p) => p.endsWith("_id")), `${t.name} declares its id`);
    }
  }
});
