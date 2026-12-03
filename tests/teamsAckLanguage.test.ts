import { afterEach, describe, it, mock } from 'node:test';
import { strict as assert } from 'node:assert';

import { paceAckText } from '@idaria/channel-sdk';

import { teamsMessageLocale } from '../src/teamsMessageLocale.js';

import { ANNA, messageActivity, MIRA, SimulatedKernel, simulatedBot } from './support/teamsSimulation.js';

/**
 * The pace acknowledgement speaks the language the person wrote in, not the
 * language of their Teams client (`activity.locale`). Field report: a German
 * message from an English Teams client got "On it. This will take a moment."
 */

const MIRA_SPEAKER = { kind: 'agent', agentId: 'a-mira', slug: 'mira', displayName: 'Mira' };

function slowBot() {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  const sim = simulatedBot(new SimulatedKernel(), {
    captureConversationReference: () => {},
    emitMembershipEvent: () => {},
    resolve: () => ({ decision: 'bound', chatAgent: sim.agent, speaker: MIRA_SPEAKER }),
    chat: async () => {
      mock.timers.tick(9_000);
      await Promise.resolve();
      return { text: 'Fertig.', speaker: MIRA_SPEAKER };
    },
  });
  return sim;
}

const acks = (sent: unknown[]): unknown[] => sent.filter((a) => typeof a === 'string');

describe('language of the pace acknowledgement', () => {
  afterEach(() => mock.timers.reset());

  it('a German message from an English Teams client is acknowledged in German', async () => {
    const sim = slowBot();
    const activity = { ...messageActivity({ bot: MIRA, from: ANNA, text: 'Kannst du mir bitte die offenen Rechnungen zeigen?', mention: true }), locale: 'en-US' };
    await sim.deliver(activity);
    assert.deepEqual(acks(sim.sent as unknown[]), [paceAckText('de')]);
  });

  it('an English message from a German Teams client is acknowledged in English', async () => {
    const sim = slowBot();
    await sim.deliver(messageActivity({ bot: MIRA, from: ANNA, text: 'Can you show me the open invoices for this month?', mention: true }));
    assert.deepEqual(acks(sim.sent as unknown[]), [paceAckText('en')]);
  });

  it('a message without a language keeps the client locale', async () => {
    const sim = slowBot();
    const activity = { ...messageActivity({ bot: MIRA, from: ANNA, text: 'Q3 2026?', mention: true }), locale: 'en-US' };
    await sim.deliver(activity);
    assert.deepEqual(acks(sim.sent as unknown[]), [paceAckText('en')]);
  });
});

describe('teamsMessageLocale', () => {
  it('tells German and English prose apart', () => {
    assert.equal(teamsMessageLocale('Wie ist der Stand der Dinge?'), 'de');
    assert.equal(teamsMessageLocale('What is the status of the project?'), 'en');
  });

  it('ignores mentions, links and code', () => {
    assert.equal(teamsMessageLocale('<at>The Bot</at> https://example.com/the/and/of'), undefined);
    assert.equal(teamsMessageLocale('`the and of` ist das nicht für mich'), 'de');
  });

  it('shows no language for names, numbers and empty text', () => {
    assert.equal(teamsMessageLocale(undefined), undefined);
    assert.equal(teamsMessageLocale(''), undefined);
    assert.equal(teamsMessageLocale('Anna Schmidt 42'), undefined);
  });
});
