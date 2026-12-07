import { afterEach, describe, it, mock } from 'node:test';
import { strict as assert } from 'node:assert';

import type { TurnContext } from 'botbuilder';

import { teamsOnTurnError } from '../src/messagesRouter.js';
import { TeamsBot } from '../src/teamsBot.js';
import { APPROVAL_VALUE_TYPE } from '../src/teamsCard.js';
import {
  APPROVAL_FAILED_TEXT,
  errorForLog,
  errorTextLocale,
  routineActionFailedText,
  TURN_FAILED_TEXT,
  type RoutineCardAction,
} from '../src/teamsUserErrorText.js';

import { ANNA, messageActivity, MIRA, SimulatedKernel, simulatedBot } from './support/teamsSimulation.js';

/**
 * byte5ai/idaria-channel-teams#1 — what a person reads when something failed:
 * a fixed sentence in their language that says the state is unconfirmed, and
 * never the failure's own text. The failure goes to the server log.
 */

/** A failure whose text must not reach the chat: ids, a URL with parameters, an address. */
const RAW_ERROR_TEXT =
  'provider 529 overloaded request_id=req_0123456789 https://internal.example/api?token=s3cr3t jane.doe@example.com';

const MIRA_SPEAKER = { kind: 'agent', agentId: 'a-mira', slug: 'mira', displayName: 'Mira' };

const ALL_TEXTS: readonly string[] = [
  ...Object.values(TURN_FAILED_TEXT),
  ...Object.values(APPROVAL_FAILED_TEXT),
  ...(['de', 'en'] as const).flatMap((locale) =>
    (['pause', 'resume', 'trigger_now', 'delete'] as const).map((action) => routineActionFailedText(action, locale)),
  ),
];

/** Every `console.error` line of the test, joined. */
function captureErrorLog(): { readonly text: () => string } {
  const lines: string[] = [];
  mock.method(console, 'error', (...args: unknown[]) => {
    lines.push(args.map((a) => (a instanceof Error ? (a.stack ?? a.message) : String(a))).join(' '));
  });
  return { text: () => lines.join('\n') };
}

function assertNoRawText(sent: string): void {
  for (const fragment of ['529', 'request_id', 'req_0123456789', 'internal.example', 'token=', 's3cr3t', 'jane.doe']) {
    assert.ok(!sent.includes(fragment), `the chat text carries '${fragment}': ${sent}`);
  }
}

describe('error texts (#1)', () => {
  it('say the state is unconfirmed and ask to check before repeating, in German and English', () => {
    for (const text of [TURN_FAILED_TEXT.de, APPROVAL_FAILED_TEXT.de, routineActionFailedText('delete', 'de')]) {
      assert.match(text, /nicht bestätigt/);
      assert.match(text, /prüfe/);
    }
    for (const text of [TURN_FAILED_TEXT.en, APPROVAL_FAILED_TEXT.en, routineActionFailedText('delete', 'en')]) {
      assert.match(text, /unconfirmed/);
      assert.match(text, /check/);
    }
  });

  it('never ask to simply try again without checking first', () => {
    for (const text of ALL_TEXTS) {
      assert.doesNotMatch(text, /bitte erneut versuchen|versuch es gleich nochmal|please try again/i, text);
    }
  });

  it('name each routine action', () => {
    const expected: Record<RoutineCardAction, [RegExp, RegExp]> = {
      pause: [/pausiert/, /paused/],
      resume: [/aktiviert/, /resumed/],
      trigger_now: [/ausgelöst/, /triggered/],
      delete: [/gelöscht/, /deleted/],
    };
    for (const [action, [de, en]] of Object.entries(expected) as [RoutineCardAction, [RegExp, RegExp]][]) {
      assert.match(routineActionFailedText(action, 'de'), de);
      assert.match(routineActionFailedText(action, 'en'), en);
    }
  });

  it('a failed trigger asks to check whether the routine already ran', () => {
    assert.match(routineActionFailedText('trigger_now', 'de'), /schon gelaufen/);
    assert.match(routineActionFailedText('trigger_now', 'en'), /already run/);
    assert.doesNotMatch(routineActionFailedText('trigger_now', 'de'), /Änderung/);
  });

  it('follow the language of the message, then the client, then German', () => {
    assert.equal(errorTextLocale('can you please check the report for me', 'de-DE'), 'en');
    assert.equal(errorTextLocale('kannst du bitte den Bericht für mich prüfen', 'en-US'), 'de');
    assert.equal(errorTextLocale('?', 'en-US'), 'en');
    assert.equal(errorTextLocale(undefined, 'fr-FR'), 'de');
    assert.equal(errorTextLocale(undefined, undefined), 'de');
  });
});

