# Privacy: Muse agent plugin for Batiyao

This plugin runs only on your phone, inside Batiyao, while you have it
switched on. It has no server of its own and its author receives nothing.

**What it's given.** Your muse.ai session cookie, which you paste into its
setting. Batiyao keeps it in the phone's secure storage. It is sent only to
`https://muse.ai`, to sign you in.

**Where it connects, and why.**

- `https://muse.ai`: signs you in with your cookie, finds your Muse agent,
  and gets short-lived tokens for the connection below. muse.ai may send back
  a refreshed cookie, which the plugin uses in memory.
- `wss://hatch.metaaivm.com`: muse.ai's gateway to your own agent. Through
  an encrypted connection it reads what you ask for: chats, messages, feed,
  goals, ideas, tasks, mail, activity, connectors, Spaces and files. What you
  ask, such as search words, is sent there only to answer that request.

It connects nowhere else.

**What it keeps.** Nothing on the phone: no storage, no logs of your
messages. While it's switched on it holds your sign-in tokens and the open
connection in memory; both go when it's switched off or Batiyao closes.
Answers go to Batiyao AI on your phone, which shows them to you.

**muse.ai.** muse.ai's own privacy policy and terms apply to your account and
to these requests. This plugin is unofficial and not made by muse.ai.

**Children.** Rated 13+.

Questions: open an issue at https://github.com/abhinavasr/batiyao-muse-plugin/issues
