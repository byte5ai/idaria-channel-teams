import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';

import {
  ANNA,
  BERT,
  CHANNEL_ID,
  CARLA,
  JONAS,
  MIRA,
  SimulatedKernel,
  TEAM_AAD_GROUP_ID,
  membersAddedActivity,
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

describe('members_added says who added the people (ADR 0389 item 5)', () => {
  const anna = { kind: 'teams-aad', id: ANNA.aadObjectId, displayName: ANNA.name };

  it('a person adds a person: addedBy is that person, as on bot_added', async () => {
    const { events, sim } = setup();

    await sim.deliver(membersAddedActivity({ bot: MIRA, from: ANNA, added: [CARLA] }));

    assert.equal(events.length, 1);
    assert.equal(events[0]?.['kind'], 'members_added');
    assert.deepEqual(events[0]?.['addedBy'], anna);
    assert.deepEqual(events[0]?.['members'], [{ kind: 'teams-aad', id: CARLA.aadObjectId, displayName: CARLA.name }]);
  });

  it('without an AAD object id the Teams id is used', async () => {
    const { events, sim } = setup();

    await sim.deliver(membersAddedActivity({ bot: MIRA, from: { ...ANNA, aadObjectId: undefined as unknown as string }, added: [CARLA] }));

    assert.deepEqual(events[0]?.['addedBy'], { kind: 'teams-aad', id: ANNA.id, displayName: ANNA.name });
  });

  it('no from: no addedBy, nothing is invented', async () => {
    const { events, sim } = setup();

    await sim.deliver({ ...membersAddedActivity({ bot: MIRA, from: ANNA, added: [CARLA] }), from: undefined } as never);

    assert.equal(events[0]?.['kind'], 'members_added');
    assert.equal('addedBy' in (events[0] ?? {}), false);
  });

  it('from is a bot (this one or another): no addedBy', async () => {
    for (const from of [MIRA, JONAS]) {
      const { events, sim } = setup();

      await sim.deliver(
        membersAddedActivity({ bot: MIRA, from: { id: from.key, aadObjectId: undefined as unknown as string, name: from.name }, added: [CARLA] }),
      );

      assert.equal(events[0]?.['kind'], 'members_added');
      assert.equal('addedBy' in (events[0] ?? {}), false, `from ${from.name}`);
    }
  });

  it('a person who joined by link is their own from and is passed on; the kernel decides', async () => {
    const { events, sim } = setup();

    await sim.deliver(membersAddedActivity({ bot: MIRA, from: CARLA, added: [CARLA] }));

    assert.deepEqual(events[0]?.['addedBy'], { kind: 'teams-aad', id: CARLA.aadObjectId, displayName: CARLA.name });
  });

  it('bot_added keeps its inviter', async () => {
    const { events, sim } = setup();

    await sim.deliver(membersAddedActivity({ bot: MIRA, from: ANNA, added: [{ id: MIRA.key, aadObjectId: undefined as unknown as string, name: MIRA.name }] }));

    assert.equal(events[0]?.['kind'], 'bot_added');
    assert.deepEqual(events[0]?.['addedBy'], anna);
  });
});

describe('members_removed names the people who left (ADR 0389 item 8)', () => {
  it('people removed: all of them in members, no bot key', async () => {
    const { events, sim } = setup();

    await sim.deliver(
      membersRemovedActivity({
        bot: MIRA,
        from: ANNA,
        removed: [
          { id: BERT.id, name: BERT.name, aadObjectId: BERT.aadObjectId },
          { id: CARLA.id, name: CARLA.name, aadObjectId: CARLA.aadObjectId },
        ],
      }),
    );

    assert.equal(events[0]?.['kind'], 'members_removed');
    assert.deepEqual(events[0]?.['members'], [
      { kind: 'teams-aad', id: BERT.aadObjectId, displayName: BERT.name },
      { kind: 'teams-aad', id: CARLA.aadObjectId, displayName: CARLA.name },
    ]);
    assert.equal(events[0]?.['removedBotChannelKeys'], undefined);
    assert.equal('addedBy' in (events[0] ?? {}), false);
  });

  it('the bot and a person removed together: the person in members, the bot by its key', async () => {
    const { events, sim } = setup();

    await sim.deliver(
      membersRemovedActivity({
        bot: MIRA,
        from: ANNA,
        removed: [
          { id: MIRA.key, name: MIRA.name },
          { id: CARLA.id, name: CARLA.name, aadObjectId: CARLA.aadObjectId },
        ],
      }),
    );

    const members = events[0]?.['members'] as { id: string }[];
    assert.ok(members.some((m) => m.id === CARLA.aadObjectId));
    assert.deepEqual(events[0]?.['removedBotChannelKeys'], [MIRA.key]);
  });
});
