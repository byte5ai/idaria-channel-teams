import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';

import {
  ANNA,
  CHANNEL_ID,
  CARLA,
  MIRA,
  SimulatedKernel,
  TEAM_AAD_GROUP_ID,
  membersRemovedActivity,
  simulatedBot,
} from './support/teamsSimulation.js';

/**
 * idaria ADR 0386: the kernel ends what an agent's presence carried (the
 * coupled room, the member apps it installed) only when it learns that the
 * agent's bot left. That rides on `members_removed` as `removedBotChannelKeys`,
 * with the team as `scopeId`.
 */
function setup() {
  const events: Record<string, unknown>[] = [];
  const sim = simulatedBot(new SimulatedKernel(), {
    captureConversationReference: () => {},
    emitMembershipEvent: (event) => events.push(event),
  });
  return { events, sim };
}

describe('membership events name the bot that left and the team (ADR 0386)', () => {
  it('the bot removed from a team: members_removed lists its key and states the team', async () => {
    const { events, sim } = setup();

    await sim.deliver(
      membersRemovedActivity({
        bot: MIRA,
        from: ANNA,
        conversationId: CHANNEL_ID,
        conversationType: 'channel',
        removed: [{ id: MIRA.key, name: MIRA.name }],
      }),
    );

    assert.equal(events.length, 1);
    assert.equal(events[0]?.['kind'], 'members_removed');
    assert.deepEqual(events[0]?.['removedBotChannelKeys'], [MIRA.key]);
    assert.equal(events[0]?.['scopeId'], TEAM_AAD_GROUP_ID);
  });

  it('a person removed: no bot key, the team is still stated', async () => {
    const { events, sim } = setup();

    await sim.deliver(
      membersRemovedActivity({
        bot: MIRA,
        from: ANNA,
        conversationId: CHANNEL_ID,
        conversationType: 'channel',
        removed: [{ id: CARLA.id, name: CARLA.name, aadObjectId: CARLA.aadObjectId }],
      }),
    );

    assert.equal(events.length, 1);
    assert.equal(events[0]?.['kind'], 'members_removed');
    assert.equal(events[0]?.['removedBotChannelKeys'], undefined);
    assert.equal(events[0]?.['scopeId'], TEAM_AAD_GROUP_ID);
  });
});
