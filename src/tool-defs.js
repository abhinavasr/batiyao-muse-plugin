// Every tool, exactly as tools/list returns it. scripts/manifest.mjs copies
// this list into batiyao-plugin.json, so the two never drift apart.
const READ = { readOnlyHint: true, destructiveHint: false };
const limit = (max, dflt) => ({ type: "integer", minimum: 1, maximum: max, description: `How many to return, 1 to ${max} (default ${dflt})` });
const chatId = { type: "string", description: "A side chat's session_id, from list_chats. Leave out for the main chat." };

export const TOOL_DEFS = [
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
].map((t) => ({ ...t, annotations: READ }));
