import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';

// The default bot of the channel (no-slug aliases `/api/messages` +
// `/api/teams/messages`, unattributed proactive sends) is the instance's own
// bot, never whichever agent bot `teams_bots[]` lists first. Field report
// idaria.byte5.net 2026-12-04: with ceo, belegbert and lohnbert provisioned,
// the aliases were served as Belegbert.
//
// The router value-imports the CJS botbuilder runtime, so it comes via the
// package entry (see messagesRouter.multibot.test.ts); the pure helpers are
// imported relatively.
import { createTeamsRouter } from '@idaria/channel-teams';
import { mergeLegacyTeamsBot, orderInstanceBotFirst } from '../src/teamsBotsConfig.js';
import type { TeamsBotIdentity } from '../src/teamsBotIdentity.js';
import type { TeamsBot } from '../src/teamsBot.js';

const bot = (botSlug: string, appId: string): TeamsBotIdentity => ({
  botSlug,
  appId,
  tenantId: 'tenant-1',
  appType: 'SingleTenant',
  appPasswordSecretRef: `pw-${botSlug}`,
  displayName: botSlug,
});
const creds = (identity: TeamsBotIdentity) => ({ identity, appPassword: `secret-${identity.botSlug}` });
const slugs = (list: readonly { identity: TeamsBotIdentity }[]): string[] => list.map((c) => c.identity.botSlug);

const INSTANCE = bot('default', 'AAAAAAAA-0000-4000-8000-000000000000');
const BELEGBERT = bot('belegbert', 'bbbbbbbb-0000-4000-8000-000000000000');
const CEO = bot('ceo', 'cccccccc-0000-4000-8000-000000000000');
const LOHNBERT = bot('lohnbert', 'dddddddd-0000-4000-8000-000000000000');
const INSTANCE_APP_ID = ' aaaaaaaa-0000-4000-8000-000000000000 ';

describe('orderInstanceBotFirst: the instance bot is the default bot', () => {
  it('moves the merged instance bot ahead of every agent bot, whatever order they were provisioned in', () => {
    for (const agents of [[BELEGBERT, CEO, LOHNBERT], [LOHNBERT, BELEGBERT, CEO], [CEO, LOHNBERT, BELEGBERT]]) {
      // The order the channel really builds: the agents' bots, then the instance's.
      const served = mergeLegacyTeamsBot(agents, INSTANCE).map(creds);
      assert.equal(served[0]?.identity.botSlug, agents[0]?.botSlug, 'precondition: an agent bot is listed first');
      const ordered = orderInstanceBotFirst(served, INSTANCE_APP_ID);
      assert.deepEqual(slugs(ordered), ['default', ...agents.map((a) => a.botSlug)]);
    }
  });

  it('finds the instance bot when the administrator listed it under another slug and position', () => {
    const operatorListed = bot('instance', INSTANCE.appId);
    const served = [BELEGBERT, operatorListed, CEO].map(creds);
    assert.deepEqual(slugs(orderInstanceBotFirst(served, INSTANCE_APP_ID)), ['instance', 'belegbert', 'ceo']);
  });

  it('keeps the order when the instance bot is not served or no instance app id is set', () => {
    const served = [BELEGBERT, CEO].map(creds);
    assert.deepEqual(slugs(orderInstanceBotFirst(served, INSTANCE_APP_ID)), ['belegbert', 'ceo']);
    const withInstance = mergeLegacyTeamsBot([BELEGBERT], INSTANCE).map(creds);
    assert.deepEqual(slugs(orderInstanceBotFirst(withInstance, undefined)), ['belegbert', 'default']);
    assert.deepEqual(slugs(orderInstanceBotFirst(withInstance, '  ')), ['belegbert', 'default']);
  });

  it('does not mutate the list it is given', () => {
    const served = mergeLegacyTeamsBot([BELEGBERT], INSTANCE).map(creds);
    const before = slugs(served);
    orderInstanceBotFirst(served, INSTANCE_APP_ID);
    assert.deepEqual(slugs(served), before);
  });

  it("makes the router's default runtime (the no-slug aliases' fallback) the instance bot", () => {
    const served = orderInstanceBotFirst(mergeLegacyTeamsBot([BELEGBERT, CEO, LOHNBERT], INSTANCE).map(creds), INSTANCE_APP_ID);
    const router = createTeamsRouter({ bot: { run: async () => {} } as unknown as TeamsBot, bots: served });
    assert.equal(router.defaultBotRuntime.identity?.botSlug, 'default');
    assert.equal(router.defaultBotRuntime.credentialsFactory.appId, INSTANCE.appId);
    // Every agent bot keeps its own runtime behind its own slug.
    assert.equal(router.getBotRuntimeBySlug('belegbert')?.credentialsFactory.appId, BELEGBERT.appId);
  });
});