describe('a failing agent turn (#1)', () => {
  afterEach(() => mock.restoreAll());

  function failingBot(): ReturnType<typeof simulatedBot> {
    const sim = simulatedBot(new SimulatedKernel(), {
      captureConversationReference: () => {},
      emitMembershipEvent: () => {},
      resolve: () => ({ decision: 'bound', chatAgent: sim.agent, speaker: MIRA_SPEAKER }),
      chat: async () => {
        throw new Error(RAW_ERROR_TEXT);
      },
    });
    return sim;
  }

  const texts = (sent: unknown[]): string[] => sent.filter((a): a is string => typeof a === 'string');

  it('posts the fixed German text, without the error text, and logs the error', async () => {
    const log = captureErrorLog();
    const sim = failingBot();

    await sim.deliver(messageActivity({ bot: MIRA, from: ANNA, text: 'leg bitte eine Routine für mich an', mention: true }));

    assert.deepEqual(texts(sim.sent as unknown[]), [TURN_FAILED_TEXT.de]);
    assertNoRawText(JSON.stringify(sim.sent));
    assert.ok(log.text().includes(RAW_ERROR_TEXT), 'the failure is in the server log');
    assert.match(log.text(), /\[teams\] orchestrator failure conv=/);
  });

  it('answers an English message in English', async () => {
    captureErrorLog();
    const sim = failingBot();

    await sim.deliver(messageActivity({ bot: MIRA, from: ANNA, text: 'can you please create a routine for me', mention: true }));

    assert.deepEqual(texts(sim.sent as unknown[]), [TURN_FAILED_TEXT.en]);
  });
});

describe('errorForLog (#1)', () => {
  it('keeps the cause chain and diagnostic fields, never request config or headers', () => {
    const err = Object.assign(new Error('outer', { cause: new Error('inner cause') }), {
      statusCode: 503,
      config: { headers: { Authorization: 'Bearer s3cr3t' } },
    });
    const logged = errorForLog(err);
    assert.match(logged, /outer/);
    assert.match(logged, /caused by: Error: inner cause/);
    assert.match(logged, /statusCode=503/);
    assert.ok(!logged.includes('s3cr3t'));
  });

  it('logs a thrown non-Error object by its message and diagnostic fields', () => {
    assert.equal(errorForLog({ code: 'E_X', message: 'bad' }), 'non-Error thrown: bad [code=E_X]');
    assert.equal(errorForLog('plain'), 'plain');
  });
});

describe("the adapter's last-resort error handler (#1)", () => {
  afterEach(() => mock.restoreAll());

  function context(activity: Record<string, unknown>): { context: Pick<TurnContext, 'activity' | 'sendActivity'>; sent: unknown[] } {
    const sent: unknown[] = [];
    return {
      sent,
      context: {
        activity: { type: 'message', conversation: { id: '19:abc@thread.v2' }, id: 'act-1', ...activity },
        sendActivity: async (outgoing: unknown) => {
          sent.push(outgoing);
          return undefined;
        },
      } as unknown as Pick<TurnContext, 'activity' | 'sendActivity'>,
    };
  }

  it('posts the fixed text, without the error text, and logs the error with conversation and activity', async () => {
    const log = captureErrorLog();
    const { context: ctx, sent } = context({ text: 'Hallo', locale: 'de-DE' });

    await teamsOnTurnError(ctx, new Error(RAW_ERROR_TEXT));

    assert.deepEqual(sent, [TURN_FAILED_TEXT.de]);
    assertNoRawText(JSON.stringify(sent));
    assert.ok(log.text().includes(RAW_ERROR_TEXT));
    assert.match(log.text(), /conv=19:abc@thread\.v2 activity=act-1/);
  });

  it('uses the client language when the message shows none', async () => {
    captureErrorLog();
    const { context: ctx, sent } = context({ locale: 'en-US' });

    await teamsOnTurnError(ctx, RAW_ERROR_TEXT);

    assert.deepEqual(sent, [TURN_FAILED_TEXT.en]);
  });

  it('a failing send is logged, not thrown', async () => {
    const log = captureErrorLog();
    const ctx = {
      activity: { type: 'message', conversation: { id: 'c' }, id: 'a' },
      sendActivity: async () => {
        throw new Error('send failed');
      },
    } as unknown as Pick<TurnContext, 'activity' | 'sendActivity'>;

    await teamsOnTurnError(ctx, new Error(RAW_ERROR_TEXT));

    assert.match(log.text(), /could not send error activity: .*send failed/s);
  });
});

