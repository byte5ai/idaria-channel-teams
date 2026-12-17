import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';

// Pure selection, so the relative import is enough.
import { mergeLegacyTeamsBot, pickInstanceCredentials } from '../src/teamsBotsConfig.js';
import type { TeamsBotIdentity } from '../src/teamsBotIdentity.js';

const bot = (botSlug: string, appId: string): TeamsBotIdentity =>
  ({ botSlug, appId, tenantId: 'tenant-1', appType: 'SingleTenant', appPasswordSecretRef: `pw-${botSlug}`, displayName: botSlug }) as TeamsBotIdentity;
const creds = (identity: TeamsBotIdentity) => ({ identity, appPassword: 'x' });

const INSTANCE = bot('default', 'AAAA-instance');
const ACCOUNTING = bot('accounting', 'bbbb-accounting');
const HR = bot('hr', 'cccc-hr');

describe('pickInstanceCredentials: who asks Graph for the instance', () => {
  it('is the one bot of an instance without administrator-listed bots', () => {
    const only = creds(INSTANCE);
    assert.equal(pickInstanceCredentials([only], 'aaaa-instance', 0), only);
    // The legacy shim guarantees that bot; an unset app id changes nothing there.
    assert.equal(pickInstanceCredentials([only], undefined, 0), only);
  });

  it('is the instance app, not the first bot, once agents have bots of their own', () => {
    // The order the channel really builds: the kernel's agent bots, then the instance's.
    const served = mergeLegacyTeamsBot([ACCOUNTING, HR], INSTANCE).map(creds);
    assert.equal(served[0]?.identity.botSlug, 'accounting', 'the first bot is an agent');
    assert.equal(pickInstanceCredentials(served, ' aaaa-INSTANCE ', 2)?.identity.botSlug, 'default');
  });

  it('is nobody when the instance app is not served; never an agent bot', () => {
    const served = [ACCOUNTING, HR].map(creds);
    assert.equal(pickInstanceCredentials(served, 'aaaa-instance', 2), undefined);
    assert.equal(pickInstanceCredentials(served, undefined, 2), undefined);
    assert.equal(pickInstanceCredentials(served, '  ', 2), undefined);
  });
});
