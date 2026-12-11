import type {
  PeopleDirectoryEntry,
  PeopleDirectoryLookup,
  PeopleDirectoryProvider,
} from '@idaria/channel-sdk';

import type { TeamsGraphResolver, GraphUser } from './teamsGraphResolver.js';
import { logPlatformError, platformErrorStatus, platformErrorText } from './teamsPlatformErrorText.js';

/**
 * Teams people directory — the kernel's `PeopleDirectoryProvider` for
 * `channelType: 'teams'` (Conductor human-step principal resolution:
 * "Eskalation an Teresita Biel" → her routable address).
 *
 * Backed by Graph `GET /users?$search=…` under the bot's own app
 * registration (client credentials). Needs the **`User.Read.All`
 * application permission** with admin consent — one more than the
 * channels-directory enrichment asks for. Without it Graph answers 403 and
 * this provider reports `unavailable/not_configured`, which the kernel
 * surfaces as a `partial` result: the administrator keeps the free-text address
 * field, nothing breaks.
 *
 * `principalRef` is the user's mail (falling back to the UPN), lowercased —
 * the same key the Teams channel hands the kernel as `principalRef` on
 * inbound turns, so a picked person is exactly what reminders and awaits
 * match on. Users with neither mail nor UPN (resource accounts, guests
 * without a routable address) are skipped rather than offered as
 * unroutable entries.
 */
export function createTeamsPeopleDirectoryProvider(opts: {
  readonly resolver: Pick<TeamsGraphResolver, 'searchUsers'>;
  readonly log: (msg: string) => void;
}): PeopleDirectoryProvider {
  return {
    channelType: 'teams',
    async search(query, { limit }): Promise<PeopleDirectoryLookup> {
      const q = query.trim();
      if (q.length === 0) return { outcome: 'resolved', people: [], partial: false };
      try {
        const result = await opts.resolver.searchUsers(q, limit);
        return {
          outcome: 'resolved',
          people: result.users.map(toEntry).filter((e): e is PeopleDirectoryEntry => e !== null),
          partial: result.truncated,
        };
      } catch (err) {
        // Graph's own words go to the log only (ADR 0406, #104).
        const status = platformErrorStatus(err);
        const forbidden = status === 401 || status === 403;
        const code = forbidden ? 'people_search_forbidden' : 'people_search_failed';
        logPlatformError(
          code,
          code.endsWith('_forbidden') ? 'people search — grant the User.Read.All application permission (admin consent)' : 'people search',
          err,
          opts.log,
        );
        return {
          outcome: 'unavailable',
          code: forbidden ? 'not_configured' : 'source_error',
          message: platformErrorText(code, status),
        };
      }
    },
  };
}

function toEntry(user: GraphUser): PeopleDirectoryEntry | null {
  // Inbound Teams turns bind by the user's MAIL (else the native id) — never by a UPN
  // guess — so only mail-bearing users are routable; the rest are skipped, not offered.
  const ref = (user.mail ?? '').trim().toLowerCase();
  if (ref.length === 0 || /\s/.test(ref)) return null;
  const displayName = (user.displayName ?? '').trim();
  return {
    principalRef: ref,
    displayName: displayName.length > 0 ? displayName : ref,
    channelUserId: user.id,
    ...(user.jobTitle && user.jobTitle.trim() ? { hint: user.jobTitle.trim() } : {}),
  };
}
