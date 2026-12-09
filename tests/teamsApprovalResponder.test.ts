/**
 * idaria ADR 0446 — an approval click names the Teams user who clicked
 * (`conductorAwaitResolver@2`); the kernel resolves the person. The channel
 * looks up no address for it any more.
 */
import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';

import type { TurnContext } from 'botbuilder';

import { TeamsBot } from '../src/teamsBot.js';
import { APPROVAL_VALUE_TYPE } from '../src/teamsCard.js';

type Responder = { readonly kind: 'teams-aad'; readonly id: string };

function approvalBot(resolve: (awaitId: string, responder: Responder, approved: boolean) => Promise<string>, emailLookups: string[]): TeamsBot {
  const args: unknown[] = [
    { chat: async () => ({ text: '' }) },
    { load: async () => [], append: async () => {} },
    undefined,
    { run: async (_v: unknown, fn: () => Promise<unknown>) => fn(), enter: () => {} },
    undefined, // attachmentStore
    undefined, // rosterProvider
    undefined, // ssoConnectionName
    'tenant-1', // tenantId
    undefined, // captureRoutineTurn
    undefined, // handleRoutineAction
    undefined, // buildRoutineListSmartCardAttachment
    undefined, // resolveChatAgentForActivity
    undefined, // conversationObserver
    undefined, // emitConductorEvent
    async (aad: string) => {
      emailLookups.push(aad);
      return 'someone@example.com';
    }, // resolveEmailByAad
    resolve, // resolveConductorAwait
  ];
  return new (TeamsBot as unknown as new (...a: unknown[]) => TeamsBot)(...args);
}

function click(from: Record<string, unknown>, decision: 'approve' | 'reject'): { context: TurnContext; sent: string[] } {
  const sent: string[] = [];
  const context = {
    activity: {
      type: 'message',
      id: 'click-1',
      conversation: { id: '19:personal@thread.skype', conversationType: 'personal' },
      recipient: { id: '28:11111111-2222-4333-8444-555555555555' },
      from,
      value: { type: APPROVAL_VALUE_TYPE, decision, awaitId: 'await-1' },
    },
    sendActivity: async (text: unknown) => {
      sent.push(typeof text === 'string' ? text : JSON.stringify(text));
      return undefined;
    },
    turnState: new Map<unknown, unknown>(),
  } as unknown as TurnContext;
  return { context, sent };
}

describe('approval click (idaria ADR 0446)', () => {
  it('names the Teams user by Entra object id and looks up no address', async () => {
    const calls: Array<{ awaitId: string; responder: Responder; approved: boolean }> = [];
    const lookups: string[] = [];
    const bot = approvalBot(async (awaitId, responder, approved) => {
      calls.push({ awaitId, responder, approved });
      return 'resumed';
    }, lookups);
    const { context, sent } = click({ id: '29:anna', aadObjectId: '0f1e2d3c-4b5a-4697-8877-665544332211', name: 'Anna' }, 'approve');

    await bot.run(context);

    assert.deepEqual(calls, [
      { awaitId: 'await-1', responder: { kind: 'teams-aad', id: '0f1e2d3c-4b5a-4697-8877-665544332211' }, approved: true },
    ]);
    assert.deepEqual(lookups, []);
    assert.equal(sent.length, 1);
    assert.match(sent[0]!, /Genehmigt/);
  });

  it('falls back to the Teams id when the activity has no object id', async () => {
    const calls: Responder[] = [];
    const bot = approvalBot(async (_id, responder) => {
      calls.push(responder);
      return 'not_a_holder';
    }, []);
    const { context, sent } = click({ id: '29:anna' }, 'reject');

    await bot.run(context);

    assert.deepEqual(calls, [{ kind: 'teams-aad', id: '29:anna' }]);
    assert.match(sent[0]!, /nicht als freigebende Person hinterlegt/);
  });

  it('asks to retry when the activity names nobody, without calling the kernel', async () => {
    let called = false;
    const bot = approvalBot(async () => {
      called = true;
      return 'resumed';
    }, []);
    const { context, sent } = click({}, 'approve');

    await bot.run(context);

    assert.equal(called, false);
    assert.match(sent[0]!, /Identität/);
  });
});
