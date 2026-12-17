# Muse agent: a Batiyao AI plugin (unofficial)

Lets Batiyao AI on your phone read your personal [muse.ai](https://muse.ai)
agent: your chats and messages, feed, goals, ideas, scheduled tasks, Muse
Mail, activity, connectors, Spaces, and the pictures and files Muse made.

It follows [Batiyao AI plugin spec 1.1](https://developer.batiyao.com/ai-plugins)
and is a JavaScript port of [muse-cli](https://github.com/nikships/muse-cli)'s
gateway client. It is not made by or affiliated with muse.ai. Version 0.1 is
**read-only**: no tool sends, changes or deletes anything.

## Add it in Batiyao

1. In Batiyao, open **Connectors** and add:

   ```
   https://github.com/abhinavasr/batiyao-muse-plugin
   ```

2. Before switching it on, paste your muse.ai session cookie into its
   **muse.ai session cookie** setting (see below).
3. Switch it on and ask Batiyao AI about your Muse agent, for example
   "what's in my Muse feed today?" or "read my last Muse chat".

### Getting your session cookie

muse.ai has no API keys, so the plugin signs in the way muse-cli does: with
the `hatch_sess` cookie from a browser where you're signed in to muse.ai.

1. On a computer, sign in at https://muse.ai.
2. Open the developer tools (F12) → **Application** (Chrome) or **Storage**
   (Firefox) → **Cookies** → `https://muse.ai`.
3. Copy the value of `hatch_sess` and paste it into the setting.

The setting also takes a whole cookie line (`hatch_sess=…; other=…`), a JSON
object of cookies, or a Netscape cookie jar such as muse-cli's
`~/.config/muse-cli/cookies.txt`. Batiyao keeps it in the phone's secure
storage and sends it only to `https://muse.ai`. The cookie gives full access
to your muse.ai account, so treat it like a password. When muse.ai signs you
out, the tools say so; paste a fresh cookie.

## Tools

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

Features muse.ai hasn't turned on for your account (Muse Mail, for one)
answer with an error that says so.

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
| `src/routes.json` | muse-cli's gateway route table |
| `dist/plugin.js` | The bundle Batiyao runs (`npm run build`) |

The protocol was worked out from muse.ai's web app by muse-cli and is
unofficial and unversioned: it can change without notice, and the plugin can
break until it's updated. See muse-cli's
[PROTOCOL.md](https://github.com/nikships/muse-cli/blob/main/docs/PROTOCOL.md).

## Develop

Needs Node.js 22 or later.

```
npm install
npm run build      # writes dist/plugin.js and the tool list in batiyao-plugin.json
npm test           # offline: a fake muse.ai and gateway that speaks real Noise
```

Try it against the real muse.ai with Batiyao's simulator:

```
BATIYAO_PLUGIN_CONFIG='{"session":"hatch_sess=…"}' node tools/simulate.mjs . list_chats '{}'
```

`dist/plugin.js` is committed, because Batiyao runs the files at a commit
and doesn't build anything. CI checks it matches the source.

## Privacy

See [PRIVACY.md](PRIVACY.md).

## Licence

MIT. Includes code ported from muse-cli (MIT, Nik Ships) and Batiyao's
`tools/simulate.mjs` (MIT, Batiyao).
