import { afterEach, describe, it, mock } from 'node:test';
import { strict as assert } from 'node:assert';

import type { TurnContext } from 'botbuilder';

import { teamsOnTurnError } from '../src/messagesRouter.js';
import {
  buildTurnErrorCard,
  degradedTurnOf,
  turnFailedText,
  turnFailureOf,
  turnIncompleteMarker,
} from '../src/teamsTurnError.js';
import { TURN_FAILED_TEXT } from '../src/teamsUserErrorText.js';

import { ANNA, messageActivity, MIRA, SimulatedKernel, simulatedBot } from './support/teamsSimulation.js';

/**
 * byte5ai/idaria-channel-teams#1 part 2 (idaria ADR-0404): a kernel that
 * brands a failed turn gets a notice with stage and reference and collapsed
 * details; a degraded turn (a tool committed, then the turn threw) gets the
 * kernel's notice with the tools that already ran. Nothing of the failure's
 * own text reaches the chat; an older kernel keeps the 0.55 behaviour.
 */

/** Text that must never reach the chat. */
const RAW = 'provider 529 https://leak.example/x?token=sk-test-LEAK leak@example.com';
const LEAKS = ['529', 'leak.example', 'sk-test-LEAK', 'leak@example.com', 'token='];
const REF = '0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b';
const MIRA_SPEAKER = { kind: 'agent', agentId: 'a-mira', slug: 'mira', displayName: 'Mira' };

/** A failure as a kernel with ADR-0404 throws it (a plain branded object stands for a foreign module copy). */
function brandedFailure(stage: string, correlationId: string | undefined = REF): Error {
  return Object.assign(new Error(`The turn failed (stage ${stage}).`, { cause: new Error(RAW) }), {
    code: 'idaria.chat_turn_error',
    stage,
    ...(correlationId !== undefined ? { correlationId } : {}),
  });
}

function assertNoLeak(sent: unknown): void {
  const json = JSON.stringify(sent);
  for (const fragment of LEAKS) assert.ok(!json.includes(fragment), `the chat carries '${fragment}': ${json}`);
}

function quietErrors(): void {
  mock.method(console, 'error', () => undefined);
  mock.method(console, 'warn', () => undefined);
}

describe('turnFailureOf', () => {
  it('reads stage and reference of a branded failure, never its message', () => {
    assert.deepEqual(turnFailureOf(brandedFailure('model')), { stage: 'model', correlationId: REF });
  });

  it('treats an unknown stage as internal', () => {
    assert.equal(turnFailureOf(brandedFailure('quota'))?.stage, 'internal');
  });

  it('ignores a reference that is not a plain id', () => {
    assert.deepEqual(turnFailureOf(brandedFailure('limit', 'see https://leak.example')), { stage: 'limit' });
  });

  it('is undefined for an unbranded error (an older kernel)', () => {
    assert.equal(turnFailureOf(new Error(RAW)), undefined);
    assert.equal(turnFailureOf({ code: 'other', stage: 'model' }), undefined);
    assert.equal(turnFailureOf(undefined), undefined);
  });
});

describe('turnFailedText', () => {
  it('says no action was completed, names the stage and the reference, in German and English', () => {
    const de = turnFailedText({ stage: 'model', correlationId: REF }, 'de');
    assert.match(de, /keine Aktion dieser Anfrage abgeschlossen/);
    assert.match(de, /Sprachmodell/);
    assert.ok(de.endsWith(`Referenz: ${REF}`));
    const en = turnFailedText({ stage: 'limit' }, 'en');
    assert.match(en, /No action of this request was completed/);
    assert.match(en, /hit a limit/);
    assert.doesNotMatch(en, /Reference/);
  });
});

describe('degradedTurnOf and the marker', () => {
  it('keeps plain tool ids only and builds the kernel marker', () => {
    const degraded = degradedTurnOf({
      degraded: true,
      committedTools: ['create_routine', 'bad tool<script>', 42, 'send_mail'],
      correlationId: REF,
    });
    assert.deepEqual(degraded?.committedTools, ['create_routine', 'send_mail']);
    assert.equal(
      turnIncompleteMarker(degraded!),
      `<turn-incomplete tools="create_routine,badtoolscript,send_mail" ref="${REF}"></turn-incomplete>`,
    );
  });

  it('keeps every tool in the marker, also beyond what the card shows', () => {
    const tools = Array.from({ length: 12 }, (_, i) => `tool_${String(i)}`).concat(`mcp:${'x'.repeat(70)}`);
    const degraded = degradedTurnOf({ degraded: true, committedTools: tools });
    assert.equal(degraded?.committedTools.length, 10);
    const marker = turnIncompleteMarker(degraded!);
    for (const tool of tools) assert.ok(marker.includes(tool), `marker lost ${tool}`);
  });

  it('is undefined for an answer Privacy Shield v4 rendered: that answer stands', () => {
    assert.equal(degradedTurnOf({ degraded: true, committedTools: ['v4_render_answer'], answerSource: 'privacy-render' }), undefined);
  });

  it('is undefined for an ordinary answer and an older kernel', () => {
    assert.equal(degradedTurnOf({}), undefined);
    assert.equal(degradedTurnOf({ degraded: 'yes' }), undefined);
  });
});