/**
 * A `TeamsBot` with only the card callbacks under test; every other
 * constructor slot is an optional the card branches never reach.
 */
function cardBot(opts: {
  handleRoutineAction?: () => Promise<string>;
  resolveConductorAwait?: () => Promise<never>;
}): TeamsBot {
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
    opts.handleRoutineAction, // handleRoutineAction
    undefined, // buildRoutineListSmartCardAttachment
    undefined, // resolveChatAgentForActivity
    undefined, // conversationObserver
    undefined, // emitConductorEvent
    async () => 'anna@example.com', // resolveEmailByAad
    opts.resolveConductorAwait, // resolveConductorAwait
  ];
  return new (TeamsBot as unknown as new (...a: unknown[]) => TeamsBot)(...args);
}

function cardClick(value: unknown, locale: string | undefined): { context: TurnContext; sent: string[] } {
  const sent: string[] = [];
  const context = {
    activity: {
      type: 'message',
      id: 'click-1',
      ...(locale ? { locale } : {}),
      conversation: { id: '19:personal@thread.skype', conversationType: 'personal' },
      recipient: { id: '28:11111111-2222-4333-8444-555555555555' },
      from: { id: '29:anna', aadObjectId: '0f1e2d3c-4b5a-4697-8877-665544332211', name: 'Anna' },
      value,
    },
    sendActivity: async (text: unknown) => {
      sent.push(typeof text === 'string' ? text : JSON.stringify(text));
      return undefined;
    },
    turnState: new Map<unknown, unknown>(),
  } as unknown as TurnContext;
  return { context, sent };
}

describe('a failing card action (#1)', () => {
  afterEach(() => mock.restoreAll());

  it('routine: the fixed text for the action, without the error text; the error is logged', async () => {
    const log = captureErrorLog();
    const bot = cardBot({
      handleRoutineAction: async () => {
        throw new Error(RAW_ERROR_TEXT);
      },
    });
    const { context, sent } = cardClick({ kind: 'routine.action', action: 'delete', id: 'routine-1' }, 'de-DE');

    await bot.run(context);

    assert.deepEqual(sent, [routineActionFailedText('delete', 'de')]);
    assertNoRawText(sent.join('\n'));
    assert.ok(log.text().includes(RAW_ERROR_TEXT));
    assert.match(log.text(), /routine card action 'delete' failed conv=19:personal@thread\.skype activity=click-1/);
  });

  it('routine: English for an English client', async () => {
    captureErrorLog();
    const bot = cardBot({
      handleRoutineAction: async () => {
        throw new Error(RAW_ERROR_TEXT);
      },
    });
    const { context, sent } = cardClick({ kind: 'routine.action', action: 'pause', id: 'routine-1' }, 'en-GB');

    await bot.run(context);

    assert.deepEqual(sent, [routineActionFailedText('pause', 'en')]);
  });

  it('approval: the fixed text, without the error text; the error is logged', async () => {
    const log = captureErrorLog();
    const bot = cardBot({
      resolveConductorAwait: async () => {
        throw new Error(RAW_ERROR_TEXT);
      },
    });
    const { context, sent } = cardClick({ type: APPROVAL_VALUE_TYPE, decision: 'approve', awaitId: 'await-1' }, undefined);

    await bot.run(context);

    assert.deepEqual(sent, [APPROVAL_FAILED_TEXT.de]);
    assertNoRawText(sent.join('\n'));
    assert.ok(log.text().includes(RAW_ERROR_TEXT));
    assert.match(log.text(), /approval decision failed conv=19:personal@thread\.skype activity=click-1/);
  });
});
