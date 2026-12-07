import type { DirectoryDeltaResult, DirectoryPersonChange, DirectorySource } from '@idaria/channel-sdk';

import { GraphRequestError, type GraphDeltaUser, type TeamsGraphResolver } from './teamsGraphResolver.js';
import { logPlatformError, platformErrorStatus, platformErrorText } from './teamsPlatformErrorText.js';

/**
 * ADR-0300 (idaria#2335) — the tenant's directory of people for the kernel.
 *
 * The kernel keeps colleagues of the Entra tenant (not accounts) as the anchor
 * for channel identities and per-person tokens, and holds no Graph
 * credentials of its own. This source reads Graph `/users/delta` under the
 * instance's app registration (`microsoft_app_id`; `User.Read.All`, the same grant the people
 * directory needs); the kernel stores the people, runs the schedule and
 * deprovisions leavers.
 *
 * Members only: a guest's mail lives in another tenant, so a guest is reported
 * as removed (a member turned guest leaves the directory). Graph 410 means the
 * delta token expired → `resync`; 401/403 means the grant is missing.
 */
export function createTeamsDirectorySource(opts: {
  readonly tenantId: string;
  readonly resolver: Pick<TeamsGraphResolver, 'usersDelta'>;
  readonly log: (msg: string) => void;
}): DirectorySource {
  return {
    source: 'entra',
    tenantId: opts.tenantId,
    async delta(cursor?: string): Promise<DirectoryDeltaResult> {
      try {
        const page = await opts.resolver.usersDelta(cursor);
        return {
          outcome: 'page',
          page: {
            changes: page.users.map(toChange),
            ...(page.nextLink ? { nextCursor: page.nextLink } : {}),
            ...(page.deltaLink ? { deltaCursor: page.deltaLink } : {}),
          },
        };
      } catch (err) {
        const status = err instanceof GraphRequestError ? err.status : undefined;
        if (status === 410) return { outcome: 'resync' };
        // Graph's own words go to the log only (ADR 0406, #104).
        const code = status === 401 || status === 403 ? 'directory_forbidden' : 'directory_read_failed';
        logPlatformError(
          code,
          code.endsWith('_forbidden') ? 'directory sync — grant the User.Read.All application permission (admin consent)' : 'directory sync',
          err,
          opts.log,
        );
        return { outcome: 'unavailable', message: platformErrorText(code, platformErrorStatus(err)) };
      }
    },
  };
}

function toChange(user: GraphDeltaUser): DirectoryPersonChange {
  if (user.removed || user.userType === 'Guest') return { externalId: user.id, removed: true };
  return {
    externalId: user.id,
    ...(user.displayName !== undefined ? { displayName: user.displayName } : {}),
    ...(user.userPrincipalName !== undefined ? { upn: user.userPrincipalName } : {}),
    ...(user.mail !== undefined ? { mail: user.mail } : {}),
    ...(user.accountEnabled !== undefined ? { accountEnabled: user.accountEnabled } : {}),
  };
}
