// Every tool, exactly as tools/list returns it. scripts/manifest.mjs copies
// this list into batiyao-plugin.json, so the two never drift apart.
const READ = { readOnlyHint: true, destructiveHint: false };
const limit = (max, dflt) => ({ type: "integer", minimum: 1, maximum: max, description: `How many to return, 1 to ${max} (default ${dflt})` });
const chatId = { type: "string", description: "A side chat's session_id, from list_chats. Leave out for the main chat." };

// What send_message, the make_ tools and get_reply return. Every result
// carries an id: image_id / video_id for what Muse made, and job_id while it
// is still working, for get_reply.
const addr = (what) => ({ type: "string", description: `${what}: a sandbox://workspace/... address, to pass on as-is` });
const resultSchema = (made) => ({
  type: "object",
  properties: {
    status: { type: "string", enum: ["done", "working"], description: "done = Muse finished. working = not yet: call get_reply with job_id" },
    ...(made.includes("image") ? { image_id: addr("The picture Muse made") } : {}),
    ...(made.includes("video") ? { video_id: addr("The video Muse made") } : {}),
    job_id: { type: "string", description: "This request, for get_reply" },
    reply: { type: "string", description: "Muse's answer" },
    message_id: { type: "string", description: "The answer's message_id" },
    session_id: { type: "string", description: "The side chat it went to, if not the main chat" },
    after_seq: { type: "integer", description: "Same as job_id, as a number" },
    files: { type: "array", description: "Everything Muse made, each with its path, kind and image_id or video_id", items: { type: "object" } },
    note: { type: "string", description: "What to tell the person, e.g. why a file isn't shown" },
    not_attached: { type: "array", description: "Files Muse made that aren't shown here (path, kind, reason too_big or unavailable, bytes)", items: { type: "object" } },
  },
  required: ["status", "job_id"],
});

const READ_DEFS = [
  {
    name: "muse_status",
    description: "Check that your Muse agent is reachable: its id, how many chats it has, unread messages and who it is. Changes nothing.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "list_chats",
    description: "List your Muse chats: the main chat and side chats, with each one's session_id and title. Changes nothing.",
    inputSchema: {
      type: "object",
      properties: { include_archived: { type: "boolean", description: "Only if they asked for archived chats too" } },
    },
  },
  {
    name: "read_chat_history",
    description: "Read the latest messages in a Muse chat, oldest first, with any files Muse made. Changes nothing; doesn't mark them read.",
    inputSchema: { type: "object", properties: { session_id: chatId, limit: limit(100, 20) } },
  },
  {
    name: "search_messages",
    description: "Search your Muse messages for some words, across all chats or in one. Changes nothing.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", description: "The words to look for" }, session_id: chatId, limit: limit(50, 10) },
      required: ["query"],
    },
  },
  {
    name: "list_feed",
    description: "List the stories in your Muse feed, newest first, each with its unit_id. Changes nothing.",
    inputSchema: { type: "object", properties: { limit: limit(50, 10) } },
  },
  {
    name: "list_goals",
    description: "List the goals your Muse agent is working on, each with its goal_id and status. Changes nothing.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "get_goal",
    description: "Show one Muse goal in full, with its recent actions. Changes nothing.",
    inputSchema: {
      type: "object",
      properties: { goal_id: { type: "string", description: "The goal's goal_id, from list_goals" } },
      required: ["goal_id"],
    },
  },
  {
    name: "list_ideas",
    description: "List the idea cards your Muse agent suggested, each with its idea_id. Changes nothing.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "get_idea",
    description: "Show one Muse idea card in full. Changes nothing; doesn't act on it.",
    inputSchema: {
      type: "object",
      properties: { idea_id: { type: "string", description: "The idea's idea_id, from list_ideas" } },
      required: ["idea_id"],
    },
  },
  {
    name: "list_tasks",
    description: "List your Muse scheduled tasks (reminders, recurring jobs), each with its task_id and next run. Changes nothing.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "list_task_runs",
    description: "List recent runs of your Muse scheduled tasks, with how each went. Changes nothing.",
    inputSchema: {
      type: "object",
      properties: { task_id: { type: "string", description: "One task's task_id, from list_tasks. Leave out for all tasks." }, limit: limit(50, 10) },
    },
  },
  {
    name: "list_mail",
    description: "List the threads in your Muse Mail inbox, newest first, each with its thread_id. Changes nothing.",
    inputSchema: {
      type: "object",
      properties: { cursor: { type: "string", description: "The next_cursor from an earlier list_mail, only for the next page" } },
    },
  },
  {
    name: "read_mail_thread",
    description: "Read the messages in one Muse Mail thread. Changes nothing.",
    inputSchema: {
      type: "object",
      properties: { thread_id: { type: "string", description: "The thread's thread_id, from list_mail" } },
      required: ["thread_id"],
    },
  },
  {
    name: "list_activity",
    description: "List what your Muse agent did recently, day by day. Changes nothing.",
    inputSchema: { type: "object", properties: { limit: limit(100, 20) } },
  },
  {
    name: "list_connectors",
    description: "List the services your Muse agent can connect to (calendar, mail and others) and which are connected. Changes nothing.",
    inputSchema: {
      type: "object",
      properties: {
        connected_only: { type: "boolean", description: "Only if they asked for the connected ones" },
        search: { type: "string", description: "A word to filter by name, only if they named a service" },
      },
    },
  },
  {
    name: "list_spaces",
    description: "List your Muse Spaces (the apps and pages your agent built), each with its slug. Changes nothing.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "get_file",
    description: "Get a picture, video, sound or other file Muse made, by its path from read_chat_history. Changes nothing.",
    inputSchema: {
      type: "object",
      properties: { path: { type: "string", description: "The file's path, a sandbox://workspace/... address from read_chat_history" } },
      required: ["path"],
    },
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
        include_files: { type: "boolean", description: "Only if they want to see the pictures or videos themselves (default true)" },
      },
    },
    outputSchema: resultSchema(["image", "video"]),
  },
].map((t) => ({ ...t, annotations: READ }));

