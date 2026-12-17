/**
 * `teams_bots[]` config surface + legacy scalar-credential shim (#860 W0a,
 * config-wiring unit).
 *
 * The plugin historically read exactly one credential set:
 *
 *   ctx.config.require('microsoft_app_id')
 *   ctx.config.require('microsoft_tenant_id')
 *   await ctx.secrets.require('microsoft_app_password')
 *   process.env.MICROSOFT_APP_TYPE          (default 'MultiTenant')
 *
 * Multi-bot replaces that with a `teams_bots` list of
 * {@link TeamsBotIdentity} entries. This module owns the two pure mapping
 * steps:
 *
 *   1. {@link parseTeamsBotsConfig} — validate the raw `teams_bots` config
 *      value (a real array when set programmatically in the install
 *      registry, or a JSON string when typed into the setup wizard's
 *      string field) into a `TeamsBotIdentity[]`.
 *   2. {@link legacyTeamsBotFromScalars} — map the legacy scalar
 *      credentials onto `teams_bots[0]` so every existing single-bot
 *      instance keeps working with zero config changes.
 *
 * SECURITY: entries carry `appPasswordSecretRef` — the NAME of a secret in
 * this plugin's vault namespace, resolved via `ctx.secrets.require(...)` by
 * the wiring layer. Passwords are never accepted inline in config; a raw
 * `appPassword` key in an entry is rejected loudly so an administrator cannot
 * accidentally persist a credential into the (non-secret) config store.
 *
 * Deliberately side-effect-free: no ctx access, no env reads, no logging —
 * plugin.ts feeds the raw values in, tests feed fixtures.
 */

import {
  DEFAULT_TEAMS_BOT_APP_TYPE,
  type TeamsBotAppType,
  type TeamsBotIdentity,
} from './teamsBotIdentity.js';

/**
 * Deterministic `botSlug` of the shimmed legacy bot. The per-bot route
 * `/api/teams/default/messages` derives from it, and the `/api/messages` +
 * `/api/teams/messages` default-bot aliases serve this bot whenever it is
 * served at all ({@link orderInstanceBotFirst}) — pinning the slug keeps
 * every one of those surfaces agreeing on the same identity across restarts.
 */
export const LEGACY_TEAMS_BOT_SLUG = 'default';

/** Secret name the legacy scalar instance stores its app password under
 *  (the `microsoft_app_password` vault key the plugin has always read). */
export const LEGACY_TEAMS_BOT_SECRET_REF = 'microsoft_app_password';

/** Display name of the shimmed legacy bot when the administrator set no
 *  `teams_directory_label`. */
export const LEGACY_TEAMS_BOT_DISPLAY_NAME = 'Microsoft Teams Bot';

/** `botSlug` is a URL path segment of `/api/teams/:botSlug/messages` —
 *  constrain it to unambiguous, log-safe, lowercase characters
 *  (coordinator decision #860 W0a: no slashes, no uppercase, no
 *  whitespace; max 63 chars; dash-only separator). */
const BOT_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}$/;

const APP_TYPES: readonly TeamsBotAppType[] = [
  'MultiTenant',
  'SingleTenant',
  'UserAssignedMSI',
];

function isTeamsBotAppType(value: unknown): value is TeamsBotAppType {
  return typeof value === 'string' && (APP_TYPES as readonly string[]).includes(value);
}

function asTrimmedString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

/** Config-shape error. Thrown at activate() time — a malformed bot list is
 *  an administrator mistake that must fail loudly, never a silently-empty list. */
export class TeamsBotsConfigError extends Error {
  constructor(message: string) {
    super(`teams_bots config invalid: ${message}`);
    this.name = 'TeamsBotsConfigError';
  }
}

function parseEntry(raw: unknown, index: number): TeamsBotIdentity {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new TeamsBotsConfigError(`entry ${String(index)} must be an object`);
  }
  const entry = raw as Record<string, unknown>;

  // Loud inline-credential rejection — see module doc.
  if ('appPassword' in entry || 'app_password' in entry) {
    throw new TeamsBotsConfigError(
      `entry ${String(index)} carries an inline app password — store the secret in the vault and reference it via appPasswordSecretRef`,
    );
  }

  const botSlug = asTrimmedString(entry['botSlug']);
  if (!botSlug) {
    throw new TeamsBotsConfigError(`entry ${String(index)} is missing botSlug`);
  }
  if (!BOT_SLUG_PATTERN.test(botSlug)) {
    throw new TeamsBotsConfigError(
      `entry ${String(index)} has an invalid botSlug '${botSlug}' — use 1-63 lowercase letters, digits or '-', starting with a letter or digit`,
    );
  }
  const appId = asTrimmedString(entry['appId']);
  if (!appId) {
    throw new TeamsBotsConfigError(`entry '${botSlug}' is missing appId`);
  }
  const tenantId = asTrimmedString(entry['tenantId']);
  if (!tenantId) {
    throw new TeamsBotsConfigError(`entry '${botSlug}' is missing tenantId`);
  }
  const appPasswordSecretRef = asTrimmedString(entry['appPasswordSecretRef']);
  if (!appPasswordSecretRef) {
    throw new TeamsBotsConfigError(`entry '${botSlug}' is missing appPasswordSecretRef`);
  }

  const rawAppType = entry['appType'];
  let appType: TeamsBotAppType;
  if (rawAppType === undefined || rawAppType === null || rawAppType === '') {
    // New bots default SingleTenant — Azure deprecated creating MultiTenant
    // app registrations 07/2025. Only the legacy shim below may still
    // default to MultiTenant, and only for teams_bots[0].
    appType = DEFAULT_TEAMS_BOT_APP_TYPE;
  } else if (isTeamsBotAppType(rawAppType)) {
    appType = rawAppType;
  } else {
    throw new TeamsBotsConfigError(
      `entry '${botSlug}' has an invalid appType — expected MultiTenant | SingleTenant | UserAssignedMSI`,
    );
  }

  return {
    botSlug,
    appId,
    tenantId,
    appPasswordSecretRef,
    appType,
    displayName: asTrimmedString(entry['displayName']) ?? botSlug,
  };
}

