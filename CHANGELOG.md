# Changelog

## 0.59.0

- **Breaking: the code names of the kernel's glossary (byte5ai/idaria#2978, `@idaria/plugin-api` 2.4.0, `@idaria/channel-sdk` 0.6.2, `@idaria/plugin-ui-helpers` 0.2.2).** The kernel renamed its code names as a hard cut; this plugin follows. `compat.core` is `>=2.4.0 <3.0`: this version does not run on a 1.x kernel, and no earlier version runs on a 2.x kernel. What changed:
  - SDK names: chat instead of conversation (`ChatSendProvider`, `registerChatSendProvider`, `ChatRosterProvider`, `ChatRosterMember`, `ChatMessageEvent`, `ChatMembershipEvent`, `emitChatMessage`, `reportChatMessage`, `emitChatEvent`, `chatDelivery`, `sendToChat`, `InMemoryChatHistoryStore`, `unsharedChatScope`), the fields `chatId`, `chatType`, `channelChatId` and `chatRef` on events, turn origins, rosters, routine turns and targeted sends, the turn scope `{ kind: 'chat', chatId }`, `FactCheckBadge`, `pendingClarifyingQuestion`, `aiDisclosure.adminNote`, the card value `candidates: 'chat_members'`, the outcome `unsupported_chat`, the AI disclosure mode `per_chat` and the decoration id `moderation_poll`.
  - Kernel tables this plugin writes: `teams_chat_refs` with the column `chat_id` (was `teams_conversation_refs.conversation_id`) and `teams_attachments.chat_id`. The kernel's own migration renames them and keeps the rows; the stored `ref` (a Bot Framework conversation reference) is unchanged.
  - This plugin's exports: `TeamsChatMessages`, `TeamsChatMessageSink`, `createTeamsChatSendAdapter`, `NativeModeratorCoreApi`, `ModeratorDeliveryOutcome`, `TEAMS_DECORATION_IDS.moderationPoll`, the helpers in `teamsChatIds.ts` (`bareChatId` and the others, was `…ConversationId`), and `chatId` wherever an option or result carried the kernel's chat id as `conversationId`.
  - Kept: every Bot Framework and Graph name (`activity.conversation`, `conversation.id`, `conversationType` with `personal`/`groupChat`/`channel`, `ConversationReference`, `TeamsConversationReferenceCache`, `conversationUpdate`, `/v3/conversations`); this plugin's own tables and columns as migrations 0001 to 0003 created them (`teams_question_cards.conversation_id`, `teams_meeting_states.conversation_id`, `teams_observed_conversations` with `conversation_id` and `conversation`), so no migration is added and no row moves; the action types inside posted cards (`facilitation.poll`, `facilitation.card` and their `.view`/`.change`/`.answer` forms), so cards posted before the update still answer; `not_a_holder`, `ask_user_choice`, `no_identity`.
  - Stored data: a question card stored before the update with `candidates: "conversation_members"` is read as `chat_members` (`withCurrentCardNames`); the row is not rewritten.
  - `package-lock.json` still names older SDK packages because 2.4.0 is not on npm yet; it is refreshed when the kernel release publishes them.

- **Texts use the words of the binding glossary** (`docs/terminology.md` in byte5ai/idaria, 2026-12-08). README, the setup guide and field texts in `manifest.yaml`, the docs under `docs/`, code comments and test titles now say administrator (was operator), moderator and moderation (was facilitator, facilitation), kernel (was middleware, core), instance (was deployment), model (was LLM), agent runtime (was orchestrator), Microsoft 365 integration (was connector) and "Teams team" / „Teams-Team“ for a team inside Microsoft Teams. Texts people read changed with them: the setup field `teams_bots` is labelled „Teams-Bots (JSON)“ (was „Teams-Kanalidentitäten (Bots, JSON)“); a question card clicked in the wrong chat answers "does not belong to this chat" / „gehört nicht in diesen Chat“ (was conversation / Unterhaltung); the MCP connect dialog says "contact your administrator" / „wende dich an deinen Administrator“; roster and readiness messages say "this chat" (was "this conversation"), so `statusDetail` of `roster_read_failed` and `roster_turn_failed` reads differently; the attachment skip reason reads "integration has no channel message lookup"; the upload hint for the model says „Nutzer“ and „Kernel“. Manifest keys, the Bot Framework terms (`conversation.id`, conversation reference) and this plugin's own table and column names are unchanged, as is `docs/meeting-audio-spikes.md`; the code names changed with the kernel (first entry). Log lines now say "native moderators" (was "native facilitators") and "skipping the channels-page contribution" (was "skipping /operator/channels contribution"), and texts and comments name the kernel's channels page in idaria Admin instead of `/operator/channels`. The tests that compare copied kernel code with a kernel checkout next to this repository look for it in `kernel/` of `../idaria` or `../odoo-bot` (was `../odoo-bot/middleware/`). The web interface for administrators is called "idaria Admin" in these texts (was "admin UI", "web UI", "web-ui").