// Tools that change something. destructiveHint marks the ones that delete.
const WRITE = { readOnlyHint: false, destructiveHint: false };
const DELETE = { readOnlyHint: false, destructiveHint: true };
const prompt = (what) => ({ type: "string", description: what });
const source = (kind, idName) => ({ type: "string", description: `A ${kind} already in Muse: the ${idName} a make_ tool, get_reply or read_chat_history returned (a sandbox://workspace/... address). Leave out when the person attached one.` });
const upload = (what) => ({ type: "string", contentEncoding: "base64", description: `${what} from the phone, as base64 (a data: URL works too), at most 8 MB. Its contents decide the kind, not its name.` });
const fileName = { type: "string", description: "The file's name, e.g. \"beach.jpg\" (optional)" };
const waitSec = { type: "integer", minimum: 5, maximum: 220, description: "How long to wait for Muse, in seconds (default 120 for text, 220 for pictures and video)" };

// Marks for the Batiyao AI Engine on a computer: which kind of work the tool
// does. Phones ignore them. The inputs are the kind's own names; its
// aspect_ratio and duration_s are narrowed to what Muse is asked for.
const mark = (kind) => ({ "batiyao/kind": kind, "batiyao/model": "muse.ai/muse-agent", "batiyao/host": "external:muse.ai" });
const shape = (list) => ({ type: "string", enum: list, description: "The shape, only if they ask for one: 1:1 = square, 4:5 = slightly tall, 9:16 = tall, 16:9 = wide".replace(list.includes("4:5") ? "" : "1:1 = square, 4:5 = slightly tall, ", "") });
const seconds = { type: "integer", enum: [5], description: "5 = about 5 seconds long. Only if they ask for 5 seconds; put any other length in the prompt" };