/**
 * Validate the raw `teams_bots` config value into a `TeamsBotIdentity[]`.
 *
 * Accepts:
 *   - `undefined` / `null` / `''` / `[]` → `[]` (caller falls back to the
 *     legacy scalar shim),
 *   - an array of entry objects (install-registry / agent-config value),
 *   - a JSON string encoding that array (the setup wizard's string field).
 *
 * Entry shape: `{ botSlug, appId, tenantId, appPasswordSecretRef,
 * appType?, displayName? }`. `appType` defaults to
 * {@link DEFAULT_TEAMS_BOT_APP_TYPE} (SingleTenant); `displayName` defaults
 * to the slug. List order matters only among the agents' bots: the instance's
 * own bot, when served, is the default bot regardless of its position
 * ({@link orderInstanceBotFirst}).
 *
 * @throws TeamsBotsConfigError on any malformed, duplicate, or
 *   inline-credential entry — never silently drops entries.
 */
export function parseTeamsBotsConfig(raw: unknown): TeamsBotIdentity[] {
  let value: unknown = raw;
  if (typeof value === 'string') {
    if (value.trim().length === 0) return [];
    try {
      value = JSON.parse(value);
    } catch {
      throw new TeamsBotsConfigError('value is a string but not valid JSON');
    }
  }
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new TeamsBotsConfigError('value must be a JSON array of bot entries');
  }

  const bots = value.map((entry, index) => parseEntry(entry, index));

  const seenSlugs = new Set<string>();
  const seenAppIds = new Set<string>();
  for (const bot of bots) {
    if (seenSlugs.has(bot.botSlug)) {
      throw new TeamsBotsConfigError(`duplicate botSlug '${bot.botSlug}'`);
    }
    seenSlugs.add(bot.botSlug);
    const appIdKey = bot.appId.toLowerCase();
    if (seenAppIds.has(appIdKey)) {
      throw new TeamsBotsConfigError(
        `duplicate appId (second entry: '${bot.botSlug}')`,
      );
    }
    seenAppIds.add(appIdKey);
  }
  return bots;
}

/** Inputs of the legacy scalar-credential shim — the values plugin.ts has
 *  always read (config keys from the microsoft365 integration chain, the
 *  process-global `MICROSOFT_APP_TYPE` env knob). */
export interface LegacyTeamsBotScalars {
  /** `ctx.config.require('microsoft_app_id')`. */
  readonly appId: string;
  /** `ctx.config.require('microsoft_tenant_id')`. */
  readonly tenantId: string;
  /** `process.env.MICROSOFT_APP_TYPE` — raw, unvalidated. */
  readonly appTypeEnv?: string | undefined;
  /** Administrator label (`teams_directory_label`) reused as the shimmed bot's
   *  display name when present. */
  readonly displayName?: string | undefined;
}

/**
 * Map the legacy scalar credentials onto `teams_bots[0]`.
 *
 * appType keeps the historical `readTeamsConfigFromEnv` semantics for THIS
 * bot only: `MICROSOFT_APP_TYPE` of SingleTenant / UserAssignedMSI is
 * honoured, anything else (unset, unknown) falls back to MultiTenant —
 * existing single-bot instances were provisioned under that default and
 * must keep authenticating unchanged. New bots (list entries above) default
 * SingleTenant instead.
 */
export function legacyTeamsBotFromScalars(
  scalars: LegacyTeamsBotScalars,
): TeamsBotIdentity {
  const appType: TeamsBotAppType =
    scalars.appTypeEnv === 'SingleTenant' || scalars.appTypeEnv === 'UserAssignedMSI'
      ? scalars.appTypeEnv
      : 'MultiTenant';
  return {
    botSlug: LEGACY_TEAMS_BOT_SLUG,
    appId: scalars.appId,
    tenantId: scalars.tenantId,
    appPasswordSecretRef: LEGACY_TEAMS_BOT_SECRET_REF,
    appType,
    displayName:
      asTrimmedString(scalars.displayName) ?? LEGACY_TEAMS_BOT_DISPLAY_NAME,
  };
}

