import { afterEach, beforeEach, describe, it } from 'node:test';
import { strict as assert } from 'node:assert';

import { TeamsInfo, type TurnContext } from 'botbuilder';

import { createTeamsRosterAdapter, TeamsConversationReferenceCache, TeamsRosterProvider } from '@idaria/channel-teams';

import { ANNA, GROUP_CHAT_ID, messageActivity, MIRA, SimulatedConnector } from './support/teamsSimulation.js';

/**
 * idaria ADR 0389 — a `complete` roster decides who keeps the use of an agent
 * in a room: whoever is not on it loses that use. So `complete` is said only
 * when the member list was read to its end. Large teams come in pages of
 * 100; a list cut short anywhere is `partial`, with the reason.
 */

const original = TeamsInfo.getPagedMembers;
const originalError = console.error;

interface Call {
  pageSize: number | undefined;
  token: string | undefined;
}

/** A member list served by `serve`, recording what each call asked for. */
function memberList(serve: (call: Call, index: number) => unknown): Call[] {
  const calls: Call[] = [];
  (TeamsInfo as unknown as { getPagedMembers: unknown }).getPagedMembers = async (
    _context: TurnContext,
    pageSize?: number,
    token?: string,
  ) => {
    const call = { pageSize, token };
    calls.push(call);
    return serve(call, calls.length - 1);
  };
  return calls;
}

function person(n: number): Record<string, unknown> {
  return { id: `29:person-${String(n)}`, aadObjectId: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, name: `Person ${String(n)}` };
}

function ask(): ReturnType<ReturnType<typeof createTeamsRosterAdapter>['getRoster']> {
  const refs = new TeamsConversationReferenceCache();
  refs.capture({ activity: messageActivity({ bot: MIRA, from: ANNA, text: 'hi' }) } as unknown as TurnContext);
  const adapter = createTeamsRosterAdapter({
    refs,
    roster: new TeamsRosterProvider(),
    sendProactive: new SimulatedConnector().sendProactive,
  });
  return adapter.getRoster(GROUP_CHAT_ID, { asChannelKey: MIRA.key, fresh: true });
}

describe('ADR 0389: a roster is complete only when read to its end', () => {
  beforeEach(() => {
    console.error = () => {};
  });

  afterEach(() => {
    console.error = originalError;
    (TeamsInfo as unknown as { getPagedMembers: unknown }).getPagedMembers = original;
  });

  it('a team of 250 over three pages: every page read with the token of the one before, complete', async () => {
    const pages = [
      { members: Array.from({ length: 100 }, (_, i) => person(i)), continuationToken: 'tok-1' },
      { members: Array.from({ length: 100 }, (_, i) => person(100 + i)), continuationToken: 'tok-2' },
      { members: Array.from({ length: 50 }, (_, i) => person(200 + i)) },
    ];
    const calls = memberList((_call, index) => pages[index]);

    const roster = await ask();

    assert.equal(roster?.status, 'complete');
    assert.equal(roster?.statusDetail, undefined);
    assert.equal(roster?.participants.length, 250);
    assert.equal(new Set(roster?.participants.map((p) => p.userRef.id)).size, 250, 'nobody twice');
    assert.deepEqual(
      calls.map((call) => call.token),
      [undefined, 'tok-1', 'tok-2'],
    );
    assert.ok(calls.every((call) => call.pageSize === 100));
  });

  it('an empty continuation token ends the list', async () => {
    memberList(() => ({ members: [person(1)], continuationToken: '' }));

    const roster = await ask();

    assert.equal(roster?.status, 'complete');
    assert.equal(roster?.participants.length, 1);
  });

  it('a read that fails on page 3: partial, with what was read and why', async () => {
    memberList((_call, index) => {
      if (index === 2) throw Object.assign(new Error('Too many requests'), { statusCode: 429 });
      return { members: Array.from({ length: 100 }, (_, i) => person(index * 100 + i)), continuationToken: `tok-${String(index + 1)}` };
    });

    const roster = await ask();

    assert.equal(roster?.status, 'partial');
    assert.equal(roster?.participants.length, 200);
    assert.equal(roster?.statusDetail, 'HTTP 429: Teams did not return the member list of this conversation. (code roster_read_failed)');
  });

  it('a page without a member array: partial, not the end of the list', async () => {
    memberList((_call, index) => (index === 0 ? { members: [person(1)], continuationToken: 'tok-1' } : { continuationToken: 'tok-2' }));

    const roster = await ask();

    assert.equal(roster?.status, 'partial');
    assert.equal(roster?.participants.length, 1);
    assert.match(roster?.statusDetail ?? '', /page 2 .*no member array/);
  });

  it('a repeated continuation token: partial, and the read stops instead of looping', async () => {
    const calls = memberList((_call, index) => ({ members: [person(index)], continuationToken: 'same' }));

    const roster = await ask();

    assert.equal(roster?.status, 'partial');
    assert.equal(calls.length, 2);
    assert.match(roster?.statusDetail ?? '', /repeated a continuation token/);
  });

  it('a list that never ends: partial after 500 pages, never complete', async () => {
    const calls = memberList((_call, index) => ({ members: [person(index)], continuationToken: `tok-${String(index + 1)}` }));

    const roster = await ask();

    assert.equal(roster?.status, 'partial');
    assert.equal(calls.length, 500);
    assert.equal(roster?.participants.length, 500);
    assert.match(roster?.statusDetail ?? '', /stopped after 500 pages/);
  });

  it('an entry without an id: partial, the others are kept', async () => {
    memberList(() => ({ members: [person(1), { name: 'Somebody' }, person(2)] }));

    const roster = await ask();

    assert.equal(roster?.status, 'partial');
    assert.equal(roster?.participants.length, 2);
    assert.match(roster?.statusDetail ?? '', /1 member entry without an id/);
  });
});