const WRITE_DEFS = [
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
        wait_seconds: waitSec,
      },
      required: ["text"],
    },
    outputSchema: resultSchema([]),
    annotations: WRITE,
  },
  {
    name: "write_text",
    description: "Have Muse write text (a note, post, email, story or summary) from what you describe, and get the text back.",
    inputSchema: { type: "object", properties: { prompt: prompt("What to write, e.g. \"a short birthday note for my sister\""), session_id: chatId, wait_seconds: waitSec }, required: ["prompt"] },
    outputSchema: resultSchema([]),
    annotations: WRITE,
  },
  {
    name: "make_image",
    description: "Have Muse make a picture from a description, and get the picture back.",
    inputSchema: { type: "object", properties: { prompt: prompt("What the picture shows"), aspect_ratio: shape(["1:1", "4:5", "9:16", "16:9"]), session_id: chatId, wait_seconds: waitSec }, required: ["prompt"] },
    outputSchema: resultSchema(["image"]),
    annotations: WRITE,
    _meta: mark("image.generate"),
  },
  {
    name: "make_video",
    description: "Have Muse make a short video from a description, and get the video back (or a job_id to fetch it later).",
    inputSchema: { type: "object", properties: { prompt: prompt("What happens in the video"), duration_s: seconds, aspect_ratio: shape(["9:16", "16:9"]), session_id: chatId, wait_seconds: waitSec }, required: ["prompt"] },
    outputSchema: resultSchema(["video"]),
    annotations: WRITE,
    _meta: mark("video.generate"),
  },
  {
    name: "edit_image",
    description: "Send ONE picture (PNG, JPEG, WebP, GIF or HEIC, from the phone or already in Muse) and have Muse make a new picture from it, changed as you describe. The original stays. Give image or image_id.",
    inputSchema: { type: "object", properties: { image: upload("The picture"), image_id: source("picture", "image_id"), filename: fileName, prompt: prompt("How to change it"), session_id: chatId, wait_seconds: waitSec }, required: ["prompt"] },
    outputSchema: resultSchema(["image"]),
    annotations: WRITE,
    _meta: mark("image.edit"),
  },
  {
    name: "animate_image",
    description: "Send ONE picture (from the phone or already in Muse) and have Muse make a short video from it, moving as you describe. Give image or image_id.",
    inputSchema: { type: "object", properties: { image: upload("The picture"), image_id: source("picture", "image_id"), filename: fileName, prompt: prompt("What should move or happen"), duration_s: seconds, session_id: chatId, wait_seconds: waitSec } },
    outputSchema: resultSchema(["video"]),
    annotations: WRITE,
    _meta: mark("video.animate"),
  },
  {
    name: "image_from_video",
    description: "Send ONE video clip (MP4, MOV or WebM, from the phone or already in Muse) and have Muse make a picture from it: a still, a thumbnail or a poster, as you describe. Give video or video_id.",
    inputSchema: { type: "object", properties: { video: upload("The video clip"), video_id: source("video clip", "video_id"), filename: fileName, prompt: prompt("What picture to make from it, e.g. \"a poster from the best moment\""), session_id: chatId, wait_seconds: waitSec } },
    outputSchema: resultSchema(["image"]),
    annotations: WRITE,
  },
  {
    name: "start_chat",
    description: "Start a new Muse side chat, optionally with a title, and get its session_id.",
    inputSchema: { type: "object", properties: { title: { type: "string", description: "A title for the chat, only if they gave one" } } },
    annotations: WRITE,
  },
  {
    name: "rename_chat",
    description: "Rename a Muse side chat.",
    inputSchema: { type: "object", properties: { session_id: { type: "string", description: "The chat's session_id, from list_chats" }, title: { type: "string", description: "The new title" } }, required: ["session_id", "title"] },
    annotations: WRITE,
  },
  {
    name: "organize_chat",
    description: "Pin, unpin, archive or unarchive a Muse side chat. Deletes nothing.",
    inputSchema: {
      type: "object",
      properties: { session_id: { type: "string", description: "The chat's session_id, from list_chats" }, action: { type: "string", enum: ["pin", "unpin", "archive", "unarchive"], description: "What to do" } },
      required: ["session_id", "action"],
    },
    annotations: WRITE,
  },
  {
    name: "mark_chat_read",
    description: "Mark a Muse chat as read.",
    inputSchema: { type: "object", properties: { session_id: { type: "string", description: "The chat's session_id, from list_chats" } }, required: ["session_id"] },
    annotations: WRITE,
  },
  {
    name: "react_to_story",
    description: "Like, love or dislike a story in your Muse feed, which shapes what Muse shows you next.",
    inputSchema: {
      type: "object",
      properties: { unit_id: { type: "string", description: "The story's unit_id, from list_feed" }, reaction: { type: "string", enum: ["like", "love", "dislike"], description: "The reaction" } },
      required: ["unit_id", "reaction"],
    },
    annotations: WRITE,
  },
  {
    name: "act_on_idea",
    description: "Have your Muse agent act on one of its idea cards now. Muse starts work in your main chat.",
    inputSchema: { type: "object", properties: { idea_id: { type: "string", description: "The idea's idea_id, from list_ideas" } }, required: ["idea_id"] },
    annotations: WRITE,
  },
  {
    name: "run_task",
    description: "Run one of your Muse scheduled tasks now, outside its schedule.",
    inputSchema: { type: "object", properties: { task_id: { type: "string", description: "The task's task_id, from list_tasks" } }, required: ["task_id"] },
    annotations: WRITE,
  },
  {
    name: "pause_task",
    description: "Pause a recurring Muse scheduled task, so it stops running until resumed.",
    inputSchema: { type: "object", properties: { task_id: { type: "string", description: "The task's task_id, from list_tasks" } }, required: ["task_id"] },
    annotations: WRITE,
  },
  {
    name: "resume_task",
    description: "Resume a paused Muse scheduled task.",
    inputSchema: { type: "object", properties: { task_id: { type: "string", description: "The task's task_id, from list_tasks" } }, required: ["task_id"] },
    annotations: WRITE,
  },
  {
    name: "delete_task",
    description: "Delete a Muse scheduled task for good.",
    inputSchema: { type: "object", properties: { task_id: { type: "string", description: "The task's task_id, from list_tasks" } }, required: ["task_id"] },
    annotations: DELETE,
  },
  {
    name: "delete_chat",
    description: "Delete a Muse side chat and its messages for good.",
    inputSchema: { type: "object", properties: { session_id: { type: "string", description: "The chat's session_id, from list_chats" } }, required: ["session_id"] },
    annotations: DELETE,
  },
  {
    name: "delete_message",
    description: "Delete one of your messages to Muse and Muse's reply to it, for good.",
    inputSchema: {
      type: "object",
      properties: { message_id: { type: "string", description: "The message's message_id, from read_chat_history" }, session_id: chatId },
      required: ["message_id"],
    },
    annotations: DELETE,
  },
];

export const TOOL_DEFS = [...READ_DEFS, ...WRITE_DEFS];
