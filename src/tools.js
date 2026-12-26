// What each tool does: the gateway calls muse-cli makes for the same
// command, shaped into short rows a small model can read.
import { GatewayError } from "./gateway.js";
import { UserError, obj, plain, clamp, when, drop, eventFiles, messageRow, sniffMime, toBase64 } from "./format.js";
import { sendText, since, waitFor, filesAsContent, attachment, mediaKind } from "./chat.js";

const MAX_FILE_BYTES = 11 * 1024 * 1024; // base64 of this fits in a 16 MB answer

const need = (args, key, what) => {
  const v = typeof args?.[key] === "string" ? args[key].trim() : "";
  if (!v) throw new UserError(`Say which ${what}: give its ${key}.`);
  return v;
};

export { UserError };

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

  async get_file(gw, args, ctx = {}) {
    const path = need(args, "path", "file");
    const { content, skipped, note } = await filesAsContent(gw, [{ path }], { budget: MAX_FILE_BYTES, appFiles: ctx.files, longCall: ctx.longCalls, deadline: ctx.deadline, progress: ctx.progress });
    if (skipped.length) throw new UserError(note);
    const name = decodeURIComponent(path.split("?")[0].split("/").pop() || "file");
    return { $content: [{ type: "text", text: name }, ...content] };
  },

};


// -- tools that change something ------------------------------------------

const TEXT_WAIT_S = 120, MEDIA_WAIT_S = 220, SHORT_WAIT_S = 50;

// Without a progress token a call has 60 s; with one, progress keeps it
// alive up to 300 s, so the longer waits are only used then.
function waitMs(args, ctx, dflt, wantFiles) {
  const asked = Number.isInteger(args.wait_seconds) ? Math.max(5, Math.min(220, args.wait_seconds)) : dflt;
  const wanted = 1000 * (ctx.longCalls ? asked : Math.min(asked, SHORT_WAIT_S));
  if (!ctx.deadline) return wanted;
  // Leave time to bring the files over before the call has to end.
  const reserve = !wantFiles ? 2_000 : ctx.longCalls ? 60_000 : 12_000;
  return Math.max(0, Math.min(wanted, ctx.deadline - Date.now() - reserve));
}

// A job is "<after_seq>" in the main chat or "<session_id>:<after_seq>".
const jobId = (sessionId, seq) => (sessionId ? `${sessionId}:${seq}` : String(seq));
function parseJob(args) {
  if (typeof args.job_id === "string" && /^(?:(.+):)?(\d+)$/.test(args.job_id.trim())) {
    const [, sid, seq] = args.job_id.trim().match(/^(?:(.+):)?(\d+)$/);
    return { sessionId: sid || args.session_id || undefined, afterSeq: Number(seq) };
  }
  if (Number.isInteger(args.after_seq)) return { sessionId: args.session_id || undefined, afterSeq: args.after_seq };
  throw new UserError("Give the job_id from send_message or a make_ tool.");
}

// The id of something in Muse, by Batiyao's naming (image_id, video_id,
// file_id). The older *_path names still work.
function idOf(args, kind) {
  return args[`${kind}_id`] || args[`${kind}_path`] || (kind === "file" ? args.image_id || args.video_id : undefined) || undefined;
}

// image_id and video_id for what Muse made, so the phone can pass them
// straight to the next tool (make_image's image_id into animate_image).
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
  const sessionId = args.session_id || undefined;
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
    files: got.files.length ? got.files : undefined,
    note: got.finished ? undefined
      : `Muse is still working on it. Call get_reply with job_id ${jobId(sessionId, baseline)} in a minute.`,
  });
  withIds(summary, got.files);
  const results = got.files.filter((f) => mediaKind(f) === made);
  if (!results.length) return summary;
  // One request, one result: the newest. Any others are listed.
  const chosen = results[results.length - 1];
  summary[`${made}_id`] = chosen.path;
  if (results.length > 1) summary.note = `Muse made ${results.length}; this is the newest. Call get_reply with job_id ${summary.job_id} for all of them.`;
  const { content, skipped, note: skipNote } = await filesAsContent(gw, [chosen], { appFiles: ctx.files, longCall: ctx.longCalls, deadline: ctx.deadline, progress: ctx.progress });
  if (skipped.length) { summary.not_attached = skipped; summary.note = [summary.note, skipNote].filter(Boolean).join(" "); }
  return { $content: [{ type: "text", text: JSON.stringify(summary, null, 1) }, ...(skipNote ? [{ type: "text", text: skipNote }] : []), ...content], $structured: summary };
}