/**
 * Fold the legacy scalar identity INTO the configured `teams_bots[]` list.
 *
 * Before this existed the two surfaces were mutually exclusive: a non-empty
 * `teams_bots[]` discarded the scalar identity outright. That silently broke
 * every instance whose ORIGINAL Azure bot predates provisioning — the first
 * provisioned agent filled `teams_bots[]`, the legacy bot lost its credential
 * set, and each of its turns died in Bot-Framework authentication with
 * `Invalid AppId passed on token: <legacy appId>` (byte5 tenant, 2026-08-31).
 * The scalar identity is a REAL bot, not a fallback: the ref-store backfill
 * already treats it as "the only bot that could have written pre-multi-bot
 * rows".
 *
 * APPENDED, never prepended — the administrator's list keeps its own order. Which
 * served bot is the channel's DEFAULT (no-slug aliases, proactive-send
 * fallback for unattributed references, directory rows) is decided after the
 * passwords are resolved, by {@link orderInstanceBotFirst}: the instance's bot
 * whenever it is served, never whichever agent happens to be listed first.
 *
 * Skipped (list returned unchanged) when the legacy bot would collide with
 * administrator config, because the administrator's explicit list always wins:
 *   - the same `appId` is already configured (the administrator listed it), or
 *   - the legacy `botSlug` is already taken — appending would throw
 *     `duplicate botSlug` at router construction and take the channel down.
 */
export function mergeLegacyTeamsBot(
  configured: readonly TeamsBotIdentity[],
  legacy: TeamsBotIdentity | undefined,
): TeamsBotIdentity[] {
  if (legacy === undefined) return [...configured];
  if (configured.length === 0) return [legacy];

  // Case-insensitive: Azure serialises app ids lowercase, administrator-pasted
  // config may differ. Same normalization the bot keys use.
  const legacyAppId = legacy.appId.trim().toLowerCase();
  const alreadyConfigured = configured.some(
    (bot) => bot.appId.trim().toLowerCase() === legacyAppId,
  );
  if (alreadyConfigured) return [...configured];

  const slugTaken = configured.some((bot) => bot.botSlug === legacy.botSlug);
  if (slugTaken) return [...configured];

  return [...configured, legacy];
}

/**
 * The credential set of the INSTANCE's app registration (the Microsoft 365
 * integration's `microsoft_app_id`) among the bots this channel serves.
 *
 * That registration holds the Graph application permissions; the per-agent
 * bot registrations hold none. Everything that asks Graph on behalf of the
 * instance (directory sync, people search, name lookups, the readiness
 * check) must use it and never whichever bot happens to be first in
 * `teams_bots[]`.
 *
 * Without administrator-listed bots the one served bot IS the instance's. With
 * them, `undefined` means the instance's registration is not served here.
 */
export function pickInstanceCredentials<T extends { readonly identity: { readonly appId: string } }>(
  served: readonly T[],
  instanceAppId: string | undefined,
  configuredBotCount: number,
): T | undefined {
  const wanted = instanceAppId?.trim().toLowerCase();
  const match =
    wanted === undefined || wanted === ''
      ? undefined
      : served.find((candidate) => candidate.identity.appId.trim().toLowerCase() === wanted);
  return match ?? (configuredBotCount === 0 ? served[0] : undefined);
}

/**
 * The served bots in DEFAULT ORDER: the instance's own bot (the Microsoft 365
 * integration's `microsoft_app_id`) first, every other bot behind it in its
 * configured order.
 *
 * The first served bot is the channel's default bot: it answers the no-slug
 * aliases (`/api/messages`, `/api/teams/messages`) whenever an activity names
 * no configured bot, continues unattributed conversation references, owns the
 * channel directory's conversation rows and is logged as the alias bot. Taken
 * straight from `teams_bots[]`, that default was the FIRST PROVISIONED AGENT's
 * bot: the merged instance bot is appended behind the administrator's list
 * ({@link mergeLegacyTeamsBot}), so on an instance whose agents got their own
 * Teams identities the instance's own bot silently stopped being the default
 * (idaria.byte5.net, 2026-12-04: the aliases were reported as Belegbert's).
 * The default must be the instance's bot whatever order the agents were
 * provisioned in, and never an agent's bot while the instance's is served.
 *
 * Without the instance's bot among the served ones (no `microsoft_app_id`, or
 * its password is not in the vault) the order is left unchanged.
 */
export function orderInstanceBotFirst<T extends { readonly identity: { readonly appId: string } }>(
  served: readonly T[],
  instanceAppId: string | undefined,
): T[] {
  const wanted = instanceAppId?.trim().toLowerCase();
  if (wanted === undefined || wanted === '') return [...served];
  const isInstance = (candidate: T): boolean =>
    candidate.identity.appId.trim().toLowerCase() === wanted;
  const instance = served.filter(isInstance);
  return [...instance, ...served.filter((candidate) => !isInstance(candidate))];
}