- Changed: a turn whose Teams client sends no `localTimezone` no longer states `Europe/Berlin` as the person's zone. It states none, so the kernel reads the turn's clock in the instance zone (`PROACTIVE_TIMEZONE`), the same zone the routines and triggers the turn creates run in (byte5ai/idaria#3204). A reported `localTimezone` is still passed on. No new `compat.core` floor; update together with the idaria core release that carries byte5ai/idaria#3204: an older kernel reads such a turn's clock in its built-in `Europe/Berlin` while the routines it creates use `PROACTIVE_TIMEZONE`.
- Changed: the times on a question card (open until, sent, closed on) are no longer written in `Europe/Berlin`. The card carries Teams' Adaptive Card date and time functions (`{{DATE(…, SHORT)}} {{TIME(…)}}`), which Teams fills in on the reader's device, in the reader's zone and date format. A question card from the kernel names no zone, so a fixed one was wrong for every reader elsewhere.
- The chat history keeps the agent that gave each answer and passes it on as `priorTurns[].speaker` (`@idaria/channel-sdk` 0.6.0 and later). One history serves every agent of a chat, so after `/agent` or a turn of another agent the agent answering no longer takes the earlier answers for its own.

## 0.58.0 (ships with the idaria core release that publishes `@idaria/plugin-api` 1.139.0)

- **Approvals in the chat go through `conductorAwaitResolver@2`** (idaria ADR 0446, version 0.58.0). A click on an approve/reject card names the Teams user who clicked (`teams-aad`, the Entra object id; a click without one is answered `not_a_holder` without asking the kernel); the kernel resolves the person through its directory or an operator's account link and checks them against the await's holders. The channel no longer looks up the person's e-mail address for it (that lookup stays for the Conductor binding of a turn). A Teams user the kernel cannot match to a person gets `not_a_holder`, now worded as "not listed as an approver, or idaria cannot match your Teams account to a person yet"; the answer can still be given in the admin UI. The kernel release that brings `@2` no longer answers the first major: this version and that kernel ship as one package. On an older kernel a card click answers that the Conductor is not available.
- **The caller-bound service contracts of the SDK** (idaria ADR 0446). `channelDirectoryRegistry@1` (`ChannelDirectoryRegistry` of `@idaria/channel-sdk`) and `uiRouteCatalog@1` (`UiRouteCatalogReader` of `@idaria/plugin-api`) replace the local shims. A refused directory registration (the channel type `teams` held by another plugin) is logged and skips the `/operator/channels` rows instead of failing the activation.
- **The attachment prefix is the kernel's key space** (idaria ADR 0446). The kernel serves this plugin's `tigrisStore` only under its attachment prefix and states it (`keyPrefix`); the plugin uses that prefix when the store states one, else the setup field `teams_attachment_key_prefix` (now trimmed; blank falls back to `TEAMS_ATTACHMENT_KEY_PREFIX`). The field's help says the prefix may not start with or be a prefix of `plugins/`, `web-chat/`, `documents/` or `default/`, and that changing it leaves files under the old prefix unreachable for the plugin. The kernel keeps the prefix past an uninstall, so its data purge deletes the files under it.
- **`compat.core` is `>=1.139.0 <2.0`** (was `>=1.137.0`), equal to the `@idaria/plugin-api` devDependency 1.139.0; `@idaria/channel-sdk` 0.4.0. `package-lock.json` is refreshed once both are on npm.

## 0.57.0 (2026-12-08)

- **Declares its tables for the user purge** (idaria ADR 0426, version 0.57.0). `permissions.sql.tables` lists the migration ledger `plg_idaria_channel_teams_migrations` and `teams_meeting_states` (a meeting ref and flags), both `person: none`. Two tables are left out on purpose, so the kernel names them to the operator as data the purge cannot reach instead of reporting them as free of person data: `teams_question_cards` (an assignment card lists the participants as candidates in the `card` jsonb, AAD object id and display name, at `questions[].candidates[]`, two array levels where a declaration's `json_path` allows one; rows go 14 days after the close, 60 without one) and `teams_observed_conversations` (display names of the 1:1 peer and of group members, no id at all; rows go 180 days after the last message). `teams_attachments` and `teams_conversation_refs` are kernel tables the kernel declares itself and are not named. The plugin owns no memory tree, so there are no `memory.person_paths`. A contract test runs the kernel's parser over the manifest and checks that every migration table is declared or listed as left out. **`compat.core` is `>=1.137.0 <2.0`** (was `>=1.121.0`, see below), equal to the `@idaria/plugin-api` devDependency 1.137.0: the next released version installs only on idaria core v0.305.0 or newer; installed versions keep running. Publish it only after the instances it serves run v0.305.0 or later. Dev dependency `yaml` for the contract test.
- **The attachment hint stays out of side channels** (idaria ADR 0433). An agent can keep files people send from its model (`upload_ingest: off`); the kernel then removes the `[attachments-info]` hint (file name, storage key, signed link) where the message enters the turn. Two paths of this channel read the message before that: the topic detector (its embedding and its classifier model) now gets the person's text and a history without the hint, and the workflow event `teams.message.posted` / `teams.mention` carries the person's text in `text`, no longer the hint. The topic question card no longer carries the hint in its buttons (it was visible in the card's data to the chat's members and came back client-controlled): it carries the person's text, and the click rebuilds the hint from the server-side pending entry. The topic question shows the earlier question without the hint too. A file-only message now has an empty `text` in the event. After a bot restart between the question and the click there is no pending entry, so the turn gets neither the uploads nor the hint (before, it got the card's client-controlled hint without the uploads). The removal follows the rule of `stripAttachmentsInfoBlock` in `@idaria/channel-sdk` 0.3.32 (`src/attachmentHint.ts`, to be replaced by the SDK helper once this plugin builds against it). A workflow that read file names from the event text no longer finds them there.
- Packaging: `npm run package` now runs `tsc` itself on an empty `dist/` (no `composite`, no build-info cache) and stops on type errors, so the ZIP can no longer miss a module or carry files of deleted sources (byte5ai/idaria-plugin-starter#15). `npm run build` beforehand is no longer needed. No version bump.
- Builds and tests against `@idaria/plugin-api` 1.121.0, `@idaria/channel-sdk` 0.3.28 and `@idaria/plugin-ui-helpers` 0.2.0 from npm (exact `devDependencies`, ADR 0405 in byte5ai/idaria) instead of a core checkout and an M365-connector checkout next to this repository; `npm ci` is the whole setup. The tsconfig `paths` to `../odoo-bot/…` and `../idaria-m365-connector/…`, the `file:` devDependencies and `scripts/typecheck-against-sdk.mjs` (a typecheck against another core checkout, obsolete now that the SDK version is pinned) are gone.
- `TigrisStore` and `isNotFound` come from `@idaria/plugin-api` (same contract, moved there from `@idaria/diagrams` in plugin-api 1.121.0), `ChatAgentBundle` from `@idaria/channel-sdk` instead of `@idaria/orchestrator`. The M365 connector's `Microsoft365Accessor` and `GraphClient` are declared locally (`src/microsoft365Types.ts`, the members this plugin calls, copied from the connector); the contract stays the service key `microsoft365.graph`. The peers `@idaria/diagrams`, `@idaria/orchestrator` and `@idaria/integration-microsoft365` are removed: nothing imports them any more. The manifest's `depends_on: @idaria/integration-microsoft365` is unchanged.
- **`compat.core` was raised to `>=1.121.0 <2.0`** (was `>=1.115.0`; raised again to 1.137.0 above): its lower bound equals the `@idaria/plugin-api` devDependency, and `npm run package` refuses to build the ZIP when they differ, so the plugin compiles against the oldest host it promises to support. `isNotFound` is now loaded from `@idaria/plugin-api` at runtime, which has it from 1.121.0. The next released version therefore installs only on idaria core v0.276.0 or newer; installed versions keep running. Publish it only after the instances it serves run v0.276.0 or later (idaria.byte5.net runs v0.267 as of 2026-12-07).

## 0.56.0 (2026-12-07)

- **A failed turn shows its reference and expandable details** (#1, idaria ADR 0404). With a kernel that brands a failed turn (`ChatTurnError`, idaria 0.3.27 channel SDK), the notice says that no action of the request was completed, names the stage (language model, a limit, the system) and gives the reference the kernel's log is keyed on; a card adds a collapsed "Details" element (stage, reference as its own line, time). A turn that ran a tool and then failed (`degraded`) shows the kernel's notice with the tools that already ran, not as an ordinary answer card, and this channel's history keeps the kernel's language-free marker instead of the notice, so the next turn does not call those tools again. The details are the registry decoration `turn_error_details`; where the kernel's SDK does not declare it, the text goes out alone. With an older kernel nothing changes: an unbranded failure keeps the "state unconfirmed, check before repeating" text. The brand is read from the error's shape, nothing of its message reaches the chat.
- **Failures reported to the kernel and the Teams tab no longer quote platform text** (#104, idaria ADR 0406). Sends, reactions, card updates, rosters, readiness, directory and people lookups now return a stable code and a fixed sentence (with the HTTP status); the original goes to the server log under the same code. Readiness keeps only the HTTP status of a failed post, so an earlier failure text is never replayed.
- The tab pages show a fixed text and a `tab_*` code on failure and write the Teams SDK's own message to the browser console only; the MCP connect dialog's script, which failed to parse, runs again.
- **Error messages say less and promise nothing** (#1, partly). When an agent turn fails, when the adapter's own error handler catches a failure, or when a routine card button or an approval click fails, the person now reads a fixed sentence in their language (German or English: the language of their message, else of their Teams client, else German). It says the request could not be completed, that it is unconfirmed whether anything was already carried out or changed, and asks to check before repeating it, instead of a blanket "try again", which can duplicate a change. The messages no longer contain internal error texts; the failure is logged server-side with the conversation and activity id. A reference the person can quote and expandable details (the rest of #1) need the kernel to report the turn's correlation id and committed tools on the non-streaming `chat()` path; until then the channel shows neither.

## 0.55.0 (2026-12-04)

- **`members_added` says who added the people** (idaria ADR 0389 item 5). The event carries `addedBy`, the `from` of the Teams `conversationUpdate`, in the same form as on `bot_added` (`kind: 'teams-aad'`, the AAD object id, else the Teams id; the display name). The kernel gives the newcomers the use of an agent in the room only when this person may use that agent by their own availability. A person who joined by link is their own `from` and is passed on as such; the kernel decides. When `from` is missing or is a bot (`28:…`), the event has no `addedBy`. `members_removed` already named the people who left in `members` and the channel's bots in `removedBotChannelKeys`; now covered by tests. An older kernel ignores the field.
- **A roster is `complete` only when it was read to its end** (idaria ADR 0389). A complete roster now decides who keeps the use of an agent in a room, so the member list is reported as `partial` (with `statusDetail`) when a page carries no member array, the platform repeats a continuation token (before, the read would have looped), the list goes on past 500 pages of 100, or an entry has no id. Before, such a page or entry was skipped and the list still called complete. Reading without `asChannelKey` (the default identity, ADR 0389 item 12) follows the same rules; now covered by tests.

## 0.54.1 (2026-12-04)

- **The instance's bot is the default bot again, whatever order the agents' bots are listed in.** The default bot (fallback of the no-slug routes `/api/messages` and `/api/teams/messages` for an activity that names no configured bot, unattributed proactive sends, the conversation rows of the channel directory, the "default-bot aliases" log line) was `teams_bots[0]`. The instance's own bot (the Microsoft 365 integration's `microsoft_app_id`) is merged in at the end of that list, so on an instance whose agents had their own Teams identities the first agent's bot became the default (idaria.byte5.net, 2026-12-04: Belegbert). The channel now puts the instance's bot first whenever it is served; without it the order is unchanged. Turns that name their bot (`recipient.id`) were and are authenticated by that bot. Same class of bug as #94.

## 0.54.0 (2026-12-04)

- **An agent's team comes along** (idaria ADR 0384, ADR 0386). When a bot is added to a team or a chat, the `bot_added` event now says which bot it was (`botChannelKey`, `28:<appId>`) and, in a team, which team (`scopeId`, the team's group id). A kernel that knows agent teams installs the Teams apps of that agent's team members into the same team or chat, for members available to the person who added the bot. The kernel does this with its own Teams provisioning; this plugin installs nothing for it and needs no new permission. An older kernel ignores the two fields.
- **The room of a team** (idaria ADR 0386). `bot_added`, `members_added` and `members_removed` state the team they happened in (`scopeId`) when Teams names it, and when one of the bots is removed from a team or chat, `members_removed` lists it (`removedBotChannelKeys`). Each turn tells the kernel's routing the conversation and the team (`conversationId`, `scopeId`). With that the kernel lets people who may use an agent address its team members directly in the team that agent was added to, ends this when the agent leaves, and takes out the member apps it installed itself. An older kernel ignores the fields.
- **Removed: the `teams_agent_apps` auto-invite** (#860 W2). It installed every listed agent app into a team as soon as one of the bots was added there, whatever team the agents belong to and whoever they are available to. The team rule above replaces it. Gone with it: the setup field `teams_agent_apps`, the result card with its "Prüfen" button, the optional use of `teamsProvisioner@1` (no longer declared), and the setup guide's section on the two Graph permissions for it. Do not revoke them because of this: `AppCatalog.ReadWrite.All` stays needed for the consent repair of the readiness check (it reads the published app definition), and the kernel's team co-invite installs member apps with `TeamsAppInstallation.ReadWriteForTeam.All` (for a chat the `ForChat` equivalent) on the Microsoft 365 integration's app registration. A saved `teams_agent_apps` value is ignored. Owner decision of 2026-12-04, on the basis that the setting was configured on no instance.
- Removed exports: `parseTeamsAgentAppsConfig`, `TeamsAgentAppsConfigError`, `TeamsAgentInstaller`, `TeamsAutoInstallMarker`, `TeamsConsentNegativeCache`, `teamsAgentAppLogLabel`, `isConsentMissingError`, `isProvisioningThrottledError`, `runTeamsAutoInviteHook`, `handleTeamsAgentAppsRecheck`, `shouldSuppressAutoInstallIntro`, `teamsTeamScopeFromActivity`, `buildAgentAppsResultCard`, `parseAgentAppsRecheckValue`, their constants and types.

## 0.52.1 (2026-12-04)

- **Fixed: agent apps could not be published to the organization catalog.** Microsoft's catalog now refuses the package of a channel-enabled app whose manifest lacks `supportsChannelFeatures`: Graph `POST /appCatalogs/teamsApps` answered `400 … Update your manifest to include supportsChannelFeatures=tier1 … SubmissionContextMissingSupportsChannelFeatures`, and the provisioning of every agent's Teams identity stopped at the catalog step. The template now uses manifest schema **1.25**, the first that has the property, and declares `"supportsChannelFeatures": "tier1"`. Between 1.17 and 1.25 the schema only adds and relaxes for the parts this template uses (compared from both schema files); nothing else in the template changes. `TEMPLATE_REVISION` 5 -> 6, so the kernel builds agent app versions `1.6.<identity revision>` and published `1.5.x` packages are reported as `package_outdated` until they are published again. The permission set is unchanged. Sources: [manifest schema changelog, version 1.25](https://learn.microsoft.com/en-us/microsoftteams/platform/resources/schema/manifest-schema), [apps in shared and private channels](https://learn.microsoft.com/en-us/microsoftteams/platform/build-apps-for-shared-private-channels), schema file `https://developer.microsoft.com/json-schemas/teams/v1.25/MicrosoftTeams.schema.json`. `tier1` declares that the app works in standard, shared and private channels; resource-specific permissions reach a shared or private channel only once the app is added to that channel.

- **Fixed: directory sync and name lookups stopped with Graph 403 once an agent had its own Teams bot.** The Graph lookups all bots share (the tenant's directory of people `/users/delta`, people search, group-chat and member names, the organisation name) ran under `teams_bots[0]`. That is the instance's own bot only while no agent has one; the kernel writes each provisioned agent bot into `teams_bots[]`, the instance's bot is appended after them, and an agent bot's registration holds no Graph application permission. From then on the log showed `directory sync unavailable (graph 403)`, `graph organization resolution unavailable` and the kernel's `directory_people` stopped being updated. These lookups now use the instance's app registration (`microsoft_app_id`), as the readiness check already did. When that registration is not served by the channel (its app password is not in the channel's vault), a warning says so at activation. Which bot answers on the no-slug routes, and which bot is the fallback sender, is unchanged.

## 0.52.0 (2026-12-04)

- **A consulted agent answers as itself** (idaria ADR 0379). The block "Paul (konsultiert von Karen)" inside the asking agent's message is gone. The kernel posts Paul's answer through Paul's own bot, and consults Paul only where that bot is in the group chat or channel. A one-to-one chat and a chat with only the shared bot have no consultations. This plugin shows one quiet line when a colleague could not answer; that line is never dropped.
- `compat.core` is now `>=1.115.0 <2.0`: on an older kernel the colleague's answer would be lost.
- A text an agent posts as itself (`conversationSend` with `asChannelKey`, a consulted agent's answer, an agent discussion) and that is too long for one Teams message is split at paragraphs instead of failing. `messageId` is the first part.
- Removed exports: `contributionLabel`, `contributionsAsText`; new: `contributionFailuresAsText`.

## 0.51.1 (2026-12-03)

- Security: every POST on a Teams messaging route (`/api/messages`, `/api/teams/messages`, `/api/teams/<bot>/messages`) is answered. A body without an activity `type` used to leave the connection open forever, for unauthenticated callers too: botbuilder threw before its own error handling and the request was never answered. Now a request without a `Bearer` token gets `401` before its body is looked at, a body that is not an activity with a `type` gets `400`, a failure inside the adapter gets `500`, and a request that is not authenticated within 10 seconds gets `503` and runs no turn. Authenticated turns keep running as long as they need (reply window, see 0.36). Nothing changes for the Bot Framework, which always sends a token and a typed activity.
- The pace acknowledgement ("Ich kümmere mich darum, das dauert einen Moment." / "On it. This will take a moment.") is in the language the person wrote in. It followed the Teams client's language (`activity.locale`), so a German message from an English Teams client was acknowledged in English and then answered in German. The client's language is used only when the message shows none ("?", a name, a link). Detection is the kernel's deterministic de/en rule (ADR-0331), no model call.
- Development only: the README names where the SDK checkout behind `../odoo-bot` comes from (`scripts/plugin-sdk-setup.mjs` in the core repository).

## 0.51.0 (2026-12-03)

- The conversations a bot has been messaged in survive a restart. They were held in memory only, so after every deploy the operator's channel list showed just the catch-all rows, and a binding on a conversation was listed as stale under its raw id until somebody wrote there again. They are now written to `teams_observed_conversations` (`migrations/0003_observed_conversations.sql`, applied by the kernel under `permissions.sql`; the same statements run at first use) and read back at activation. Label, type, team and member names are kept; a conversation nobody wrote in for 180 days leaves the list. Routing was never affected: bindings are the kernel's.
- A conversation is written when it is first seen, when its label or members change, and otherwise at most every ten minutes. Without the database grant, or when the table cannot be reached, the list stays in memory as before, with one log line.
- Operators: conversations seen before this version are not in the table. Each appears again with its first message after the update, and stays from then on.

## 0.50.0 (2026-11-30)

- Teams app package icons in the idaria brand: `appPackage/color.png` (192×192) is the cream idaria mark on ink `#141416`, `appPackage/outline.png` (32×32) the same mark in white on transparent. Both replace the old placeholder (white "O" on violet, white ring). A test now checks the sizes and the outline's alpha channel.
- `TEMPLATE_REVISION` 4 -> 5, so the kernel builds agent app versions `1.5.<identity revision>`, above every published `1.4.x` package: Teams accepts a changed package only under a higher version, so without this the already published agent apps would keep the old icons. The permission set is unchanged. New agent apps are built from revision 5 right away.
- Operators: after updating the plugin, an already published agent app still carries the old package. The kernel republishes it when the agent's identity changes (its revision rises); until then the catalog app and its installs stay at `1.4.x`. The readiness check reports an install from the earlier package as `package_outdated` (`'<agent>' is installed ... from an earlier app package (version 1.4.x, template revision 4; current is 5)`); its fix is `repairConsent`, which upgrades the installation to the published package, and it refuses with a request to publish first while the catalog app is still below revision 5.

## 0.49.0

<!-- rebrand-keep:start -->
### Product rename omadia -> idaria

- The plugin id is now `@idaria/channel-teams` (was `@omadia/channel-teams`). Hard cut, no alias for the old id. `depends_on` names `@idaria/integration-microsoft365` (>= 0.13.0, the first release under the new id).
- Dependencies moved from `@omadia/{plugin-api,channel-sdk,orchestrator,diagrams,plugin-ui-helpers,integration-microsoft365}` to `@idaria/*`; `tsconfig` paths, `scripts/typecheck-against-sdk.mjs` and the test bundle externals follow. The connector's types are read from `../idaria-m365-connector/dist`.
- SQL ledger `plg_omadia_channel_teams_migrations` becomes `plg_idaria_channel_teams_migrations`. The tables (`teams_question_cards`, `teams_meeting_states`) carry no brand; the migration files are unchanged.
- Persisted conversation references (`teams_conversation_refs.ref`) carry a channel's team under `idariaTeamAadGroupId` (was `omadiaTeamAadGroupId`). A row with the old key loses the team until the next activity in that channel rewrites it, unless the instance migration renames the key.
- The MCP Connect card's action type is `idaria.mcp.connect` (was `omadia.mcp.connect`). A button on a card posted before the update opens the dialog "Diese Aktion ist nicht verfügbar."; the next answer that needs the connection posts a new card.
<!-- rebrand-keep:end -->
- Teams app package template: the personal tab is `idaria-hub` / "idaria Hub", the activity description and all names read idaria. `TEMPLATE_REVISION` 3 -> 4, so the kernel builds agent app versions `1.4.<identity revision>`, above every published `1.3.x` (or older) package, and the readiness check reports existing installs and catalog apps as `package_outdated` until the agent app is published again and the install upgraded (`repairConsent`). The permission set is unchanged.
- Unchanged: routes (`/p/channel-teams/...`, `/api/teams/...`), setup fields, vault keys, card behaviour.

## 0.48.0

- **Connect a per-user MCP server from Teams** (byte5ai/idaria#2312, idaria ADR-0301). When an
  answer reports `mcpConnectRequired` (channel-sdk 0.3.23), the bot posts a Connect card per
  server. Its button opens a Teams dialog (`task/fetch`) on `/p/channel-teams/connect`. That
  page gets the person's Teams SSO token, starts the flow at the kernel and opens the provider
  in Teams' authentication window. It then completes the flow with the same token. No link is
  posted. The card appears only when the deployment has an https public origin
  (`TEAMS_PUBLIC_BASE_URL`, `PUBLIC_BASE_URL` or `ATTACHMENT_PUBLIC_BASE_URL`).
- **Directory source for the kernel** (byte5ai/idaria#2335, idaria ADR-0300). On kernels with
  `CoreApi.registerDirectorySource` (channel-sdk 0.3.22) the plugin contributes the tenant's
  directory of people: Graph `GET /users/delta` under the default bot's registration
  (`User.Read.All`, the grant the people directory already asks for). Members only; guests and
  `@removed` users are reported as removed, Graph 410 asks the kernel for a full read, and a
  stored delta link is followed only on `graph.microsoft.com/v1.0/users/delta`. The kernel
  stores the people, syncs every 6 hours and deprovisions leavers. A refused registration is
  logged and does not stop the channel.
- **Meeting-audio spikes, live results** (byte5ai/idaria#584, idaria ADR-0287).
  - The headless sidecar joined a real Teams meeting as a test tenant user and captured
    about 179 s of audio in 182 s.
  - The stored refresh token produced ACS tokens with no person involved. An admin
    password reset revokes it.
  - Live participant ids bound to the roster by oid.
  - New: `spikes/meeting-audio/sidecar/live-token.ts` (keychain-backed token helper) and
    `SPIKE_EVENTS=1` event output in `run.ts`. Still not compiled into `dist/`.

- **Meeting-audio spikes S1', S4', A-S1, S3'** (byte5ai/idaria#584, idaria ADR-0287, Proposed).
  Prototype code under `spikes/meeting-audio/` with results in `docs/meeting-audio-spikes.md`.
  None of it is compiled into `dist/` or the plugin zip, and the plugin's behaviour is unchanged.
  - S3': participant id to roster by Entra object id only, plus T1 attribution from
    dominant-speaker changes.
  - A-S1: the ACS `teamsUser/:exchangeAccessToken` with a refresh-token grant. ROPC is
    deliberately absent.
  - S1': a headless-Chromium sidecar with the ACS Calling SDK and a loopback PCM frame
    format. The headless self-test passes.
  - S4': a STUN/TLS probe of the Teams relays.
  - Live runs against a real tenant user and meeting, and the probe on Fly and the Azure VM,
    are open for the owner.

## 0.47.0

- **Uploads of a message that triggers the topic-change card reach the click's turn** (byte5ai/idaria#2304,
  ADR-0178). The bot keeps the files it stored with that message on the pending topic decision
  (`PendingTopicDecision.storedAttachments`, `@idaria/channel-sdk` 0.3.21) and passes them as
  `storedAttachments` on the turn the continue/reset click starts, so the kernel binds and ingests
  them then. They come only from the server-side entry and only when the card names that very
  message; the card payload states no keys. After a bot restart the pending entry is gone and the
  click runs without the files, as before. Needs `@idaria/channel-sdk` 0.3.21 for the type; an older
  kernel keeps the extra field on its in-memory entry as well.

## 0.46.0

- **Database access is declared and granted** (byte5ai/idaria#838, ADR-0050). The channel resolved the kernel's `graphPool` only through a grandfather row in the kernel and created its two tables (`teams_question_cards`, `teams_meeting_states`) at runtime. The manifest now declares `permissions.sql` (ledger `plg_idaria_channel_teams_migrations`), the two tables come from `migrations/0001_question_cards.sql` and `0002_meeting_states.sql`, and the zip ships the directory. The operator grants it on the plugin page (`PUT /installed/@idaria/channel-teams/grants`); a kernel that runs channel migrations then applies them before `activate()`. The migrations use `IF NOT EXISTS`, so tables created at runtime by earlier versions are kept. The stores still run the same statements at first use (a no-op after the migration) for kernels that run no channel migrations; a test keeps them identical.
- **No grant, no crash.** When the kernel refuses `graphPool` because the grant is missing, the channel logs the remedy and runs without a database (question cards, meeting state and conversation references in memory) instead of failing to activate. That covers an instance where the kernel's grandfather row is gone before the operator granted the permission.
- **Uploads reach the kernel as structured data (idaria #1962, ADR-0178).** Each file the bot
  persisted from the activity is passed as `storedAttachments` (`StoredTurnAttachment`,
  `@idaria/channel-sdk` 0.3.16) on the turn input. The kernel ingests and binds storage keys
  only from that field; it no longer parses the `[attachments-info]` block, which stays in the
  message as information for the model (storage keys for `read_attachment` and the brand-asset
  convention). Needs a kernel with idaria #1960/#1962; on an older kernel the extra field is
  ignored and the text block still works as before.
- Not carried: uploads of a message that first triggers the topic-change card. The card's
  continue/reset click re-sends only the text, so those files are not auto-ingested; resend them
  after the click.

## 0.45.1

- **`@anthropic-ai/sdk` peer and dev dependency raised to `^1.12.0`.** The kernel moved to
  SDK 1.12 (idaria #2167, API version 2026-10-21); the old `^0.88.0` peer range no longer
  matched the SDK the host provides. The plugin makes no direct SDK calls (no `messages.create`,
  no sampling parameters, no auth headers), so no code changes; the dist output does not
  import the SDK.

## 0.45.0

- **The plugin names its own default bot to the kernel.** The kernel's Conductor routes
  exactly one unknown Teams bot key to a binding or the fallback agent: the deployment's
  own bot. The kernel used to derive it from the retired `de.byte5.integration.microsoft365`
  registry entry (or `MICROSOFT_APP_ID`). The plugin now registers a small provider through
  `registerDefaultChannelKeyProvider` (feature-detected; an older kernel keeps deriving it
  itself) that answers `28:<appId>` of the Microsoft 365 app registration
  (`microsoft_app_id`, else env `MICROSOFT_APP_ID`, the kernel's order) and only when the
  plugin serves that bot; otherwise no default bot, never an operator-listed agent bot. Teams still registers no
  `agentIdentities@1` provider: its agent bots stay kernel-provisioned in
  `agent_teams_identities`. Test: `tests/teamsDefaultChannelKey.test.ts`.

## 0.44.1

- **A withheld answer keeps its colleagues' contributions (live E2E 2026-11-23).** When the
  kernel's identity guard withheld an agent's answer after a consultation, the card showed
  only the "System" notice: the consulted colleague's delivered contribution, which the
  kernel still carries on the answer (INV-5), was dropped by the system-notice branch of the
  card and of the plain-text path. Both now render the notice first, then each contribution
  attributed to the colleague ("Karen (konsultiert von Minerva)"), text unchanged. Tests:
  `tests/teamsCard.test.ts`, `tests/teamsAnswerDelivery.test.ts`.

## 0.44.0

- **Reply window (spec 2042 criterion 10, #42, decided).** A message turn that outlives the
  Bot Framework reply window (15 s, `TEAMS_REPLY_WINDOW_MS`) now delivers its answer as a
  follow-up on a proactive continuation of the same conversation, never through a turn
  context that may be gone; the acknowledgement (8 s) has already told the person the agent
  is on it. If the follow-up cannot be posted the live turn is tried as the last way. Card
  clicks were already detached. Tests: `tests/teamsReplyWindow.test.ts` (window, no window,
  failing follow-up, failing turn ends in a notice) and `tests/teamsEmitterPaths.test.ts`
  (every post path of the plugin is listed; a new one fails it).

## 0.43.0

- **Attachments in channel threads (live finding 2026-11-21).** The Graph fallback that
  finds a message's files asked `/chats/{id}/messages/{id}` also for a channel thread
  (`19:…@thread.tacv2;messageid=<root>`) and got 404 "Invalid ThreadId", for example at a
  facilitation start in a channel. A channel message is now read under its team
  (`channelData.team.aadGroupId`) through the Microsoft 365 connector's
  `fetchChannelMessage` (connector 0.12.0); with an older connector or without
  a team id the lookup is skipped and logged, Graph is not asked a wrong path. RSC
  `ChannelMessage.Read.Group` is already in the app package.

- **Channel attachment lookup: a Graph 403 is "not permitted", not a failure.** The
  connector reads channel messages with the deployment app's token; an app without
  `ChannelMessage.Read.Group` in that team (for example a facilitator with its own bot app)
  gets 403. That answer (`status: 403` / `code: 'not_permitted'`, the connector's
  `GraphRequestError`) is now logged once with team and channel id, and that team's channel
  lookups are skipped for an hour (`CHANNEL_LOOKUP_DENIAL_TTL_MS`), so each message does not
  ask Graph and log again. Other errors are logged as before.

- **`TurnOrigin.replyToMessageId` on 1:1 turns** (channel-sdk 0.3.11, kernel
  byte5ai/idaria#2157, declared structurally until the SDK has it). A private turn names the
  message it replies to or quotes: the quoted reply's `itemid`, a `quotedReply` entity, or
  `replyToId`, read by the same `readQuoteInfo` as the message events. It is the activity id
  Teams gave that message, the id this plugin reports as `messageId` of its own sends, so a
  reply to a reminder DM matches the reminder. Group turns do not carry it.

- **Multiple-answer polls are posted as text** (kernel byte5ai/idaria#2155, approval votes;
  `multipleAnswers` read structurally, it is newer than the plugin-api 1.82 type). The poll
  card has one button per option and is single-answer: a click would replace a written
  multi-option ballot. A poll with `multipleAnswers: true` goes out as one text message
  (question, hint, options labelled with their ids such as `A. Thai`, `buildPollText`) that people answer in writing; its id is
  still reported as `cardMessageId`. Other polls keep the card.

## 0.42.0

- **Requires plugin-api 1.82.0** (`compat.core: ">=1.82.0 <2.0"`): the reaction contract
  this release implements.

- **Bot reactions (spec 2043 §5.14, idaria #2061, ADR 0027).** The conversation send
  provider implements `react` and declares `supports.reactions: true`
  (`@idaria/channel-sdk` 0.3.9, `@idaria/plugin-api` 1.82.0, kernel PR byte5ai/idaria#2151).
  `acknowledge` becomes the Teams thumbs-up (`like`), set by the agent's own bot with
  `PUT {serviceUrl}/v3/conversations/{conversationId}/activities/{activityId}/reactions/like`
  on the Bot Connector
  ([agent reactions](https://learn.microsoft.com/en-us/microsoftteams/platform/agents-in-teams/agent-reactions)).
  The request is signed with the credentials of exactly the bot `asChannelKey` names
  (the Bot Connector client of its proactive turn); an invalid key or credentials of
  another bot is `not_permitted`, a bot without a reference in the chat `no_binding`,
  platform failures (deleted message, bot removed, lasting rate limit) `channel_error`
  with the platform's message. A 429 is retried with backoff (Teams allows two reaction
  changes per second per bot). No new permission and no new outbound host: the bot
  token and the already declared Bot Connector hosts suffice. Graph
  `chatMessage: setReaction` is delegated-only and not used.

## 0.41.1

- The manifest now declares every outbound host the plugin uses:
  `login.microsoftonline.com` (bot and Graph tokens) and `graph.microsoft.com`
  were missing and showed up as `not_allowed` in the kernel's egress guard;
  `*.sharepoint.com` (pre-signed download URLs of file attachments) is added
  for the same reason. `smba.trafficmanager.net` and `*.botframework.com` (Bot
  Connector, `api.`/`login.`/`token.botframework.com`) were already declared.
  Without this a kernel running the guard in `enforce` mode would refuse the
  token requests and the plugin would stop answering. No code change.

## 0.41.0

Agents as colleagues (byte5ai/idaria#2042, issue #42, spec 2042 §3 INV-3/4/5/7, §5.3,
§5.4, §5.8, §5.14). Needs kernel #2045, #2047, #2055, #2086 and #2087 (channel SDK of the
S6 branch): `compat.core` is the placeholder `>=1.75.0 <2.0` (the plugin-api of the S6 kernel; the parent session confirms the number before publishing), the release version is set
by the parent session. The routing contract below has no fallback for an older kernel.

- **Management-layer routing (#2055).** `channelResolver.resolve()` answers `bound` or
  `reject`; the `'fallback'` decision is gone. `chatAgent` is set on `reject` too: it
  carries out `/agent` and answers a refusal with the `system` notice, which Teams posts as
  a card under the heading "System" (never as an agent's answer, no AI chip, no label).
  Both probed keys (the bot's `28:<appId>` and the conversation) are asked; an exclusive
  hit of the bot, also an exclusive `reject`, outranks everything (`pickTurnDecision`),
  then the conversation's binding, then the bot's, then the refusal. A sender no agent
  serves stores and starts nothing: no attachment download, topic detection, routine
  capture, history entry, typing indicator or workflow event. Fail-closed with the fixed
  text "Diesem Chat ist kein Agent zugeordnet …" when the platform gave neither an agent
  nor a notice, or the resolver threw.
- **`/agent <name>`, `/agent`, `/agents` reach the kernel as the whole message.** The
  management layer recognises a command only when it is the whole message, so the group
  chat's `[Name]: ` attribution (#330) no longer stands in front of it, and topic
  detection no longer reads it as a break. The confirmation or list is a `system` card and
  is not written to the conversation history.
- **One principal form.** The sender goes to `resolve()` as `channelUserPrincipal`:
  `user:<email>` once Graph (roster as fallback) verified the address, else
  `user:teams-aad:<id>`, lowercase. `TurnOrigin.principal` stays the Entra object id the
  facilitation engine matches participants by. The notice language is the activity's
  locale (`de-DE` → `de`). The lookup runs only for a message that passes the mention gate.
- **Speaker before the answer.** `resolve().speaker` names the agent that will answer. The
  pace acknowledgement is the SDK template under that speaker: on the agent's own bot
  (exclusive) the bot is the speaker; where one bot serves several agents (a binding, a
  selection) the SDK's `speakerLine` puts "Mira:" in front of the acknowledgement and over
  the first answer after the speaker changed (INV-4), never in a one-agent conversation. An
  answer the kernel left without a speaker is stamped with the announced one.
- **No singleton behind a registry.** `chatAgent@1` only answers a host WITHOUT the resolver
  service (one agent, one bot): a wired resolver with nothing to ask about, or a decision
  without a ChatAgent, is refused with the fixed text. `resolve()` goes through the SDK's
  `resolveChannelRoute`. `chatAgent@^1` stays in `requires` for exactly that host.
- **Selection key.** `/agent` is carried out by the management layer under the narrowest key
  of the turn (the conversation; a channel thread is its own), plus the sender, as the kernel
  stores selections (S1): not under the bot-wide catch-all binding that may have won the
  routing. On an agent's own bot (exclusive) the bot key is the only key.
- **Side channel for data (spec §5.13, criteria 25/35, kernel #2085).** `SemanticAnswer.data`
  / `textWithoutData` are read structurally (feature-detect, S4 is not on every SDK). With both,
  each table is a native Adaptive-Card `Table` (caption, at most 50 rows, a "… N weitere Zeilen"
  line, fewer rows before the text is cut when the card would exceed Teams' size cap, masked cells
  in the accent colour) under the text without the data rendering; the long-answer path posts
  the full text, tables included, once. The conversation history never holds the rows (it
  reaches a model). Without the fields the answer renders from `text` as before.
- **Typed ballot replies are the kernel's (#2086).** A card or poll Teams does not show
  natively goes out as numbered text from the kernel, and a matching typed reply becomes the
  `card_answer` there; this plugin renders and parses no ballot. Fix for it: the `created` and
  `edited` events no longer report the root of a channel thread as `replyToMessageId` (every
  message of a thread carries it as `replyToId`); that value made the kernel look for a question
  on the root and switched its one-open-question fallback off. A quoted reply still names the
  quoted message. The reported `messageId` of a sent text is the Teams activity id, and a mention
  is `addressedToBot` (both tested).
- **No double turn for a typed answer (kernel 28da9b54a).** In the `addressed` mode an addressed
  message (mention, 1:1) is reported with `reportConversationMessage` before the turn the channel
  runs for it; when the kernel consumed it as the typed answer to an open question ("2"), no turn
  starts. The wait is capped at 1.5 s (`REPORT_TIMEOUT_MS`); a timeout, an error or a kernel
  without the method means "not answered": the message is emitted and the turn runs as before.
  In the `all` mode (the engine drives every turn) nothing changes.
- **Removed:** the `'fallback'` decision, `pickChatAgentForTurn` (now `pickTurnDecision`),
  the `TEAMS_NATIVE_IDENTITY` constant (the decision is per turn now).
- **Plain-text parity (criterion 30)** is covered by tests: a card Teams does not render is
  refused with nothing posted (so the engine posts `renderCardAsText`), the rendered text is
  delivered exactly as written, and a typed reply reaches the engine as typed and parses
  with `parseCardReply` to the same typed answer a card click carries.

- **Minimal answer card.** A normal answer is the text, plus the discreet "✨ AI-generated"
  chip where the kernel's disclosure setting asks for it. Gone from the card body: the
  verifier badge, the "🗄 Originaldaten aus dem System" chip, the "🔎 Konsultiert" footer,
  the "💬 Direkte Antwort von" chip, "🔽 Kürzer / 🔼 Mehr Details", "💡 Nächste Varianten"
  (buttons stay only for options the agent itself proposed, without the header), the
  "🔄 Fresh Check" button, and the three toggle buttons Tool-Trace, Memory-Auswirkung and
  Privacy Guard.
- **ONE collapsed "Details" element** (`answer_details`), drawn from the channel SDK's
  single projection `buildAnswerDetails(answer)`: verification, system data, colleagues who
  contributed, privacy counters, memory use, plus the specialists the run trace shows. No
  projection (a plain answer) means no element and no button. The full privacy receipt,
  the memory-impact section and the tool trace are no longer drawn: the projection holds
  counts only, and the trace was never passed to the card by the live path.
- **Contributions** (`SemanticAnswer.contributions`): "Jonas (konsultiert von Mira)" with
  Jonas's text exactly as delivered, below Mira's own text; a failed contribution reads
  "… – fehlgeschlagen" and shows its failure line. Never shortened, also not on an
  oversized card; on the long-answer path the same attribution in plain text.
- **System notices** (`speaker: system`): a card under the heading "System", no AI chip,
  no AI label, no details, no buttons; never under an agent's name without that heading.
  Teams shows the agent natively (its own bot), so there is no name line there.
- **Decoration registry.** Every card element (chip, details, proposed options, decision,
  consent and poll cards) is attached through the channel SDK's `admitDecorations`; an
  element the registry does not declare for `teams` is dropped, fail-closed.
- **AI disclosure frequency (#2087).** The chip, and now also the activity-level "AI
  generated" label of a turn answer, appear only when `aiDisclosure.markers.chip` is true
  (absent `markers` = `channel_default` = every card). With the operator's `off` (no
  `aiDisclosure`) neither is drawn; with `per_conversation` and nothing due, neither is.
  Proactive posts, routine deliveries and polls are unchanged: they carry no disclosure
  settings to follow.
- **Pace** (spec 2042 §5.8): the agent call runs through the SDK's `runPacedTurn`. Typing
  from the start, renewed every 5 s; ONE short acknowledgement after 8 s; no progress
  chatter.
- **Direct Line is gone**: the buttons, the `direct_line` submit handler, the `#<token>`
  rewrite and the `delegatedAnswer`/`directLineSession` rendering. Teams addresses an
  agent through its own bot; typed text, `/agent <name>` included, is handed to the kernel
  as it is (a command as the whole message, see above).
- **The seven `teams_card_*` setup fields are removed** (`teams_card_tool_trace`,
  `_memory_disclosure`, `_privacy_receipt`, `_fresh_check`, `_follow_ups`, `_direct_line`,
  `_verbosity_steps`): the buttons they switched do not exist any more. A saved
  configuration that still holds them is not read; the values are ignored. `teams_native_ai_label`
  is unchanged. Manifest guide, README and docs updated.
- **A click on a button of a card posted by an earlier version** (fresh check, size steps)
  answers with one line ("Diese Schaltfläche gibt es nicht mehr …") instead of "Ich habe
  keinen Text …", and starts no turn.
- Not verified in a Teams client: how the details element, the contribution block and
  the system heading look. Simulated transport only.

## 0.40.2

- **A question card whose close never arrived closes itself** (rollout pass 6,
  observation O2). A posted card is closed by the engine's `updateCard`. That call can
  fail to reach this channel at all: the kernel refuses the action first (an operator's
  kill switch, as on 2026-11-19 at 12:38 UTC; a spent budget), and the engine does not
  retry a card update. The card then kept its inputs in the chat and its row in
  `teams_question_cards` stayed `open`.
  - Every five minutes, and once at start, the channel looks for cards that are still
    open five minutes or more past their closing time (`closesAt`). Each is replaced in
    Teams by its closed form ("Geschlossen am …", "Diese Abstimmung ist nicht mehr
    aktiv.", no inputs, no result) as the bot that posted it, and its row is closed.
  - The row is closed even when Teams refuses the replacement (message deleted, bot
    removed); one log line per card says which of the two happened.
  - A later `updateCard` of the engine still works and puts the result on the card.
  - A card without a closing time is not touched: the channel has nothing of its own to
    go by.
- **Not covered, and not this channel's to cover:** the time between the engine's close
  and the card's closing time. In that window the channel cannot know the step is over;
  the card stays open in the chat until the sweep. Closing that gap needs the engine to
  retry a refused or failed card update.
- Not verified in a Teams client: how the replaced card looks. Simulated transport only.

## 0.40.1

- **The answer card's "✨ AI-generated" chip follows the kernel's disclosure.** The chip
  is this plugin's own text line at the top of every answer card (model answers, a
  facilitator's fixed refusal, a private status answer: every answer of an ordinary
  turn). It stands in for the kernel's disclosure sentence, which the channel strips
  from a card. Until now the chip was drawn on every card. Now it is drawn only when
  the kernel supplied a disclosure for that answer (`aiDisclosure` on the answer);
  where the operator turned the disclosure off, the card carries no chip. Nothing else
  about the card changes.
- For the record: this chip is not Teams' platform label ("AI Generated" in the message
  header), which Teams has rendered on no message of this plugin so far. Engine posts
  are plain messages without a card and never had the chip.
- A kernel from before the per-turn disclosure (#643/#644) supplies none, so its answer
  cards lose the chip with this release.

## 0.40.0

- **The turn origin names the message** (kernel K4.8, `TurnOrigin.messageId`,
  additive). Every turn this channel starts (group chat, channel thread, meeting chat,
  1:1) states the id of the message it answers: the same id the message event of that
  activity carries as `messageId`, computed by one function for both, so the kernel can
  find the stored event of a turn.
  - A message: its activity id. In a channel thread that is the reply's own id, never
    the thread root; `channelConversationId` of the origin equals `conversationId` of
    the event (the per-thread id).
  - An `Action.Submit` card click that starts a turn: the id of the card message, as on
    its `card_answer` event. That id is shared by every click on that card.
  - A detached turn (card clicks that continue proactively) keeps the id of the original
    activity: the origin is captured before the continuation.
- A kernel that does not know the field ignores it. `compat.core` unchanged.

## 0.39.0

T2 of the spec alignment (byte5ai/idaria#2043, #2089, #2091): what the kernel's K4
contracts need from Teams. Feature-detected; on a kernel without them nothing changes.

- **Delivery per mode** (`conversationDelivery`, channel-sdk 0.3.5). The adapter asks
  the kernel per bot and conversation what to hand over:
  - `all`: as before. Every human message is an event, the mention gate is lifted, no
    turn starts.
  - `addressed` (a facilitation in follow-up): the mention gate stays and the ordinary
    turn runs as without a facilitation. Handed to the kernel as events: a mention of
    the bot (`addressedToBot: true`), a reply (see below), a card answer, a reaction,
    and an edit of a message that addresses the bot. A reply without a mention is an
    event and no turn. A deletion is not handed over.
  - `none`: nothing.
  Until now the adapter emitted only where a bot read all messages, so a process in
  follow-up got nothing from Teams. A kernel before 0.3.5 knows `all` and `none` only.
- **A mention is marked** (`addressedToBot`) in `all` mode too, so a process in
  follow-up next to a newer one in moderation still gets it.
- **What counts as a reply.** A message that names the message it answers: a quoted
  reply (the quoted message id), or `replyToId` where that is not just the root of the
  channel thread the conversation is. The adapter does not judge whose message that is;
  the kernel keeps the event only when it is one of a process's own.
  A quote is read from the HTML attachment (as before) and from a `quotedReply`
  entity, the shape Microsoft's page describes; neither was seen live.
- **Private messages to a bot.** Every message of a bot's 1:1 chat is a turn whose
  origin states the author as Teams does (`principal` and `speaker` with the Entra
  object id, `conversationType: 'direct'`); that is what the kernel's private status
  path reads (unchanged since 0.36.5, now covered by a test). When the kernel asks for
  that 1:1 (`addressed`), the message is also an event with `addressedToBot: true` and,
  for a quoted reply, the id of the quoted message.
- **A direct send states its conversation.** `sendToUser` returns `conversationId` (the
  1:1 it went into) next to `messageId`. Not in the kernel contract yet; without it
  nobody can ask for that 1:1 or bind a reply to a reminder.
- **Readiness of a linked meeting chat** needed no change: the check is per
  conversation and per bot, reads Graph each time, and treats a meeting chat as the chat
  it is. Criterion 60 is now a test (home ready, meeting chat without the all-messages
  permission not ready, ready after the grant).
- `compat.core` unchanged.

## 0.38.5

- **The debug log shows both sides of a card click.** With
  `TEAMS_LOG_OUTGOING_ACTIVITIES=1`, every incoming invoke is logged on the line before
  its response: `[teams] incoming invoke name=… verb=… id=… replyToId=… conversation=…
  from=… value=…`. Strings in the value are cut after 200 characters, so free text
  people wrote is not logged in full. Off by default, as before.
- **Correction to 0.38.4.** The assumption there (a refresh wiped the error card of a
  refused submission) is not supported by the captured log of 2026-11-19. Teams web
  checks `isRequired` itself and shows the input's `errorMessage` ("Bitte eine Option
  wählen.") without sending the click; the response seen at that time answered the
  automatic per-person refresh, which follows about a second after a card is shown. A
  real server-side refusal (consent objection without a reason) kept its error. The
  0.38.4 change stays: it is harmless and covers a client that does refresh after a
  refusal.

## 0.38.4

Two findings of the first live card clicks (0.38.3, 2026-11-19).

- **An assignment card with one candidate is a card** (rollout defect D27). It was refused
  with "question 1: at least two options are needed", although "Ich übernehme das" next to
  one named person is a real choice. The rule now: a fixed candidate list needs **one**
  candidate when the card shows the volunteer button, and **two** otherwise. The button
  is shown when `allowVolunteer` is not `false` (it is on by default) **and** the
  assignment is the card's only question; on a questionnaire it is not rendered, so it
  does not count there. An empty list is refused in every case
  (`candidates: 'conversation_members'` is unchanged). Single choice, multiple choice
  and ranking keep their minimum of two options.
- A volunteer click is accepted exactly where the button is shown; a crafted one on a
  questionnaire is refused (before, only `allowVolunteer: false` refused it).
- **The error line of a refused submission survives the refresh.** One live click on
  "Antwort senden" without a selection came back as the plain question card. The server
  did answer that click with the card and "Bitte eine Option wählen." (and always has);
  what replaced it is not proven. The likely cause: the client asks for the person's
  view (`refresh`) after it received a card, and that answer was the plain card. The
  adapter now remembers a person's refused submission for ten minutes and answers the
  refresh with the same card, values and error line; a valid answer or "Ändern" ends
  it. Kept in memory only.
- No contract change; `compat.core` unchanged.

## 0.38.3

Posted question cards and the meeting state survive a restart. The instance restarts on every deploy; a vote
that spanned one left a card with live inputs that could neither be closed nor checked.

- **Stored**: every posted question card is written to the table `teams_question_cards`
  on the graph pool (bot, card id, conversation, message id, proposal id and version,
  the card, closing time, state, the closed view). The registry reads through to it on
  a cache miss, so `updateCard` and clicks work after a restart.
- **A click is read against the stored card only.** The buttons no longer carry the
  card; a card in a click's data is ignored. A card id this bot has no record of
  posting gets "Diese Abstimmung ist nicht mehr aktiv." and emits nothing. (0.38.0 read
  such a click against the card it carried.)
- **The table is created by the plugin** on first use (`CREATE TABLE IF NOT EXISTS`):
  this repository has no migrations, and `teams_conversation_refs` is a kernel
  migration. The DDL is exported as `QUESTION_CARDS_DDL` should the kernel take it over.
- **Pooler-safe**: single autocommit statements only; no transaction blocks, advisory
  locks, LISTEN, prepared-statement names or temp tables.
- **Expiry**: a card is kept 14 days after its closing time (or after it was closed),
  60 days when it has no closing time; expired rows are deleted at most once an hour.
- **Degrades, and says so**: without a pool, without the right to create the table, or
  when a write fails, cards are kept in memory and one log line names the consequence.
- Cards posted by 0.38.0 / 0.38.1 are not in the table: after the update they answer
  "nicht mehr aktiv" and cannot be closed by `updateCard`.
- Still in memory only: a person's own-answer view. After a restart a refresh shows the
  question card again; the engine holds the answer.
- **Meeting state stored too** (table `teams_meeting_states`, same rules): whether a
  meeting runs in a chat is what the bot saw (start, join, end), and since 0.38.2 the
  snapshot says `online` only then. With the state stored, a deploy during a meeting
  no longer turns it into a plain chat, and the first event after a restart continues
  the stored meeting. A stored "running" is believed for twelve hours after its last
  start or join; older than that (an end event that was missed) it is unknown, and
  unknown is reported as `chat`.
- `compat` is unchanged (`core >=1.51.0 <2.0`).

## 0.38.2

Rollout defect D24: the facilitator's proactive posts (handshake, reminder, notice)
showed **no AI marking at all** in Teams. Since 0.36.6 the send providers declared that
Teams labels natively, so the kernel added no disclosure sentence, and the adapter
stripped the sentence elsewhere; but the platform label was never seen on any message of
this plugin. What had been read as "the label" on turn answers is the answer card's own
"✨ AI-generated" chip.

- **Every agent post is visibly marked again.** New setup switch
  `teams_native_ai_label` ("AI marking: rely on the Teams label"), **off by default**.
  Off: the providers do not declare `supports.aiLabel`, so the kernel adds the
  instance's disclosure sentence to an agent's own posts; routine deliveries and long
  plain-text answers keep the sentence. On (only after the label was seen in a client):
  the 0.36.6 behaviour, label only.
- **The label entity now has Microsoft's shape.** It is sent with `"@id": ""`, as
  Microsoft's Teams SDK does for `addAiGenerated()`; this plugin sent it without. That
  is the one difference found; whether it is why the label did not show is not proven.
- **Unchanged:** answer cards keep their own chip and drop the sentence. The entity is
  attached to every message in both modes.
- **Debug capture:** with `TEAMS_LOG_OUTGOING_ACTIVITIES=1` every outgoing activity is
  logged as JSON with the path it took (`turn`, `proactive`, `direct`, `update`).
- **Tests** pin the proactive activity against the reply in a turn, field by field, and
  the entity against Microsoft's SDK shape; one test per send path and mode.
- **Live checklist:** six items (A1 to A6) in `docs/facilitator-live-verification.md`.
- `compat` is unchanged (`core >=1.51.0 <2.0`).

Also in this version (rollout defect D26): **a meeting chat is `chat`, not `online`,
unless a meeting is running.** The capability snapshot reported `online` for every
meeting chat at any time; an engine reads `online` as "a meeting is running". Now
`online` only between a meeting's start (or a participant join) and its end, as this
bot saw it; `chat` before, after, and when the state is unknown. A leave event no
longer marks a meeting as running. Microsoft documents no way to read the running
state on demand; it is kept in memory, so after a restart during a meeting the
snapshot says `chat` until the next join or start.

While the switch is off, a client that does render the label shows label and sentence
on the same message. Still without a visible marking of their own in both modes: the
blocking choice card, the approval card, Conductor reminders, and cards posted without
any text.

## 0.38.1

Two checks against the kernel's final question card contract (byte5ai/idaria#2105).

- **`updateCard` touches only a question card the same bot posted.** The kernel keeps no
  record of posted cards and checks identity and subscription only. The adapter looked
  the message up only to pick the card's language, and would have sent the update for
  any message id: Teams refuses another bot's message, but this bot's own text message
  would have been replaced by a card. Now the id must be a card that this bot posted in
  this conversation; anything else is `unreachable` (`not_permitted`) and no request is
  made. A corrected card must keep its `cardId`.
- **Consequence:** the cards are remembered in memory. After a restart of the Teams
  channel an update of an earlier card is refused, and the engine's result text in the
  chat is what people see.
- **Emitted answers checked against the kernel's reader.** No change was needed: every
  form's `card_answer` passes the kernel's `readCardAnswerFields` unchanged. A test now
  feeds each form through a copy of that function, and compares the copy with the
  kernel source where a kernel checkout with the contract is present.
- `compat` is unchanged (`core >=1.51.0 <2.0`).

## 0.38.0

Question cards: votes and structured input in Teams as Adaptive Cards (kernel spec B
§6.1, byte5ai/idaria#2089; design note "Design: questionnaire cards in Teams"). Additive:
the 0.36.0 poll and chat ballots work as before, and the plugin compiles against the
channel-sdk of the kernel's main branch as well as the newer one. The contract types are
mirrored in `kernel-types.ts` until the kernel publishes them.

- **Six forms on one card type** (`TargetedMessage.card`): single choice, multiple
  choice, ranked vote (one dropdown per place), consent (agree / object with a reason),
  assignment (people picker of the conversation or a given list, plus "Ich übernehme
  das"), free text (`append` for collecting ideas, `replace` for one statement). A
  questionnaire is up to five questions on one card. Adaptive Card 1.5, `Action.Execute`.
- **Declared**: `supports.card` with exactly the six kinds, five questions and `update`.
  `number` and `date` are in the contract and not built; a card with one is refused.
- **Typed answers**: one `card_answer` event per accepted submission with `proposalId`,
  `proposalVersion`, `answers[]` and `answererVerified`. The author is who Teams says
  clicked.
- **Own answer for the clicker only**: the click is answered with a card that shows the
  person their answer and "Ändern". The posted card is not touched: no names, no running
  tally for the group.
- **`updateCard`**: the engine replaces the posted card with its closed form (its result
  lines, no inputs) or with a corrected open card, on the stored message id, as the bot
  that posted it.
- **Every rule on the server**: required answers, unknown options, a place used twice,
  an objection without a reason, too long a text. A refused submission emits nothing and
  comes back as the same card with the values kept and the reason shown.
- **Forged or stale clicks**: another conversation, an earlier proposal version, a
  closed card, a passed closing time, another bot, an author named in the data. None of
  them is recorded.
- **AI label** on the posted card and on every update (one marking per message).
- **Live checklist**: thirteen items for everything Microsoft's pages do not state
  (`docs/facilitator-live-verification.md`, "Question cards").
- `compat` is unchanged (`core >=1.51.0 <2.0`).

Not verified: nothing was clicked in a Teams client. Not built: a card in a direct
message, the step-by-step questionnaire, an own-answer view that survives a restart.

## 0.37.0

Roster status as the kernel spec defines it (spec B §5.5, byte5ai/idaria#2091, issue
#43). Independent of the kernel: every new field is additive, and the plugin compiles
against the channel-sdk of the kernel's main branch (0.3.1) as well as the newer one.

- **Roster status.** `getRoster` answers with `status` (`complete`, `partial`,
  `unknown`), `readAt` (when the platform answered) and, when not complete,
  `statusDetail`. `partial` stays and is true unless the status is `complete`.
- **An unreadable roster is `unknown`, never an empty list.** A failed read used to
  come back as "no members" (and the pages already read were discarded). Now nothing
  read is `unknown`, a read that failed part way is `partial` with what was read, and a
  read that comes back empty is `unknown` too.
- **`fresh: true`** bypasses the cache and reads now. A failing fresh read answers
  `unknown`; it does not fall back to the cached list.
- **Cache**: a `complete` list is kept five minutes as before; a `partial` or `unknown`
  read only thirty seconds. A cached answer keeps the time of its read.
- **Address fields**: `email` and `userPrincipalName` of a member are passed on whenever
  the member list sends them (they already were; now covered by a test and documented).
  Nothing is derived when the platform sends none.
- **Compiles against the older SDK again.** 0.36.6 did not typecheck against the
  kernel's main branch (`supports.aiLabel` was unknown there). The capability
  declarations no longer depend on the installed SDK's type, and
  `scripts/typecheck-against-sdk.mjs` checks the plugin against any SDK checkout.
- **Live run recorded**: `docs/facilitator-live-verification.md` holds the results of
  the run of 2026-11-18 per owner step and scenario, with what was not run.
- `compat` is unchanged (`core >=1.51.0 <2.0`).

Terminology (`docs/terminology.md` of the kernel), user-visible texts only:

| Where | Before | Now |
|---|---|---|
| manifest description | "First-Class-Channel für idaria" | "Kanal für idaria" |
| setup guide, en | "Multiple bots"; "several Teams bots — one … per idaria agent" | "Several channel identities"; each bot is the **channel identity** of one agent |
| setup guide, de | "Mehrere Bots" | "Mehrere Kanalidentitäten"; jeder Bot ist die **Kanalidentität** eines Agenten |
| field label `teams_bots` | "Teams Bots (JSON)" | "Teams-Kanalidentitäten (Bots, JSON)" (en guide: "Teams channel identities (bots, JSON)") |
| field help `teams_bots` | "Bot-Identitäten" | "Kanalidentitäten (ein Bot je Agent)" |
| Tool-Trace help | "sub-agents" / "Sub-Agenten", "Tools" | "internal helpers" / "interne Helfer", "Werkzeuge" |
| Direct-line help | "consulted specialist" / "konsultiertem Spezialisten" | "consulted agent" / "befragtem Agenten (Rückfrage)" |
| de texts | "User", "operator-freundlich", "Operator-UI", "Endanwender" | "Nutzer", "für Administratoren lesbar", "Administrationsoberfläche", "Nutzer" |
| de texts | "dieser Channel", "der Channel", "Teams-Channel" | "dieser Kanal", "der Kanal", "Teams-Kanal" |
| playbook, de | "delegiert … an den zentralen Orchestrator" | "… an die Agentenlaufzeit des Kerns" |
| README | "delegated to the shared Conductor/orchestrator"; "the orchestrator's `chatAgent` capability" | "handed to the kernel's agent runtime"; "the agent runtime's `chatAgent` service" |

Not renamed: the config key `teams_bots` and the route `/api/teams/<botSlug>/messages`
(identifiers of existing installs), product names ("Azure Bot", "Bot Framework"), and
the button labels on answer cards ("Memory-Auswirkung", "Konsultiert", "Tool-Trace"),
which are card texts in code and belong to a separate change.

## 0.36.6

One AI marking per message (kernel byte5ai/idaria#2098, `@idaria/channel-sdk` 0.3.2). In
Teams that is always the "AI generated" label and never the disclosure sentence.
**Install this before the kernel with #2098 is deployed**: without the declaration below
that kernel adds the sentence to the first own-identity post, next to the label.

- **Declared**: both send providers state `supports.aiLabel: true`, so the kernel adds no
  disclosure sentence to posts and private reminders sent as an agent's own identity.
- **Routine deliveries and approvals** (`publishProactiveSend`): a routine delivery was
  posted with the folded sentence and without the label. The sentence is now stripped and
  the label attached, for the routine card and the plain-text fallback; the approval card
  and Conductor reminders get the label. Moved into `teamsRoutineDelivery.ts`.
- **`NO_REPLY` with a folded sentence** is still dropped, for a routine delivery and for a
  turn answer. With the sentence behind it the sentinel was no longer the last line and
  the delivery would have been posted.
- **Log**: the lines for edit / delete / reaction, `recorded for the engine`, `drop
  non-mention` and meeting events print the full conversation id (they cut it at 24
  characters, which hid the thread part of a channel id).
- `compat` is unchanged (`core >=1.51.0 <2.0`).

| Send path | What arrives from the kernel | What Teams shows | Test (`tests/teamsAiMarking.test.ts` unless named) |
|---|---|---|---|
| Turn answer (card) | text with the sentence folded in, `aiDisclosure` | label; sentence stripped | "a model answer with the folded sentence" |
| Fixed refusal / "not set up" answer of a facilitator | same shape as a model answer | label; sentence stripped | "a fixed refusal of the facilitator" |
| Turn answer, disclosure turned off | text, no `aiDisclosure` | label | "an answer without a disclosure" |
| Long turn answer (several plain messages) | as a turn answer | label on the first part; sentence stripped | "a long answer that is posted as plain text" |
| Blocking choice card | question, options | label | "a blocking choice card" |
| `NO_REPLY` answer, also with the sentence behind it | sentinel | nothing is posted | "a NO_REPLY answer stays silent" |
| Proactive text (`sendToConversation`) | text without the sentence, because `supports.aiLabel` is declared | label | "both providers declare the label" |
| Poll card (`sendToConversation`) | poll | label | same test |
| Private reminder (`sendToUser`) | text without the sentence | label | same test; `teamsOutboundAsOwnBot.test.ts` |
| Routine delivery, card | text with the sentence folded in, `aiDisclosure` | label; sentence stripped from the card body | "a routine delivery as a card" |
| Routine delivery, plain text | same | label; sentence stripped | "a routine delivery as plain text" |
| Conductor reminder (`{ text }`) | text, no `aiDisclosure` | label | "a delivery without aiDisclosure" |
| Approval card | deterministic text | label | "an approval card" |
| `NO_REPLY` routine answer | sentinel | nothing is posted | "a NO_REPLY routine answer is still dropped" |
| Streaming | does not exist: the adapter calls `chat()` and posts the final answer | n/a | n/a |

Not marked: the adapter's own fixed texts and side cards in a turn (card-click
acknowledgements, error texts, recalled-context, slot, consent and routine-list cards).

## 0.36.5

From the first live facilitation in a Teams meeting chat (2026-11-18).

- **Roster as the asking agent's own bot.** The handshake's participant list was empty:
  the roster was looked up without a bot, i.e. as the instance's default bot, which is
  not in a facilitator's chat. `getRoster(conversationId, { asChannelKey })`
  (`@idaria/channel-sdk` 0.3.2) now resolves the conversation reference of exactly that
  bot and reads the members with that bot's credentials; `self` is that bot. A bot
  without a reference in the conversation gets `undefined`, never another bot's view.
  Without `asChannelKey` the behaviour is unchanged.
- **The roster cache is per bot and conversation.** It was per conversation, so one
  bot's refused (empty) read could be served to another bot in the same chat for five
  minutes.
- **Channel threads**: the members are asked for the channel (the bare id), also when a
  post into a thread resolves mentions.
- **One log line on every roster path**: `[teams-roster] roster conv=… as=… fetched
  count=N`, `no reference: …`, or `refused status=… detail=…`.
- **AI label on everything posted as an agent identity.** Posts through
  `sendToConversation` and `sendToUser` (engine posts, polls, private reminders) carried
  no "AI generated" label; only turn answers did. Every such message activity now
  carries the label entity once. No disclosure sentence is added to the text.
- **The turn origin names the speaker** (`TurnOrigin.speaker`, channel-sdk 0.3.2):
  `{ kind: 'teams-aad', id: <Entra object id>, displayName? }` from `activity.from`.
  Omitted without an Entra object id. The kernel builds `callerUserRef` from it, so a
  facilitator can name who started a facilitation. `channelIdentity` is still not set.
- `compat` is unchanged (`core >=1.51.0 <2.0`).

Not verified live: the member read on the bare channel id for a thread.

## 0.36.4

A facilitation could not be started from Teams: the engine asked the readiness check
about `28:<appId>-19:meeting_…@thread.v2`, an id the kernel had cut out of this channel's
session scope (`teams-<botKey>-<conversation id>` for a bot with its own identity). Graph
answered 400 and no conversation reference exists under such an id.

- **The turn origin states the channel-native conversation id** (`channelConversationId`):
  `activity.conversation.id`, unchanged. It is the id this channel uses for conversation
  references, the subscription lookup, message events and posts.
- **A facilitation in a team channel belongs to the thread it was started in.** A channel
  message's conversation id is `19:…@thread.tacv2;messageid=<root>`; that per-thread id is
  used everywhere towards the kernel. Replies in the thread arrive under it, a post for it
  goes into the thread, and a new root post in the channel is another conversation. A
  thread the bot holds no reference of its own for is reached through the channel's
  reference.
- **Graph never sees a thread id.** Readiness and consent repair of a channel address the
  team (`channelData.team.aadGroupId`, or the id stored with the reference; now kept per
  channel, not per thread). A chat is addressed by its plain id.
- **Consent repair works for a team install** as well (`/teams/{id}/installedApps/{id}/upgrade`,
  needs `TeamsAppInstallation.ReadWriteAndConsentForTeam.All`). It answered
  `unsupported_conversation` before.
- **A bot-key-prefixed conversation id is refused by name**: readiness, consent repair and
  the conversation send answer `unsupported_conversation` / `no_binding` with a message
  that names the id and the cause, without asking Graph, and log it once.
- **Tests on real shapes**: the simulated activities carry the ids and `channelData` keys
  captured live on 2026-11-18, and the scenario suite runs a facilitation in a channel
  thread and in a meeting chat with bot-qualified session scopes.
- `compat` is unchanged (`core >=1.51.0 <2.0`).

Not verified live: a human reply inside a channel thread (handled as documented: same
conversation id as the root post), the post into a thread, and the team consent upgrade.

## 0.36.3

A facilitator refused every mention in a team channel or a group chat ("I am a moderator,
not an assistant … add me to the group chat"), before the model ran. The turn origin this
channel sends carried no `conversationType`, and the kernel treats a turn as a group turn
only on a positive `conversationType: 'group'`. Other agents were not affected: only the
facilitator wrapper reads the field.

- **Turn origin states group or direct** (`teamsTurnOrigin`): `channel` and `groupChat`
  (a meeting chat is a `groupChat`) are `group`, `personal` is `direct`. Without a type,
  `conversation.isGroup === true` counts as `group`; anything else stays unstated. Both
  paths that start a turn (inline and the detached card-click continuation) build the
  origin there.
- **Tests**: the origin per conversation kind, checked against a copy of the kernel's
  `isGroupTurn` (compared with the kernel source where a checkout is present), and a
  scenario in which a mention in a group chat, a channel and a meeting chat reaches the
  turn with a group origin.
- `compat` is unchanged (`core >=1.51.0 <2.0`).

## 0.36.2

An agent app built from the template could not be installed into a team: Graph's team
consent check refuses `FileStorageContainer.Selected.Group` (`400`, found by a live
bisect on 2026-11-18). The permission had been in the template since 2026-08-25 and
nothing used it. Chat installs were not affected.

- **Removed** `FileStorageContainer.Selected.Group` from
  `appPackage/manifest.json.template`. The four meeting permissions stay; the template
  requests ten RSC permissions. `appPackage/TEMPLATE_REVISION.txt` is 3.
- **Consent repair follows the published definition**: `repairConsent` now also upgrades
  an install whose version differs from the published one, and sends exactly the set of
  the current definition. It answers `package_outdated` while the catalog still holds an
  app from an earlier template revision. Before, an install from the revision 2 package
  with all chat permissions granted was `not_needed` and would have stayed
  `package_outdated` for good.
- **Existing installs** from 0.36.0 / 0.36.1 (app version `1.2.<n>`) are reported as
  `package_outdated` until the app is published again and the consent repaired.
- **Test**: the template's RSC list is pinned against the permissions that were installed
  live into a team and a chat. A new permission has to be installed once into a test team
  and a test chat first (`docs/facilitator-live-verification.md`, "RSC permissions:
  install proof").
- `compat` is unchanged (`core >=1.51.0 <2.0`).

## 0.36.1

0.36.0 could not be installed and was withdrawn: the kernel's plugin zip ingest refuses
extension-less files, and the package contained `appPackage/TEMPLATE_REVISION`
(`422 zip.forbidden_extension`, on every kernel). 0.36.1 is 0.36.0 with that fixed.

- **Renamed** `appPackage/TEMPLATE_REVISION` to `appPackage/TEMPLATE_REVISION.txt`,
  same content (`2` and a newline). The plugin reads the new name; the old file is no
  longer shipped.
- **Packaging test**: every entry of the zip that `npm run package` builds is checked
  against the kernel ingest's rules (extension allowlist, the `appPackage/` and `ui/`
  exceptions, extension-less names, symlinks, escaping paths).
- `compat` is unchanged (`core >=1.51.0 <2.0`).

## 0.36.0

Native facilitators (byte5ai/idaria#2043; #43 and the baseline of #44). Needs the
kernel with `@idaria/channel-sdk` 0.3.0 for the new behaviour; every kernel member is
feature-detected, on an older kernel nothing changes.

- **Every message in a moderated chat**: a bot that holds a message subscription for
  a conversation (`isAllMessagesSubscribed`) emits each human message as a message
  event with the author Teams states, instead of dropping it at the mention gate. The
  adapter starts **no chat turn** in such a conversation, not for a mention either:
  the engine drives every turn. An empty answer is never posted and never replaced by
  the "no answer came back" text, also when only the AI disclosure sentence or
  follow-up buttons are left of it (the kernel empties the answer of the mention that
  opens a facilitation). The subscription is per bot and conversation: other bots in
  the same chat keep the gate, chats nobody moderates behave as before.
- **Edits, deletions, reactions, card answers**: emitted as `edited` / `deleted` /
  `reaction` / `card_answer`, keyed on the message id, the revision counted per edit.
  Each such activity is logged with its `eventType` and ids.
- **Readiness check** (`teamsReadiness.ts`): runs with the instance's Graph client
  (the Microsoft 365 integration's registration), because the per-agent bot
  registrations hold no Graph permissions. Ready = installation row for the bot's app
  and a grant with `clientAppId` = bot app id and `ChatMessage.Read.Chat` (team:
  `ChannelMessage.Read.Group`); can-post = own conversation reference plus the last
  send result. `repairConsent` upgrades an install that lacks the grant
  (`installedApps/{id}/upgrade` with the full consented set).
- **Restart**: a subscribed conversation needs no new `bot_added` after a middleware
  restart. The subscription is asked from the kernel per message, the roster is
  fetched per call, the conversation reference comes from `teams_conversation_refs`,
  and the team of a channel (needed by the readiness check) is now stored with that
  reference. Without a database pool the references are memory only, as before.
- **Posts as the own bot**: real @mentions resolved from the roster by Entra object
  id; text and card are separate activities, the outcome carries `messageId` and
  `cardMessageId`.
- **Declared send capabilities**: the conversation send provider declares
  `supports: { asChannelKey, mentions, poll }` and the targeted send provider
  `supports: { asChannelKey }`. The kernel only uses a send option a provider declares;
  without it every own-identity post is answered with `no_identity`. Message and
  session events carry the plugin's own catalog id and channel type.
- **Direct messages as the own bot**: `sendToUser(…, { asChannelKey })` uses that
  bot's own 1:1 or creates it by Entra object id (first contact, also after a
  restart). `403 ForbiddenOperationException` → `app_not_installed`, `403` with
  `MessageWritesBlocked` → `blocked`, neither retried; 429 / 412 / 502 / 504 retried
  with backoff. Never another bot, no default-bot fallback. Without `asChannelKey`
  unchanged.
- **Meetings (#44)**: meeting chats follow the same subscription rule; poll card with
  `Action.Execute` (`teamsPollCard.ts`), answers arrive as `card_answer` with
  `answererVerified` false for a participant without an Entra identity. Meeting start,
  end and participant join / leave are passed to the kernel as session events
  (`teamsMeetingSessions.ts`, `core.emitSessionEvent`, feature-detected) and a fresh
  capability snapshot is pushed at start and end. The snapshot
  (`teamsMeetingSource.ts`) declares `presence` only while it is proven: a scheduled
  meeting is running, a join or leave event arrived for it, and the install holds both
  meeting permissions (read from Graph). Meet-now and calls keep chat and cards.
  `reactions`, hand raise and audio are never declared. Targeted in-meeting
  notification is not built (it needs a web page of the app).
- **App package**: the template requests `OnlineMeeting.ReadBasic.Chat`,
  `OnlineMeetingParticipant.Read.Chat`, `OnlineMeetingNotification.Send.Chat` and
  `ChannelMeeting.ReadBasic.Group` (eleven RSC permissions of sixteen allowed).
  `appPackage/TEMPLATE_REVISION` is 2; the kernel builds the agent app version as
  `1.<TEMPLATE_REVISION>.<identity revision>`. An install from an earlier package is
  reported as `package_outdated` by the readiness check. Agent apps installed
  from the earlier package keep their consent set until `repairConsent` upgrades the
  install; that is fine for agents that do not use meeting events. Participant events
  additionally need a manual per-app setting in Developer Portal.
- **Tab configuration page**: adding an agent app to a channel from the Teams app
  dialog opens `/p/channel-teams/tab-config`. For an agent without plugin surfaces the
  picker was empty, so Save never enabled and the install looked failed although it had
  succeeded. The picker now always offers the plugin overview, Save is enabled, and the
  page says that a tab is optional and the agent is already added. The app package
  template is unchanged (`configurableTabs` stays; the tab catalogue needs it).
- **Docs**: `docs/teams-meeting-apis.md` (findings per topic, each labelled live /
  docs / simulated / open, with sources) and `docs/facilitator-live-verification.md`
  (owner steps M1 to M6 and the scenario walk-through).
- **Verification status.** There is no Teams test tenant. The tests run against a
  simulated Bot Framework, Bot Connector and Graph. Confirmed live in the byte5 tenant
  on 2026-11-18, with the builds running that day: delivery without mention in group
  chats, in a team channel and in a scheduled meeting chat; the Graph readiness reads;
  the DM error bodies and that team membership counts as installed; the tenant RSC
  setting. Still open, because they need this build on an instance: edit / delete /
  reaction events under RSC, the returned message id, the meeting events, the portal
  subscription and the consent upgrade (M2, M3, rest of M4 and M5).
- Limits: the edit revision the adapter sends is a hint (the kernel assigns the stored
  one); a team channel can be
  checked only after the bot received an activity from it.

## 0.35.0

Der Plugin-Katalog der Teams-Tabs läuft über den Kernel-Modus
`auth: 'teams-sso'` (byte5ai/idaria#1620) statt über die eigene Token-Prüfung.

- **Router getrennt**: `/p/channel-teams/hub` und `/tab-config` sind
  datenfreie Hüllen mit `auth: 'public'` (`createTeamsUiShellRouter` — die
  Factory bekommt den Katalog gar nicht erst). Der Katalog
  `/p/channel-teams/catalog` ist ein eigener Router mit `auth: 'teams-sso'`
  (`createTeamsCatalogRouter`); der Kernel leitet an das längste lebende
  Präfix weiter, die URL der Seiten bleibt unverändert.
- **Prüfung im Kernel**: RS256 gegen Entra-JWKS, Tenant + App-ID eines Bots
  dieser Installation, `api://`-Audience-Host des Deployments, Teams-/M365-Client,
  delegiertes Token eines Tenant-**Members** (Gäste und App-only abgelehnt),
  Laufzeit. Neu gegenüber 0.31.0: B2B-Gäste sehen den Katalog nicht mehr.
- **Fail-closed**: Erste Middleware des Katalog-Routers antwortet
  `401 {"code":"auth.teams_sso_required"}`, wenn `req.teamsSsoUser` fehlt —
  ein Bearer-Header allein öffnet nichts.
- **Entfernt**: `src/teamsTabAuth.ts` (eigener Verifier) samt Exporten
  (`createTeamsSsoVerifier`, `bearerToken`, `TeamsSsoError`, …) und
  `login.microsoftonline.com` unter `network.outbound` (nur für den
  Schlüssel-Abruf des Verifiers deklariert; der Graph-Client nutzt es nicht
  über `ctx.http`). `createTeamsUiRouter` ist durch die beiden neuen
  Factories ersetzt.
- **Manifest**: `compat.core` `>=1.51.0 <2.0` (plugin-api mit `'teams-sso'`).
  `permissions.public_paths` bleibt `"/p/channel-teams"` — der Katalog liegt
  darunter, die bestehende Freigabe gilt weiter.
- Die `href`s im Katalog kommen weiter aus den `uiRoutes`-Deskriptoren der
  Plugins (`/p/<slug><path>`); Plugins nach #1620 zeigen dort auf ihre
  Teams-Hülle (`/teams/<page>`).
- Tests: `teamsUiRouter.test.ts` (Hüllen ohne Daten, Katalog 401 ohne
  `req.teamsSsoUser` und mit bloßem Bearer, 200 mit Kernel-User, Manifest).
  `teamsTabAuth.test.ts` entfällt mit dem Verifier.

## 0.34.0

- **People directory** (`teamsPeopleDirectory.ts`): registers the kernel's
  `PeopleDirectoryProvider` for `teams` (feature-detected —
  `core.registerPeopleDirectoryProvider?.`), so Conductor human steps can
  resolve a person named in prose to a routable address. Graph
  `GET /users?$search` under the default bot's app registration,
  filtered to enabled `Member` accounts of the bot's tenant; `principalRef` =
  mail lowercased = the channel binding key (mail-less users are skipped — UPN
  never binds).
  Requires the **`User.Read.All` application permission** (admin consent);
  401/403 → `not_configured` (the kernel surfaces a *partial* result, nothing
  breaks). `TeamsGraphResolver.searchUsers()` + `GraphRequestError` (status
  on Graph failures) added.

## 0.33.0

Buttons auf der Antwort-Card per Plugin-Einstellung ein- und ausschaltbar.

- **Sieben neue Boolean-Setup-Felder** (`teams_card_*`, Standard jeweils an):
  `teams_card_tool_trace` (🔧 Tool-Trace), `teams_card_memory_disclosure`
  (🧠 Memory-Auswirkung), `teams_card_privacy_receipt` (🛡 Privacy Guard),
  `teams_card_fresh_check` (🔄 Fresh Check), `teams_card_follow_ups`
  (💡 Nächste Varianten), `teams_card_direct_line` (💬 Direkt mit <Agent>),
  `teams_card_verbosity_steps` (🔽 Kürzer / 🔼 Mehr Details). Ohne gesetzte
  Werte rendert die Card unverändert zu 0.32.0.
- **Was ein Schalter tut**: Button *und* zugehöriger aufklappbarer Abschnitt
  (bzw. Überschrift + ActionSet bei den Folgevorschlägen) entfallen gemeinsam —
  nie ein Button ohne Ziel, nie ein verwaister Container. Dieselben Schalter
  gelten für die Mini-Cards des Long-Answer-Fallbacks (> 25 KB).
  `buildFollowUpsOnlyCard` liefert dafür jetzt `undefined`, wenn nichts zu
  zeigen ist.
- **Bewusst nicht schaltbar**: Rückfrage-, Topic-, Freigabe-, Slot-Picker-,
  Consent-, Routine- und Agenten-Apps-Cards (ihre Buttons beenden einen
  Ablauf) sowie alle Status-Chips (✨ KI-Kennzeichnung nach AI Act Art. 50,
  Prüf-Badge, 🗄 Originaldaten, 🔎 Konsultiert, 💬 Direkte Antwort). Der
  Direct-Line-Schalter entfernt nur die Buttons, der Konsultiert-Chip bleibt.
- **Nur Ausblenden**: Die Daten hinter einem Button (Folgevorschläge,
  Privacy-Receipt, Trace, Memory-Capture) erzeugt der Kernel weiterhin — ein
  Schalter spart keine Tokens.
- **Mechanik**: `src/teamsCardFeatures.ts` (Typ, Defaults, Key-Map, toleranter
  Boolean-Parser für `true/false` und `"true"/"false"`), neues Feld
  `features` auf `BuildAnswerCardInput`, Auflösung einmal in `activate()`
  (der Kernel re-aktiviert das Plugin beim Speichern der Config), Log-Zeile
  mit den deaktivierten Schaltern. **Gilt für neue Antworten**: Click-Handler
  bleiben ungeändert, bereits gepostete Cards behalten ihre Buttons und
  funktionieren weiter. Mögliche Fortsetzung: ein Kernel-Hinweis, der bei
  ausgeschalteten Folgevorschlägen das `suggest_follow_ups`-Tool gar nicht
  erst laufen lässt (spart dann auch Tokens).
- Tests: `teamsCardFeatures.test.ts` (Parser, Resolver, pro Schalter an/aus,
  Byte-Identität ohne Config, alle aus, Fallback-Cards).

## 0.32.0

Kein Fallback mehr auf den Default-Orchestrator ohne Plugin-Zuordnung
(byte5ai/idaria#1598).

- Wenn der Kernel-Resolver für einen Chat **keinen** Agenten liefert (er lehnt
  ab oder wirft), antwortete der Bot bisher über den `chatAgent@1`-Default. Der
  hat keine Plugin-Zuordnung pro Agent und damit die Tools **aller** Plugins.
  Jetzt wird der Turn verweigert, und der Bot antwortet: „Diesem Chat ist kein
  Agent zugeordnet. Bitte wende dich an deinen Administrator."
- Das gilt auch für Karten-Klicks und abgesetzte Turns, die den Agenten später
  erneut auflösen: Liefert der Resolver dort keinen Agenten, wird der Turn
  ebenfalls verweigert.
- Installationen ohne Resolver (Single-Agent, kein Postgres) verhalten sich wie
  bisher.

## 0.31.0

Teams-Tabs laden wieder (Folge von byte5ai/idaria#1596 / #1608): Seit der Kernel
`/p/…`-Routen mit `auth: 'session'` hinter die idaria-Session stellt, antworteten
`/p/channel-teams/hub` und `/tab-config` in Teams mit 401 — Teams lädt sie ohne
unser Session-Cookie.

- **`auth: 'custom'` + `permissions.public_paths: ["/p/channel-teams"]`**: Der
  Router läuft nicht mehr durch das Session-Gate, sondern über den
  Public-Path-Mount des Kernels — erst, wenn der Operator den Pfad freigibt.
- **Eigene Prüfung im Plugin**: `/hub` und `/tab-config` sind jetzt datenfreie
  Hüllen. Den Plugin-Katalog liefert nur der neue JSON-Endpunkt `/catalog`, und
  der antwortet 401 ohne gültiges **Teams-SSO-Token**
  (`authentication.getAuthToken()`, Ressource = `webApplicationInfo` des
  App-Pakets). Geprüft werden RS256-Signatur gegen die Entra-Schlüssel, Issuer
  und `tid` (nur Tenants der konfigurierten Bots), Audience (App-ID eines Bots,
  `api://<host>/<appId>` oder blank), ausgestellt an einen Teams-/M365-Client
  (`azp`/`appid`), Laufzeit sowie ein delegiertes User-Token (`scp` + `oid`;
  App-only-Tokens zählen nicht). Der Tab-Kontext aus
  `app.getContext()` dient nicht zur Authentifizierung.
- **Ohne Abhängigkeit**: `node:crypto` (JWK-Import) + `ctx.http.fetch` (Egress
  über die Allow-List des Kernels). Schlüssel werden pro Tenant eine Stunde
  gecacht; ein unbekanntes `kid` löst höchstens alle 5 Minuten einen neuen
  Abruf aus, nach einem Fehlschlag gilt 60 s Backoff, parallele Anfragen teilen
  sich einen Abruf, und abgerufen wird nur für konfigurierte Tenants.
- **Wer den Katalog sieht**: jede angemeldete Person eines konfigurierten
  Tenants, auch B2B-Gäste. Der Katalog enthält nur Plugin-IDs, Titel und Pfade;
  die verlinkten Seiten prüfen selbst.
- **Manifest**: `login.microsoftonline.com` unter `network.outbound`
  (Schlüssel-Abruf).
- **Voraussetzung**: Die App-Registrierung muss eine API unter
  `api://<middleware-host>/<appId>` mit Scope `access_as_user` freigeben und die
  Teams-Clients vorab autorisieren (Setup-Guide, Abschnitt 5). Ohne das zeigt
  der Hub „Teams sign-in failed“ statt des Katalogs — nie Daten.
- Tests: `teamsTabAuth.test.ts` (v1/v2-Token, fremder Schlüssel, manipulierter
  Payload, `alg: none`, fremder Tenant ohne Schlüssel-Abruf, fremde Audience,
  falscher Issuer, abgelaufen, App-only, fremder Client, `kid`-Refetch-Floor,
  Fehler-Backoff + Single-Flight; Router: Hüllen
  ohne Katalogdaten, `/catalog` 401 ohne/mit gefälschtem Token, 200 mit
  gültigem).

## 0.30.0

Antworten, die Privacy Shield server-seitig gerendert hat, tragen jetzt auch in
Teams den Hinweis auf Originaldaten (Kernel-Seite: byte5ai/idaria #1402/#1407):

- **„🗄 Originaldaten aus dem System“** als Chip in der Statuszeile der
  Antwort-Card, neben „✨ AI-generated“ und dem Verifier-Chip. Gleicher Wortlaut
  wie das `SystemDataBadge` im Web-Chat. Die Werte setzt der Server unverändert
  aus dem Quellsystem ein; der Verifier-Chip bewertet weiter nur den Text des
  Modells drumherum.
- **Quelle**: `SemanticAnswer.answerSource === 'privacy-render'`, das der
  Kernel schon mitliefert, Teams bisher aber ignoriert hat.
- Beim Long-Answer-Fallback (> 25 KB, Text-Chunks statt Card) gibt es wie beim
  Verifier-Chip keine Statuszeile.
- Tests: `teamsCard.test.ts` (Chip mit/ohne Verifier, fehlt bei Modell-Antwort,
  übersteht die Größenstufen).

## 0.29.0

Antwortumfang pro Turn: zwei Buttons auf der Antwort-Card (Phase 3 des
Antwortumfangs; Kernel-Seite in byte5ai/idaria, nach #1369 und #1370):

- **„🔽 Kürzer“ / „🔼 Mehr Details“** stellen dieselbe Frage noch einmal, eine
  Stufe knapper bzw. ausführlicher auf der Skala `tldr · brief · standard ·
  detailed · max` — nur für diesen einen Turn; der nächste Turn läuft wieder
  mit der Agent-/Installationseinstellung. Am Rand der Skala fehlt der
  jeweilige Button.
- **Woher die Stufe kommt**: der Kernel meldet mit jeder Antwort
  `answerVerbosity: { effective, source }`. Ohne diese Angabe (älterer Kernel)
  gibt es keine Buttons; das Plugin liest das Feld strukturell
  (`readAnswerVerbosity`), weil das SDK, gegen das es kompiliert, es noch
  nicht kennt.
- **Mechanik wie Fresh Check**: `Action.Submit` mit `{ type: 'verbosity_step',
  level, originalMessage }`, Klick läuft losgelöst (`runOrchestratorTurnDetached`)
  mit erhaltener Historie und `answerVerbosity: level` im Turn-Input.
- Budget: über Teams' Card-Grenze fliegen zuerst die Größen-Buttons, dann die
  Direct-Line-Buttons. Beim Long-Answer-Fallback (> 25 KB, Card wird durch
  Text-Chunks ersetzt) reiten die Buttons auf der schlanken Direct-Line-Card
  mit — gerade eine `max`-Antwort braucht den Weg zurück zu „Kürzer“.
- Tests: `teamsCard.test.ts` (Buttons, Skalen-Rand, Payload-Parsing, kein
  Rendern ohne Stufe/Frage).

## 0.28.0

Teams liefert die Anwesenden für das mitgliederbezogene Gedächtnis
(byte5ai/idaria#1340, Kontextmodus `members`):

- **Der Roster gilt als vollständig**: `teamsBot.ts` reicht den
  Teilnehmer-Provider mit `completeRoster: true` an den Kernel. Erst damit
  löst der Kernel einen Gruppenchat zu einer Owner-Menge auf; ohne das Flag
  bleibt eine Gruppe „unbekannt“ und sieht kein mitgliederbezogenes Wissen.
- **Kein veralteter Roster als Publikum**: `TeamsRosterProvider.list` nimmt
  ein optionales `maxAgeMs`; für die Audience-Abfrage gilt 10 s statt des
  5-Minuten-Caches. Ein Neuzugang, dessen Membership-Event verloren ging,
  wird so spätestens nach 10 s mitgezählt — und sperrt das Wissen, das nicht
  auch seins ist.
- **Bots sind keine Anwesenden**: Roster-Einträge mit `28:`-ID tragen
  `kind: 'agent'` und zählen nicht zur Owner-Menge.
- **TurnOrigin**: jeder Turn nennt seinen Chat-Kontext (1:1 → `personal`,
  Gruppenchat → Konversation, Team-Kanal → Konversation + Team).
- Tests: `teamsRosterAudience.test.ts` (Cache vs. `maxAgeMs`, Bot-Markierung),
  `teamsTurnOrigin.test.ts`. `botbuilder` ist im Test-Bundle jetzt extern,
  damit ein Stub von `TeamsInfo` dieselbe Instanz trifft wie `dist/`.

## 0.26.2

Der Recheck-Klick nimmt sein Installationsziel nicht mehr aus der Karte
(byte5ai/idaria#1030):

- **`handleTeamsAgentAppsRecheck` leitet Team + Tenant nur noch aus der
  Submit-Activity ab** (`teamsBot.ts`). Der Zweig ist out-of-band — er
  antwortet vor dem Orchestrator, es hat also niemand vorher einen Principal
  etabliert — und `data` einer Adaptive Card ist client-editierbar. Der alte
  Fallback auf die durchgeschleiften `teamId`/`tenantId` machte damit jeden
  handgebauten oder wiedergespielten „🔄 Prüfen"-Klick zu einem frei wählbaren
  Ziel für `installAgentApps`, über Tenant-Grenzen hinweg. Ein Klick, dessen
  Transport kein Team-Scope trägt, wird jetzt abgelehnt (`'refused-unscoped'`
  plus eine erklärende Nachricht statt stiller Wirkungslosigkeit) — dasselbe
  Muster, mit dem `handleApprovalDecision` verweigert, wenn es den
  Antwortenden nicht bestätigen kann.
- **Das Scope steht gar nicht mehr auf der Leitung**: `AgentAppsRecheckValue`
  ist auf den Discriminator zusammengeschrumpft, `parseAgentAppsRecheckValue`
  verwirft jeden weiteren Schlüssel, und `buildAgentAppsResultCard` schleift
  nichts mehr durch (`BuildAgentAppsCardInput` braucht `teamId`/`tenantId`
  nicht länger — sie dienten ausschließlich diesem Round-Trip). Bereits in
  Kanälen liegende Karten tragen die beiden Felder weiter; der Parser ignoriert
  sie, alte Karten funktionieren also unverändert und die Werte werden nur
  nirgends mehr gelesen. `satisfies AgentAppsRecheckValue` an der
  Submit-`data` macht ein Wiedereinführen zum Compilerfehler.

## 0.26.1

Routine-Smart-Card-Klicks tragen ihren Principal (byte5ai/idaria#1029):

- **`actor` am `handleRoutineAction`-Aufruf** (`teamsBot.ts`, `plugin.ts`):
  Der Karten-Pfad wird out-of-band abgearbeitet und erreicht
  `runOrchestratorTurn` nie — also installiert nichts die Routinen-ALS, aus der
  der Kernel sonst `(tenant, userId)` liest, und er handelte ungescoped. Da die
  Karte die Routine-ID trägt, erreichte ein wiedergespielter Payload
  `pause`/`resume`/`trigger_now`/`delete` für jede Zeile; `trigger_now`
  liefert in die `conversationRef` der Routine, konnte also eine Nachricht in
  die Konversation eines fremden Tenants schieben.
  Übergeben wird jetzt derselbe Wert, den `captureRoutineTurn` auf dem
  Orchestrator-Pfad bekommt: Tenant aus `GRAPH_TENANT_ID`, User aus der
  gemeinsamen `userId`-Ableitung in `handleMessage` (`from.aadObjectId`, sonst
  `from.id`). Fehlt eine der beiden Hälften, entfällt `actor` komplett — ein
  halb gefüllter Principal wäre schlechter als der dokumentierte Fallback.
- Optional im Contract (`plugin-api >= 1.11.0`): ein älterer Kernel ignoriert
  den Zusatzschlüssel, ein neuerer bevorzugt ihn gegenüber der ALS. Damit
  bleibt dieses Release auf beiden Kernel-Ständen lauffähig.

## 0.21.0

Auto-Invite für Agenten-Apps (epic byte5ai/idaria#860, Wave W2 — Refs #20 #21
#22):

- **`teams_agent_apps[]` config surface** (`teamsAgentApps.ts`): JSON-Array
  `{agentSlug, teamsAppExternalId, teamsAppId?, displayName?}` — als echtes
  Array (Install-Registry) oder JSON-String (Setup-Wizard). Nur öffentliche
  App-IDs, Inline-Credentials werden hart abgelehnt (teams_bots-Präzedenz).
  Leeres/fehlendes Feld → Feature komplett aus, null Verhaltensänderung für
  Bestandsdeployments.
- **`TeamsAgentInstaller`** (`teamsAgentInstaller.ts`): installiert die
  gelisteten Agenten-Apps via `teamsProvisioner@1` (M365-Connector) in ein
  Team — nie eigene Graph-Calls. Katalog-Auflösung: konfigurierte
  `teamsAppId` → feature-detektiertes `getCatalogApp` (Connector >= 0.3.1,
  nie vorausgesetzt) → typisiertes `not-in-catalog`-Fallback. Fehler-Mapping
  ohne Throw auf dem Message-Pfad: 403 → Fallback mit `missingScopes` +
  Tenant-Negative-Cache (15 min TTL, Scope-Union), 409 `already-existed` →
  Erfolg, 429 → begrenzter Retry mit `Retry-After`-Hint; lange Hints
  (> 30 s) sind non-retryable (Backpressure-Vertrag des Connectors), ein
  gedrosselter Run short-circuitet die restlichen Apps (429 ist
  tenant-weit), Gesamt-Sleep pro Run gedeckelt (60 s Budget).
- **Onboarding-Hook** (`teamsBot.ts`): wird einer unserer Bots in ein Team
  eingeladen (`membersAdded`, Team-Scope mit `aadGroupId`), läuft der
  Installer und postet eine Ergebnis-Card. Frisch installierte Agenten-Bots
  unterdrücken ihr Default-Intro über den In-Memory-Marker (2 min TTL) —
  nur der installierende Bot postet die Summary (`bot_added` wird zu
  `members_added` herabgestuft).
- **Ergebnis-/Fallback-Card** (`teamsCard.ts`): pro App eine Statuszeile,
  unterscheidet explizit „Admin-Zustimmung fehlt" (mit Scope-Liste) von
  „nicht im App-Katalog"; Install-Deep-Links
  `https://teams.microsoft.com/l/app/<teamsAppId>` (nur öffentliche IDs)
  und „🔄 Prüfen"-Re-Check, der den Installer erneut ausführt und die Card
  in-place aktualisiert. Team/Tenant der Prüfung kommen transportseitig aus
  `channelData` — Card-Daten sind client-editierbar und zählen nur als
  Fallback.
- **Wiring** (`plugin.ts`/`manifest.yaml`): `teamsProvisioner@1` wird spät
  über die Service-Registry aufgelöst (bare key, CHANNEL_RESOLVER-Muster)
  und unter `optional_requires:` deklariert — ohne Connector degradiert das
  Feature mit einer Log-Zeile, die Aktivierung bleibt unberührt. Neues
  Setup-Feld `teams_agent_apps` (type string, wie `teams_bots`).
- **Setup-Guide/README**: Consent-Abschnitt für `AppCatalog.ReadWrite.All`
  + `TeamsAppInstallation.ReadWriteForTeam.All` (Admin-Consent-URL, REST-
  `appRoleAssignments`-Fallback, Restart-nach-Consent, Renewed-Consent-
  Regel) in beiden Sprachvarianten.
- Deploy-Hinweis: Katalog-Lookup ohne konfigurierte `teamsAppId` braucht
  den M365-Connector >= 0.3.1 (`getCatalogApp`, feature-detected); ältere
  Connector-Versionen degradieren sauber auf die Fallback-Card.

## 0.20.0

Multi-Bot-Fundament (epic byte5ai/idaria#860, Wave W0a — Refs #15 #16 #17 #18 #19):

- **`teams_bots[]` config surface**: eine Plugin-Installation betreibt mehrere
  Teams-Bots (eine Entra-App-Registration / ein Azure-Bot pro idaria-Agent).
  Jeder Eintrag: `{botSlug, appId, tenantId, appPasswordSecretRef, appType?,
  displayName?}`. Passwörter kommen ausschließlich als Vault-Secret-Referenz —
  inline `appPassword` wird hart abgelehnt. Slugs: `^[a-z0-9][a-z0-9-]{0,62}$`.
- **Legacy-Shim**: ohne `teams_bots` mappen die Scalar-Credentials der
  Microsoft-365-Integration (`microsoft_app_id` / `microsoft_tenant_id` /
  `microsoft_app_password`, App-Typ aus `MICROSOFT_APP_TYPE`, Default
  MultiTenant) unverändert auf `teams_bots[0]` (`botSlug: 'default'`) —
  bestehende Single-Bot-Deployments laufen ohne jede Änderung weiter.
- **Per-Bot-Routing + Aliasse**: `POST /api/teams/:botSlug/messages` dispatcht
  auf den CloudAdapter + Credential-Factory des jeweiligen Bots; unbekannte
  Slugs → 404 (`teams.unknown_bot`), nie ein Fallback auf fremde Credentials.
  `/api/messages` (Live-Legacy-Pfad) und `/api/teams/messages`
  (Manifest-Doku-Pfad) bleiben Aliasse des Default-Bots (`teams_bots[0]`).
- **Per-Bot Conversation-Ref-Persistenz**: `teams_conversation_refs` wird pro
  `(conversation_id, bot_app_id)` geschrieben (bot_app_id lowercase); Casing
  wird überall über den kanonischen `teamsBotKey()`-Helper normalisiert.
  Proaktive Sends mit Bot-Attribution, die auf keinen konfigurierten Bot
  zeigt, schlagen bei >1 Bot laut fehl statt unter fremder Identität
  zuzustellen (Single-Bot: Fallback für App-Registration-Rotation bleibt).
- **Migration-Hinweis**: Die Cross-Bot-Isolation der Conversation-Refs braucht
  die Kernel-Migration 0010 (byte5ai/idaria, `ADD COLUMN bot_app_id TEXT NOT
  NULL DEFAULT ''` + Composite-PK). Auf Prä-0010-Kerneln degradiert der Store
  featuredetektiert auf das alte Single-Key-Verhalten; bei >1 konfiguriertem
  Bot warnt die Aktivierung laut. Der plugin-seitige Backfill ist idempotent
  und nicht-destruktiv (nur `UPDATE`, kein `DELETE`).
- **Doppelantwort-Policy**: Sind mehrere konfigurierte Bots in derselben
  Teams-Conversation installiert, beantwortet jeder Bot die an ihn
  adressierten Activities unabhängig (Teams stellt Channel-Posts nur dem
  @erwähnten Bot zu; Group-Chats je nach Tenant-Policy allen). Das Plugin
  dedupliziert nicht bot-übergreifend — Antwort-Hoheit wird über die
  `/operator/channels`-Bindings pro Bot-Catch-All (`28:<appId>`-Key je Bot)
  gesteuert.
- **App-Package-Template**: versioniertes `appPackage/manifest.json.template`
  (+ Icons + README) mit parametrisierten `developer.*`, `accentColor`,
  `commandLists` und dokumentierter JSON-Escaping-Pflicht; wird via
  `scripts/build-zip.mjs` ins Release-ZIP gestaged, damit der Provisioner
  (byte5ai/idaria#865) das Template aus dem installierten Plugin rendert.
- Fix: strip folded AI disclosure, gate Fresh Check on memoryUsed (#14).

## 0.19.1

- Declare every capability this channel resolves through `ctx.services.get`
  (idaria#838). `chatAgent@^1` stays under `requires:`; the thirteen further
  names go under `optional_requires:`, which grants the same declaration the
  service gate asks for without adding an activation prerequisite. Retires the
  `@idaria/channel-teams` row in `STANDALONE_LEGACY_SERVICE_GRANTS_2026_08_20`.