const shapeOf = (args) => (/^\d+:\d+$/.test(args.aspect_ratio ?? "") ? `, ${args.aspect_ratio} shape` : "");
const lengthOf = (args) => (Number.isInteger(args.duration_s) ? `, ${args.duration_s} seconds long` : "");

const ACTIONS = { pin: "pin", unpin: "unpin", archive: "archive", unarchive: "unarchive" };

Object.assign(HANDLERS, {
  async get_reply(gw, args, ctx = {}) {
    const job = parseJob(args);
    const got = await since(gw, job.sessionId, job.afterSeq, 30);
    const summary = drop({
      status: got.reply || got.files.length ? "done" : "working",
      job_id: jobId(job.sessionId, job.afterSeq),
      session_id: job.sessionId,
      reply: got.reply?.text, message_id: got.reply?.message_id,
      files: got.files.length ? got.files : undefined, newest_seq: got.lastSeq,
      note: got.reply || got.files.length ? undefined : "Nothing from Muse yet. Try again in a minute.",
    });
    withIds(summary, got.files);
    if (args.include_files === false || !got.files.length) return summary;
    const { content, skipped, note: skipNote } = await filesAsContent(gw, got.files, { appFiles: ctx.files, longCall: ctx.longCalls, deadline: ctx.deadline, progress: ctx.progress });
    if (skipped.length) { summary.not_attached = skipped; summary.note = [summary.note, skipNote].filter(Boolean).join(" "); }
    return { $content: [{ type: "text", text: JSON.stringify(summary, null, 1) }, ...(skipNote ? [{ type: "text", text: skipNote }] : []), ...content], $structured: summary };
  },

  send_message: async (gw, args, ctx) => converse(gw, args, ctx, {
    text: need(args, "text", "message"), dflt: TEXT_WAIT_S,
    attachments: args.file || idOf(args, "file")
      ? [attachment({ data: args.file, path: idOf(args, "file"), filename: args.filename, mimeType: args.mime_type }, "any", "file")] : [],
  }),
  write_text: async (gw, args, ctx) => converse(gw, args, ctx, { text: need(args, "prompt", "text to write"), dflt: TEXT_WAIT_S }),
  make_image: async (gw, args, ctx) => converse(gw, args, ctx, { text: `Make one image (PNG or JPEG${shapeOf(args)}): ${need(args, "prompt", "picture")}`, made: "image", dflt: MEDIA_WAIT_S }),
  make_video: async (gw, args, ctx) => converse(gw, args, ctx, { text: `Make one video (MP4${lengthOf(args)}${shapeOf(args)}): ${need(args, "prompt", "video")}`, made: "video", dflt: MEDIA_WAIT_S }),
  edit_image: async (gw, args, ctx) => converse(gw, args, ctx, {
    attachments: [attachment({ data: args.image, path: idOf(args, "image"), filename: args.filename }, "image", "image")],
    text: `Make one new image (PNG or JPEG) from this image, changed like this: ${need(args, "prompt", "change")}`,
    made: "image", dflt: MEDIA_WAIT_S,
  }),
  animate_image: async (gw, args, ctx) => converse(gw, args, ctx, {
    attachments: [attachment({ data: args.image, path: idOf(args, "image"), filename: args.filename }, "image", "image")],
    text: `Make one short video (MP4${lengthOf(args)}) from this image, opening on the image itself${args.prompt ? `: ${args.prompt}` : "."}`,
    made: "video", dflt: MEDIA_WAIT_S,
  }),
  image_from_video: async (gw, args, ctx) => converse(gw, args, ctx, {
    attachments: [attachment({ data: args.video, path: idOf(args, "video"), filename: args.filename }, "video", "video")],
    text: `Make one image from this video${args.prompt ? `: ${args.prompt}` : ", using its best moment."}`,
    made: "image", dflt: MEDIA_WAIT_S,
  }),

  async start_chat(gw, args) {
    const res = await gw.callJson("session.start", { body: { method: "/api/session/start", params: { origin: "fresh", lifecycle: "persistent" } } });
    const sessionId = res.session_id || res.id;
    const out = { started: true, session_id: sessionId };
    const title = typeof args.title === "string" ? args.title.trim() : "";
    if (title && sessionId) {
      // The server ignores a title on start, so name the chat afterwards.
      try { await gw.callJson("session.rename", { body: { session_id: sessionId, title } }); out.title = title; }
      catch (e) { out.title_error = e.message; }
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
  },
});