describe('buildTurnErrorCard', () => {
  it('carries the notice and collapsed details: stage, reference, time, tools', () => {
    const card = buildTurnErrorCard('Notice', {
      locale: 'de',
      at: new Date('2026-12-07T10:15:00Z'),
      stage: 'internal',
      correlationId: REF,
      committedTools: ['create_routine'],
    });
    assert.ok(card);
    const json = JSON.stringify(card);
    assert.match(json, /"isVisible":false/);
    assert.match(json, /Action\.ToggleVisibility/);
    assert.ok(json.includes(REF));
    assert.ok(json.includes('2026-12-07 10:15 UTC'));
    assert.ok(json.includes('create_routine'));
    assert.match(json, /Monospace/);
  });

  it('is undefined when the registry refuses turn_error_details (older kernel)', () => {
    assert.equal(buildTurnErrorCard('Notice', { locale: 'en', at: new Date() }, () => false), undefined);
  });
});

describe('a failing agent turn with a branded failure (#1)', () => {
  afterEach(() => mock.restoreAll());

  function bot(chat: () => Promise<Record<string, unknown>>): ReturnType<typeof simulatedBot> {
    const sim = simulatedBot(new SimulatedKernel(), {
      captureConversationReference: () => {},
      emitMembershipEvent: () => {},
      resolve: () => ({ decision: 'bound', chatAgent: sim.agent, speaker: MIRA_SPEAKER }),
      chat,
    });
    return sim;
  }

  it('posts the notice with stage and reference as a card, never the failure text', async () => {
    quietErrors();
    const sim = bot(async () => {
      throw brandedFailure('model');
    });
    await sim.deliver(messageActivity({ bot: MIRA, from: ANNA, text: 'leg bitte eine Routine an', mention: true }));
    const json = JSON.stringify(sim.sent);
    assert.match(json, /keine Aktion dieser Anfrage abgeschlossen/);
    assert.ok(json.includes(REF));
    assert.match(json, /Action\.ToggleVisibility/);
    assertNoLeak(sim.sent);
  });

  it('keeps the unconfirmed-state text for an unbranded failure (older kernel)', async () => {
    quietErrors();
    const sim = bot(async () => {
      throw new Error(RAW);
    });
    await sim.deliver(messageActivity({ bot: MIRA, from: ANNA, text: 'leg bitte eine Routine an', mention: true }));
    assert.deepEqual(
      (sim.sent as unknown[]).filter((a) => typeof a === 'string'),
      [TURN_FAILED_TEXT.de],
    );
    assertNoLeak(sim.sent);
  });

  it('posts a degraded answer with the tools that ran, and keeps the marker in history', async () => {
    quietErrors();
    const notice = 'Dieser Turn wurde nicht abgeschlossen. Diese Aktionen waren bereits ausgeführt und sind wirksam: create_routine.';
    const sim = bot(async () => ({
      text: notice,
      speaker: MIRA_SPEAKER,
      degraded: true,
      committedTools: ['create_routine'],
      correlationId: REF,
    }));
    await sim.deliver(messageActivity({ bot: MIRA, from: ANNA, text: 'leg bitte eine Routine an', mention: true }));
    const json = JSON.stringify(sim.sent);
    assert.ok(json.includes('create_routine'));
    assert.ok(json.includes(REF));
    assert.match(json, /Bereits ausgeführt/);
    assert.doesNotMatch(json, /AI-generated/, 'the harness notice is no AI answer card');
    assert.deepEqual(
      sim.appended.map((turn) => turn.assistantAnswer),
      [`<turn-incomplete tools="create_routine" ref="${REF}"></turn-incomplete>`],
      'the history keeps the marker, never the notice',
    );
  });
});

describe("the adapter's last-resort handler with a branded failure (#1)", () => {
  afterEach(() => mock.restoreAll());

  it('posts the notice card with the reference', async () => {
    quietErrors();
    const sent: unknown[] = [];
    const ctx = {
      activity: { type: 'message', conversation: { id: 'c' }, id: 'a', text: 'please create it', locale: 'en-US' },
      sendActivity: async (outgoing: unknown) => {
        sent.push(outgoing);
        return undefined;
      },
    } as unknown as Pick<TurnContext, 'activity' | 'sendActivity'>;
    await teamsOnTurnError(ctx, brandedFailure('internal'));
    const json = JSON.stringify(sent);
    assert.match(json, /No action of this request was completed/);
    assert.ok(json.includes(REF));
    assertNoLeak(sent);
  });
});
