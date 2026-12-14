<div align="center">

# @idaria/channel-teams

### Microsoft Teams as a first-class channel for idaria's agents — Bot Framework adapter, Adaptive Cards, roster resolution, signed attachment proxy.

A **Microsoft Teams** channel plugin for [idaria](https://github.com/byte5ai/idaria).
It implements [`@idaria/channel-sdk`](https://github.com/byte5ai/idaria)'s
`ChannelPlugin` contract: CloudAdapter inbound/reply, Adaptive-Card rendering,
roster + @mention resolution, HMAC-signed attachment persistence, and the
`/api/messages` + `/attachments` HTTP routes.

[![License: MIT](https://img.shields.io/badge/License-MIT-black.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/built%20with-TypeScript-3178C6.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

[**idaria**](https://github.com/byte5ai/idaria) · [**M365 integration**](https://github.com/byte5ai/idaria-m365-connector) · [**Website**](https://idaria.ai) · [**Setup**](#setup-one-time)

</div>

---

## How it works

| Concern | Implementation |
|---|---|
| Transport | Microsoft Bot Framework `CloudAdapter`, inbound `/api/messages` + reply |
| Rendering | Adaptive Cards: minimal answer cards (text, discreet AI chip when the kernel asks for it, a line when a consulted colleague could not answer (its answer is its own message), one collapsed "Details" element), `system` notices under their own heading, approve/reject cards, decision and choice cards. Every decoration is declared in the channel SDK's decoration registry; buttons exist only for options the agent proposes, decisions, sign-in and polls |
| Roster | Mention + roster resolution (`teamsRoster.ts`, `teamsMentions.ts`) |
| Attachments | HMAC-signed proxy at `/attachments/<key>`, persisted via `teamsAttachmentStore.ts` |
| Turn hand-over | Every user turn is handed to the kernel's agent runtime: per turn the `channelResolver` decides `bound` (an agent answers) or `reject` (the management layer answers with a `system` notice; there is no fallback agent). The channel only passes text through |
| Addressing | An agent is addressed through its own bot. `/agent <name>` (select), `/agent` (clear the selection) and `/agents` (list) are plain text the kernel's management layer carries out and answers as `system`; the channel hands over the whole message, in a group chat too (no `[Name]:` attribution in front of a command) |
| Selection key | `/agent` is stored per sender and the narrowest key of the turn: the chat (a channel thread is its own chat), not the bot-wide catch-all binding; on an agent's own bot (exclusive) the bot's key is the only key |
| Ballots | A card or poll Teams does not show natively (kinds it does not declare, more than 5 questions) is posted by the KERNEL as numbered text, and a matching typed reply becomes the typed `card_answer` (kernel #2086); this plugin renders and parses no ballot itself. It reports the Teams activity id of a sent text as `messageId`, sets `replyToMessageId` only for a message the person really answered (a quoted reply, not the root every message of a channel thread carries) and `addressedToBot` for a mention |
| Typed replies | For an addressed message (mention, the bot's own 1:1) that would start a turn, Teams reports it with `reportChatMessage` first and waits at most 1.5 s: if the kernel consumed it as the typed answer to an open question, no turn starts (no acknowledgement, no agent reply); a timeout, a failure or a kernel without the method lets the turn run as before |
| Data | `SemanticAnswer.data` (spec §5.13, kernel #2085) is drawn as native tables (at most 50 rows each, then a "weitere Zeilen" line) next to `textWithoutData`; an answer without the fields renders from `text` as before |
| Sender | The routing principal is `user:<email>` once Graph verified the address, else `user:teams-aad:<id>`. `TurnOrigin.principal` stays the Entra object id on purpose: the moderation engine matches participants by it, and `turnPrincipal` would prefer it over the address |
| Pace | Typing from the start; ONE acknowledgement after 8 s under the answering agent's speaker (its own bot, or with a name line where one bot serves several agents) |
| Events | Emits `teams.message.posted` / `teams.mention` on the deny-by-default event catalog |
| Shared credentials | Reuses the Azure AD app registration owned by [`@idaria/integration-microsoft365`](https://github.com/byte5ai/idaria-m365-connector) — install that first |

This channel is a pure consumer of the agent runtime's `chatAgent` service
and optionally the `microsoft365.graph` service (for attachment downloads and
roster lookups); it doesn't publish services of its own.

## Setup (one time)

Teams runs as an Azure Bot reusing the **same Azure AD app** as the Microsoft
365 integration — install [`@idaria/integration-microsoft365`](https://github.com/byte5ai/idaria-m365-connector)
first.

1. [Azure Portal](https://portal.azure.com) → create an **Azure Bot** resource, using the existing app registration (same Microsoft App ID).
2. **Configuration → Messaging endpoint**: `<your-public-base-url>/api/teams/messages`.
3. **Channels** → enable **Microsoft Teams**.
4. Upload the Teams app package (manifest.json + icons as a ZIP) under **Apps → Manage your apps → Upload a custom app**.

Optional knobs (all have safe defaults): OAuth connection name for calendar
SSO (OBO flow), notify-team AAD groupId for bell notifications, attachment
key prefix, notification topic URL, dashboard directory label. See
[`manifest.yaml`](manifest.yaml) for the full field list.

### Optional: resolved names + members on the channels dashboard

The channels dashboard shows raw conversation ids (`28:<app-id>`,
`19:…@thread.skype`) until Graph can resolve them. To get group-chat
topics, member display names, and the tenant org name on the catch-all
row, grant the instance's app registration (`microsoft_app_id`, the app of the
Microsoft 365 integration, not an agent's bot) these **application permissions** (admin
consent required): `Chat.Read.All`, `ChatMember.Read.All`,
`TeamMember.Read.All`, `Organization.Read.All`; plus `User.Read.All` for the
**people directory** (Conductor resolves "Eskalation an Teresita Biel" to her
address via Graph `/users` — without it that lookup reports *not configured*
and the Conductor picker keeps its free-text address field). Without them the plugin
degrades silently to the Bot-Framework-derived labels (one log line per
failure class explains what is missing). Resolution is cached (10 min
TTL) and never blocks the dashboard render.

### Optional: moderators (all messages of a chat)

A moderator's bot receives every message of a chat it moderates, not only
the ones that mention it. Before it starts it checks three things and says
which one is missing:

1. Its Teams app is installed in the chat.
2. The chat granted the resource-specific permission `ChatMessage.Read.Chat`
   to that app. The grant belongs to the install: an install made from an
   older package does not gain it by itself and has to be upgraded (Graph
   `installedApps/{id}/upgrade` with the full consented set).
3. The bot holds a conversation reference for the chat and its last post
   there did not fail.

The check reads Graph with the **instance's** app registration (the one of the
Microsoft 365 integration), which needs
`TeamsAppInstallation.ReadWriteForChat.All` and
`TeamsAppInstallation.ReadWriteAndConsentForChat.All` (channels of a Teams team: the
`…ForTeam.All` counterparts). The per-agent bot registrations need no Graph
permission.

A moderator acknowledges a contribution with a thumbs-up instead of an echo.
The reaction is set by the moderator's own bot through the Bot Connector
([agent reactions](https://learn.microsoft.com/en-us/microsoftteams/platform/agents-in-teams/agent-reactions))
and needs no additional permission, RSC grant or outbound host: the bot's own
token and the declared Bot Connector hosts (`smba.trafficmanager.net`,
`*.botframework.com`) suffice. Teams allows two reaction changes per second per
bot; a rate-limited reaction is retried and otherwise reported, never posted as
text.

Private reminders are sent by the moderator's own bot. A person who never
installed that bot's app, or blocked it, gets none; the group then gets a
neutral reminder. See [`docs/teams-meeting-apis.md`](./docs/teams-meeting-apis.md)
for the evidence behind each behaviour and for meetings, and
[`docs/facilitator-live-verification.md`](./docs/facilitator-live-verification.md)
for the owner steps M1 to M6 that are still open.

### An agent's team comes along

When one of the bots is added to a Teams team or a chat, the `bot_added` event tells
the kernel which bot it was (`botChannelKey`) and, in a Teams team, which one
(`scopeId`, its group id). A kernel with agent teams (idaria ADR 0384,
ADR 0386) installs the Teams apps of that agent's team members into the same
Teams team or chat, for members available to the person who added the bot. The
kernel does this with its own Teams provisioning, which needs
`TeamsAppInstallation.ReadWriteForTeam.All` (for a chat the `ForChat`
equivalent) on the Microsoft 365 integration's app registration. This plugin
installs nothing for it and needs no permission of its own for it. The earlier
`teams_agent_apps` auto-invite is gone.

## Build, typecheck & test

```bash
npm install
npm run typecheck   # tsc --noEmit
npm run build        # tsc
npm test             # esbuild-transpile tests/ → node --test
```

`npm ci` is the whole setup: the SDK packages `@idaria/plugin-api`,
`@idaria/channel-sdk` and `@idaria/plugin-ui-helpers` come from npm at the exact
versions in `devDependencies` (ADR 0405 in byte5ai/idaria). No kernel checkout and
no other plugin's checkout is needed. At runtime the idaria host provides them
(they stay `peerDependencies`), so the version in `devDependencies` is the one
the plugin is compiled and tested against, and `compat.core` in
`manifest.yaml` promises hosts from exactly that plugin-api version on;
`npm run package` refuses to build the ZIP when the two differ.

The Microsoft 365 integration (`@idaria/integration-microsoft365`) is a plugin,
not an SDK package. This plugin reads its service `microsoft365.graph` at
runtime and declares the few members it calls in
[`src/microsoft365Types.ts`](src/microsoft365Types.ts), copied from the
integration's source.

Some tests compare a copied piece of kernel code with the kernel's source when
a kernel checkout sits next to this repository (`../idaria` or `../odoo-bot`,
kernel in `kernel/`); without one they
pass on the copy as written.

## Manifest

See [`manifest.yaml`](manifest.yaml) for the full plugin manifest (event
capabilities, setup fields, permissions, network declarations).

### Person data (idaria ADR 0426)

`permissions.sql.tables` lists the tables this plugin owns and what an idaria
user purge does with one person's rows in them; the kernel stores the list
when the plugin activates and runs it itself, also after an uninstall.

| Table | Person key | Purge |
|---|---|---|
| `plg_idaria_channel_teams_migrations` (migration ledger) | none | nothing |
| `teams_meeting_states` | none (meeting ref and flags) | nothing |
| `teams_question_cards` | not declared: assignment cards list participants (AAD object id, display name) at `card.questions[].candidates[]`, two array levels, which a declaration cannot address | named to the administrator as not reachable; rows go 14 days after the close (60 without one) |
| `teams_observed_conversations` | not declared: display names, no matchable id | named to the administrator as not reachable; rows go 180 days after the last message |

`teams_attachments` and `teams_chat_refs` are kernel tables; the kernel
declares them itself. The plugin owns no memory tree, so it declares no
`memory.person_paths`. `tests/personDataDeclaration.test.ts` validates the
declaration with the kernel's parser.

## License

MIT © byte5 GmbH — see [LICENSE](LICENSE).
