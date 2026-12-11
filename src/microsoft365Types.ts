/**
 * The parts of the Microsoft 365 integration's service this plugin uses,
 * declared locally.
 *
 * Source: `byte5ai/idaria-m365-connector` (`@idaria/integration-microsoft365`),
 * `src/accessor.ts` (`Microsoft365Accessor`) and `src/graphClient.ts`
 * (`GraphClient`), copied from its `main` on 2026-12-07. The signatures below
 * are that code's, member for member; only the members this plugin calls are
 * listed.
 *
 * The integration is a plugin, not an SDK package: it is on no npm registry, so
 * importing its types would tie this repository's build to a checkout of it
 * (ADR 0405 in byte5ai/idaria). Nothing is imported from it at runtime either:
 * the contract is the service key `microsoft365.graph` (capability
 * `microsoft365.graph@1`, an `optional_requires:` of this manifest), read with
 * `ctx.services.get<Microsoft365Accessor>('microsoft365.graph')`. The same
 * pattern as `idaria-agent-odoo-hr` (`src/routes/hrDataSource.ts`).
 *
 * When the integration changes one of these members, change it here too.
 */

/** `GraphChatMessageAttachment` of the integration's `graphClient.ts`. */
export interface GraphChatMessageAttachment {
  id: string;
  contentType: string;
  contentUrl: string;
  name: string;
  teamsFileType?: string;
}

/**
 * The integration's `GraphClient` (client-credentials Graph client of the
 * Bot-Framework app registration), the members this plugin calls.
 * `fetchChannelMessage` is read structurally where it is used
 * (`graphMessageLookup`), since older integrations do not have it.
 */
export interface GraphClient {
  fetchChatMessage(chatId: string, messageId: string): Promise<{
    id: string;
    attachments: GraphChatMessageAttachment[];
  }>;
  downloadBySharingUrl(url: string): Promise<{
    bytes: Buffer;
    contentType: string;
    fileName?: string;
  }>;
  sendActivityNotification(opts: {
    scope: string;
    activityType: string;
    previewText: string;
    templateParameters: ReadonlyArray<{ name: string; value: string }>;
    topic: { source: 'entityUrl'; value: string } | { source: 'text'; value: string; webUrl: string };
  }): Promise<void>;
  getUserMail(aadObjectId: string): Promise<string | null>;
}

/**
 * The integration's `Microsoft365Accessor`, published under the service key
 * `microsoft365.graph`. This plugin uses only `app`; the
 * integration's `obo`, `calendar` and `slots` are left out.
 */
export interface Microsoft365Accessor {
  readonly app: GraphClient;
}
