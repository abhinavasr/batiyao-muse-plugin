// What each tool does: the gateway calls muse-cli makes for the same
// command, shaped into short rows a small model can read.
import { GatewayError } from "./gateway.js";

const MAX_FILE_BYTES = 11 * 1024 * 1024; // base64 of this fits in a 16 MB answer

const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const plain = (s) => (typeof s === "string" ? s.replace(/[⁨⁩]/g, "").trim() : s);
const clamp = (v, max, dflt) => Math.max(1, Math.min(max, Number.isInteger(v) ? v : dflt));
const when = (ts) => {
  if (typeof ts !== "number" || ts <= 0) return null;
  return new Date(ts > 1e11 ? ts : ts * 1000).toISOString().replace(/\.\d+Z$/, "Z");
};
const need = (args, key, what) => {
  const v = typeof args?.[key] === "string" ? args[key].trim() : "";
  if (!v) throw new UserError(`Say which ${what}: give its ${key}.`);
  return v;
};
const drop = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ""));

export class UserError extends Error {}

// Files referenced by one chat event (muse-cli's event_resources).
const SANDBOX_RE = /sandbox:\/\/[^\s)\]"'>]+/g;
function eventFiles(ev) {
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

function messageRow(e) {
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

export const HANDLERS = {
  async muse_status(gw) {
    const [sessions, unread, identity] = await Promise.all([
      gw.callJson("sessions.list"), gw.callJson("chat.unread_count"), gw.callJson("identity"),
    ]);
    return { vm_id: gw.tokens?.vmId, chats: (sessions.sessions ?? []).length, unread, identity };
  },

  async list_chats(gw, args) {
    const d = await gw.callJson("sessions.list");
    let rows = (d.sessions ?? []).map((s) => drop({
      session_id: s.session_id, title: plain(s.title), side_chat: s.is_thread, pinned: s.pinned,
      archived: s.archived, updated: when(s.updated_at_ms),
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
        seq: ev.seq, message_id: p.message_id || ev.message_id, role: p.role || ev.role || ev.event_name,
        session_id: ev.session_id || sess.session_id, at: when(ev.occurred_at_ms || ev.display_text_updated_at_ms),
        snippet: plain(h.snippet), text: plain(ev.display_text || p.display_text || p.content || ""),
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
        goal_id: g.id || g.goal_id, title: plain(g.title), status: g.status, summary: plain(g.subtitle || g.summary),
      })),
    };
  },

  async get_goal(gw, args) {
    const id = need(args, "goal_id", "goal");
    const [goal, actions] = await Promise.all([
      gw.callJson("goals.get", { pathParams: { id } }),
      gw.callJson("activity.goal_actions", { pathParams: { goal_id: id }, query: { limit: 10 } }).catch((e) => {
        if (e instanceof GatewayError && e.status === 404) return null; // no recorded activity yet
        throw e;
      }),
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
        task_id: s.id, title: plain(s.title), mode: s.mode, enabled: s.enabled, schedule: s.schedule_key,
        cadence: s.cadence, next_run: when(s.next_run_at_utc), timezone: s.timezone,
      })),
    };
  },

  async list_task_runs(gw, args) {
    const body = { limit: clamp(args.limit, 50, 10) };
    if (args.task_id) body.job_id = args.task_id;
    const d = await gw.callJson("tasks.runs", { body });
    return {
      runs: (d.runs ?? []).map((r) => drop({
        run_id: r.run_id, task_id: r.job_id, status: r.status, trigger: r.trigger_reason,
        scheduled: when(r.scheduled_for_utc), summary: plain(r.result_summary), error: r.error_text,
      })),
    };
  },

  async list_mail(gw, args) {
    const [mailbox, d] = await Promise.all([
      gw.callJson("email.mailbox.get"),
      gw.callJson("email.threads.list", { body: args.cursor ? { cursor: args.cursor } : {} }),
    ]);
    const threads = (d.data ?? []).map((t) => {
      const last = obj(t.last_message);
      return drop({
        thread_id: t.id, subject: plain(t.subject), messages: t.message_count, participants: t.participants,
        last_from: last.header_from, last_date: when(last.created_at), preview: plain(last.preview),
      });
    });
    return { mailbox, threads, next_cursor: d.paging?.cursors?.after };
  },

  async read_mail_thread(gw, args) {
    const d = await gw.callJson("email.threads.get", { pathParams: { thread_id: need(args, "thread_id", "mail thread") } });
    return {
      messages: (d.messages ?? []).filter((m) => m && typeof m === "object").map((m) => drop({
        message_id: m.id, direction: m.direction,
        from: m.header_from_name && m.header_from ? `${m.header_from_name} <${m.header_from}>` : m.header_from,
        to: m.header_to, cc: m.header_cc, subject: plain(m.subject), date: when(m.created_at),
        text: m.text_body || m.extracted_text || m.preview || "",
        sender_check: m.sender_authentication?.verdict,
        attachments: (m.attachments ?? []).map((a) => drop({ index: a.index, filename: a.filename, mime_type: a.mime_type, size: a.size })),
      })),
    };
  },

  async list_activity(gw, args) {
    const d = await gw.callJson("activity.list");
    const rows = [];
    for (const day of d.days ?? []) for (const a of day.activities ?? []) {
      rows.push(drop({
        date: day.date, at: typeof a.timestamp === "number" ? when(a.timestamp) : a.timestamp, type: a.type,
        title: plain(a.title), status: a.status, subtitle: plain(a.subtitle), task: a.task_label, message_id: a.message_id,
      }));
    }
    return { activity: rows.slice(0, clamp(args.limit, 100, 20)) };
  },

  async list_connectors(gw, args) {
    const d = await gw.callJson("connectors.list");
    let rows = (d.connectors ?? []).filter((c) => c && typeof c === "object").map((c) => drop({
      connector_id: c.id, name: c.name, state: c.state, needs_reauth: Boolean(c.needs_reauth), description: plain(c.description),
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
        slug: s.slug, space_id: s.space_id, name: plain(s.name), runtime: s.runtime, status: s.construction_status,
        shared: Boolean(s.is_shared), published: s.is_current_build_published, updated: when(s.updated_at_ms),
      })),
    };
  },

  async get_file(gw, args) {
    const path = need(args, "path", "file");
    const bytes = await gw.downloadFile(path);
    if (bytes.length > MAX_FILE_BYTES) throw new UserError(`That file is ${(bytes.length / 1048576).toFixed(1)} MB, too big to send here. Open it in muse.ai.`);
    const name = decodeURIComponent(path.split("?")[0].split("/").pop() || "file");
    const mimeType = sniffMime(bytes, name);
    const data = toBase64(bytes);
    const content = mimeType.startsWith("image/") ? { type: "image", data, mimeType }
      : mimeType.startsWith("audio/") ? { type: "audio", data, mimeType }
      : { type: "resource", resource: { uri: path, mimeType, blob: data } };
    return { $content: [{ type: "text", text: `${name} (${mimeType}, ${bytes.length} bytes)` }, content] };
  },
};

const EXT = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", mp3: "audio/mpeg", wav: "audio/wav",
  m4a: "audio/mp4", ogg: "audio/ogg", pdf: "application/pdf", txt: "text/plain", md: "text/markdown",
  html: "text/html", json: "application/json", csv: "text/csv", zip: "application/zip",
};
function sniffMime(b, name) {
  const starts = (...sig) => sig.every((v, i) => b[i] === v);
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x47, 0x49, 0x46, 0x38)) return "image/gif";
  if (starts(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45) return "image/webp";
  return EXT[name.split(".").pop().toLowerCase()] ?? "application/octet-stream";
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function toBase64(b) {
  let out = "";
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : "=") + (i + 2 < b.length ? B64[n & 63] : "=");
  }
  return out;
}
