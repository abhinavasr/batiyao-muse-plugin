# Privacy: Muse agent plugin for Batiyao

This plugin runs only on your own device, inside Batiyao (or the Batiyao AI
Engine, if you add it on a computer), while you have it switched on. It has no server of its own and its author receives nothing.

**What it's given.** Your muse.ai session cookie, which you paste into its
setting. Batiyao keeps it in the phone's secure storage. It is sent only to
`https://muse.ai`, to sign you in.

**Where it connects, and why.**

- `https://muse.ai`: signs you in with your cookie, finds your Muse agent,
  and gets short-lived tokens for the connection below. muse.ai may send back
  a refreshed cookie, which the plugin keeps (see below) and sends only to
  muse.ai.
- `wss://hatch.metaaivm.com`: muse.ai's gateway to your own agent. Through
  an encrypted connection it reads and does what you ask: it sends your
  messages and requests (for text, pictures and videos), and any picture,
  video or file you choose to send with them, to Muse, reads chats,
  feed, goals, ideas, tasks, mail, activity, connectors, Spaces and files, and
  makes the changes you ask for (such as pausing a task or deleting a chat).
  What you ask is sent there only to do that request.

It connects nowhere else.

**If you share it from a computer.** The Batiyao AI Engine can offer the
plugin's picture and video tools to other people if you choose to share them.
Their prompts and pictures then go to your Muse agent and stay in your
muse.ai account, and what Muse makes goes back to them.

**What it keeps.** On your device, in Batiyao's secure storage for this
plugin: one random device id that Muse's chat expects with each message (as
muse-cli keeps one), and, if muse.ai refreshed your session cookie, the
refreshed one, so you stay signed in. Batiyao wipes both when you remove the
plugin or sign out. No messages, files or logs of them. While it's switched on it holds your sign-in tokens and the open
connection in memory; both go when it's switched off or Batiyao closes.
Answers, pictures and videos go to Batiyao AI on your phone, which shows
them to you; bigger files (videos) are handed to Batiyao as files it keeps
on your phone, like any video it makes. Everything you ask Muse to make is also kept in your muse.ai
account, as when you use the Muse app.

**muse.ai.** muse.ai's own privacy policy and terms apply to your account and
to these requests. This plugin is unofficial and not made by muse.ai.

**Children.** Rated 13+.

Questions: open an issue at https://github.com/abhinavasr/batiyao-muse-plugin/issues
