# Muse agent: a Batiyao AI plugin (unofficial)

Lets Batiyao AI use your personal [muse.ai](https://muse.ai)
agent: chat with Muse; have it write text and make pictures and videos (also
new pictures and videos from ones it has); and read or manage your chats,
feed, goals, ideas, scheduled tasks, Muse Mail, activity, connectors and Spaces.

It follows [Batiyao AI plugin spec 1.3](https://developer.batiyao.com/ai-plugins)
and is a JavaScript port of [muse-cli](https://github.com/nikships/muse-cli)'s
gateway client. It is not made by or affiliated with muse.ai. Before you
switch it on, Batiyao shows every tool, marked read-only, changes things, or
deletes; the three `delete_` tools are the only ones that delete.

## Add it in Batiyao

1. In Batiyao, open **Connectors** and add:

   ```
   https://github.com/abhinavasr/batiyao-muse-plugin
   ```

2. Before switching it on, paste your muse.ai session cookie into its
   **muse.ai session cookie** setting (see below).
3. Needs a Batiyao with AI plugin spec 1.3 (for the 1.1-only app, use
   release v0.3.4). Switch it on and ask Batiyao AI, for example "ask Muse to plan my
   weekend", "make a Muse picture of a lighthouse at dusk", or "what's in my
   Muse feed today?".

### Getting your session cookie

muse.ai has no API keys or sign-in for other apps, so the plugin signs in the
way muse-cli does: with the `hatch_sess` cookie from a browser where you're
signed in to muse.ai. You need a computer for this; see
[On a phone](#on-a-phone) for why.

**Chrome, Edge, Brave or Arc**

1. Sign in at https://muse.ai.
2. Open the developer tools: F12, or Cmd+Option+I on a Mac.
3. Open the **Application** tab, then **Storage → Cookies →
   `https://muse.ai`** in the left column.
4. Click the `hatch_sess` row and copy its **Value** (double-click the value
   cell, then copy).

**Firefox**

1. Sign in at https://muse.ai.
2. Open the developer tools: F12, or Cmd+Option+I on a Mac.
3. Open the **Storage** tab, then **Cookies → `https://muse.ai`**.
4. Click the `hatch_sess` row and copy its **Value**.

**Safari on a Mac**

1. Turn on **Safari → Settings → Advanced → Show features for web
   developers**.
2. Sign in at https://muse.ai, then **Develop → Show Web Inspector**.
3. Open the **Storage** tab, then **Cookies → muse.ai**, and copy the value
   of `hatch_sess`.

**Already use muse-cli?** Run `muse-cli auth export`. It saves your login to
`~/.config/muse-cli/cookies.txt`, and the setting takes that whole file as
pasted text.

**Then, on your phone:**

1. Get the value to your phone in a way only you can read, such as a note to
   yourself or your password manager. Don't send it in a chat or by email.
2. In Batiyao, open **Connectors → Muse agent (unofficial)**.
3. Paste it into **muse.ai session cookie (hatch_sess)**. The value alone is
   enough; `hatch_sess=…`, a whole cookie line (`hatch_sess=…; other=…`), a
   JSON object of cookies, or a cookie jar file all work too.
4. Delete the copy you made in step 1.

#### On a phone

Mobile Safari and Chrome have no developer tools: on iPhone, reading cookies
needs a Mac connected for Safari's Web Inspector. `hatch_sess` is an HttpOnly
cookie, so no bookmarklet or script on the page can read it either. Batiyao
doesn't open sign-in pages for plugins, so there is no in-app sign-in.

#### Keep it safe

- **It is a full login.** Anyone with the cookie can use your muse.ai
  account. Treat it like a password.
- Batiyao keeps it in the phone's secure storage, never shows it again, and
  sends it only to `https://muse.ai`.
- **It expires.** When muse.ai signs you out, the tools say so: copy a fresh
  cookie the same way. If muse.ai refreshes it, the plugin keeps the new
  one in Batiyao's secure storage and uses that; pasting a new cookie
  replaces it.
- **To cut off access**, remove the plugin or clear the setting in Batiyao,
  and sign out of muse.ai in the browser you copied it from, which should
  end that session (this plugin can't confirm muse.ai does).

## Tools

**Make things** (each sends Muse a message and waits for the result):

| Tool | What comes back |
| --- | --- |
| `send_message` | Muse's reply to anything you say |
| `write_text` | Text Muse writes from your description |
| `make_image` | A picture from a description |
| `make_video` | A short video from a description |
| `edit_image` | A new picture from yours, changed as you describe |
| `animate_image` | A short video from your picture |
| `image_from_video` | A picture (a still, a poster) from your video |
| `get_reply` | What Muse sent after an earlier message, for a slow job |

Small pictures and sounds come back inline. Videos and anything bigger are
handed to Batiyao as files of their own (spec 1.3), streamed from Muse piece
by piece: you can play, save and share them as with any
video Batiyao makes. Batiyao lets a plugin receive 50 MB in one call, so about
46 MB of files fit in one answer; anything bigger stays in Muse, and the
answer says so. On a Batiyao without spec 1.3, files over 11 MB aren't
shown, and the answer says so. Muse can take a
few minutes for a video: the tools keep the call alive with progress updates
for up to 220 seconds, and if Muse still isn't done they return a
`job_id` for `get_reply` to collect it later.

**Your own pictures and videos.** `edit_image`, `animate_image` and
`image_from_video` take a picture or video clip from your phone, and
`send_message` can carry one picture, video clip, audio clip or document.
Batiyao sends it to the tool (at most 8 MB), and the plugin attaches it to
the message the way muse.ai's web app does: inline in the message, so
nothing is stored first. Each also takes a file already in Muse instead, by
its id: `image_id`, `video_id` or `file_id`, the `sandbox://workspace/...`
address that `make_image`, `make_video` and `get_reply` return under those
names, so one step's picture goes straight into the next (make a picture,
then animate it). If both arrive, the attached file is used.

**Read** (change nothing):

| Tool | What it does |
| --- | --- |
| `muse_status` | Checks the agent is reachable: id, chat count, unread, identity |
| `list_chats` | Main chat and side chats, with each `session_id` |
| `read_chat_history` | Latest messages in a chat, with files Muse made |
| `search_messages` | Searches messages across chats or in one |
| `list_feed` | Stories in your feed |
| `list_goals`, `get_goal` | Goals, and one goal with its recent actions |
| `list_ideas`, `get_idea` | Idea cards, and one in full |
| `list_tasks`, `list_task_runs` | Scheduled tasks and their recent runs |
| `list_mail`, `read_mail_thread` | Muse Mail threads, and one thread's messages |
| `list_activity` | What the agent did recently |
| `list_connectors` | Services the agent can connect to |
| `list_spaces` | Spaces the agent built |
| `get_file` | A picture, video, sound or file Muse made, by its path |

**Manage:**

| Tool | What it does |
| --- | --- |
| `start_chat`, `rename_chat` | Start a side chat (optionally titled), or rename one |
| `organize_chat` | Pin, unpin, archive or unarchive a side chat |
| `mark_chat_read` | Mark a chat as read |
| `react_to_story` | Like, love or dislike a feed story |
| `act_on_idea` | Have Muse act on an idea card now |
| `run_task`, `pause_task`, `resume_task` | Run a scheduled task now, pause or resume it |
| `delete_task`, `delete_chat`, `delete_message` | Delete a task, a side chat, or a message and its reply, for good |

Features muse.ai hasn't turned on for your account (Muse Mail, for one)
answer with an error that says so.

## On a computer

The same address works in the Batiyao AI Engine (0.28.0 or later):

```
batiyao-engine add plugin https://github.com/abhinavasr/batiyao-muse-plugin
```

The engine offers four of its tools: `make_image` (image.generate),
`edit_image` (image.edit), `make_video` (video.generate) and `animate_image`
(video.animate), as the model `muse.ai/muse-agent`. The others are for the phone.

- **Think before you share them.** If you share these tools in the engine,
  other people's words and pictures go to your personal Muse agent, in your
  main chat. It can see your mail and connected services and can act for you,
  and a stranger's prompt could ask it to. Kept to yourself, nobody else can
  use them.
- **Muse is asked, not told.** It is asked for the shape and for 5-second
  videos in words, so a result can differ from what the engine expects, and
  the request then fails. Run `batiyao-engine selftest plugin-muse-agent`
  first: it makes real pictures and videos in your account.
- A request fails if Muse needs more than about 4 minutes. The result is
  still in your Muse chat.

## How it works

```
Batiyao AI ──MCP──> plugin ──https──> muse.ai             sign-in: session, access token, hatch token
                           ──wss────> hatch.metaaivm.com  Noise_XX_25519_AESGCM_SHA256 tunnel to your agent's VM,
                                                          protobuf-framed requests (the 457 routes in src/routes.json)
```

| File | What |
| --- | --- |
| `src/plugin.js` | Entry point: MCP over `batiyao.plugin.serve` |
| `src/gateway.js` | Sign-in, the tunnel with retries and wake-up, request/response streams |
| `src/noise.js` | Noise XX initiator on `@noble/curves`, `@noble/ciphers`, `@noble/hashes` |
| `src/proto.js` | The handful of protobuf messages, encoded by hand (no `eval`) |
| `src/tool-defs.js`, `src/tools.js` | Tool definitions and what each one calls |
| `src/chat.js` | Sending to Muse and waiting for its reply and files, with progress |
| `src/format.js` | Shaping answers into rows; file type and base64 helpers |
| `src/routes.json` | muse-cli's gateway route table |
| `dist/plugin.js` | The bundle Batiyao runs (`npm run build`) |
| `icon.png` | The logo (required: a square PNG, 256 to 1024 px); drawn by `scripts/icon.py` |

The protocol was worked out from muse.ai's web app by muse-cli and is
unofficial and unversioned: it can change without notice, and the plugin can
break until it's updated. See muse-cli's
[PROTOCOL.md](https://github.com/nikships/muse-cli/blob/main/docs/PROTOCOL.md).

## Develop

Needs Node.js 22 or later.

```
npm install
npm run build      # writes dist/plugin.js and the tool list in batiyao-plugin.json
npm test           # offline: a fake muse.ai and gateway that speaks real Noise,
                   # plus every manifest rule in spec 1.1
```

Try it against the real muse.ai with Batiyao's simulator:

```
BATIYAO_PLUGIN_CONFIG='{"session":"hatch_sess=…"}' node tools/simulate.mjs . list_chats '{}'
```

`dist/plugin.js` is committed, because Batiyao runs the files at a commit
and doesn't build anything. CI checks it matches the source. Batiyao loads
the latest GitHub release, so tag a release only on a commit whose CI passed.

## Privacy

See [PRIVACY.md](PRIVACY.md).

## Licence

MIT. Includes code ported from muse-cli (MIT, Nik Ships) and Batiyao's
`tools/simulate.mjs` (MIT, Batiyao).
