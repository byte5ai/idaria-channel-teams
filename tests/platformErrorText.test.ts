import { afterEach, beforeEach, describe, it } from 'node:test';
import { strict as assert } from 'node:assert';

import { TeamsInfo, type TurnContext } from 'botbuilder';

import {
  createTeamsConversationSendAdapter,
  createTeamsDirectorySource,
  createTeamsPeopleDirectoryProvider,
  createTeamsReadinessProvider,
  createTeamsRosterAdapter,
  createTeamsTargetedSendAdapter,
  GraphRequestError,
  TeamsConversationReferenceCache,
  TeamsGraphResolver,
  TeamsRosterProvider,
  type TeamsReactionFetch,
} from '@idaria/channel-teams';

import {
  ANNA,
  connectorError,
  GROUP_CHAT_ID,
  messageActivity,
  MIRA,
  SimulatedConnector,
  SimulatedGraph,
  TENANT_ID,
} from './support/teamsSimulation.js';

// byte5ai/idaria-channel-teams#104, idaria ADR 0406 — what goes UPWARD after a
// platform failure (to the kernel, into the tab) is a stable code and a fixed
// sentence. Every failure below carries a URL, a token and an e-mail address
// in its text and body; none of them may appear in the returned value, and
// the original must reach the server log.

const LEAK_URL = 'https://leak.example/x';
const LEAK_TOKEN = 'sk-test-LEAK';
const LEAK_MAIL = 'leak@example.com';
const LEAK_TEXT = `upstream said ${LEAK_URL} token=${LEAK_TOKEN} for ${LEAK_MAIL}`;

function assertNoLeak(value: unknown, what: string): void {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  for (const marker of [LEAK_URL, LEAK_TOKEN, LEAK_MAIL, 'leak.example', 'upstream said']) {
    assert.ok(!text.includes(marker), `${what} carries '${marker}': ${text}`);
  }
}

/** A Bot Connector failure whose message AND body carry the markers. */
function leakyConnectorError(status: number): Error {
  return connectorError(status, 'LeakyCode', LEAK_TEXT);
}

const originalError = console.error;
let logged: string[] = [];

beforeEach(() => {
  logged = [];
  console.error = (...parts: unknown[]) => void logged.push(parts.map(String).join(' '));
});

afterEach(() => {
  console.error = originalError;
});

function capture(refs: TeamsConversationReferenceCache): void {
  refs.capture({ activity: messageActivity({ bot: MIRA, from: ANNA, text: 'hi', conversationId: GROUP_CHAT_ID }) } as unknown as TurnContext);
}

describe('#104 place 2 — a refused reaction', () => {
  it('returns channel_error with a fixed sentence; the response body only in the log', async () => {
    const refs = new TeamsConversationReferenceCache();
    capture(refs);
    const connector = new SimulatedConnector();
    const body = JSON.stringify({ error: { code: 'Forbidden', message: LEAK_TEXT } });
    const fetchImpl: TeamsReactionFetch = async () => ({ ok: false, status: 403, text: async () => body });
    const adapter = createTeamsConversationSendAdapter({ refs, sendProactive: connector.sendProactive, reactionFetch: fetchImpl });

    const outcome = await adapter.react(GROUP_CHAT_ID, 'm-1', 'acknowledge', { asChannelKey: MIRA.key });

    assert.deepEqual(outcome, {
      outcome: 'unreachable',
      code: 'channel_error',
      message: 'Teams did not accept the reaction. (HTTP 403, code reaction_failed)',
    });
    assertNoLeak(outcome, 'reaction outcome');
    assert.ok(logged.some((line) => line.includes('reaction_failed') && line.includes(LEAK_URL)), 'the original is logged');
  });

  it('a non-JSON body is not passed on either', async () => {
    const refs = new TeamsConversationReferenceCache();
    capture(refs);
    const connector = new SimulatedConnector();
    const fetchImpl: TeamsReactionFetch = async () => ({ ok: false, status: 500, text: async () => LEAK_TEXT });
    const adapter = createTeamsConversationSendAdapter({ refs, sendProactive: connector.sendProactive, reactionFetch: fetchImpl, retry: { sleep: async () => {} } });

    const outcome = await adapter.react(GROUP_CHAT_ID, 'm-1', 'acknowledge', { asChannelKey: MIRA.key });

    assert.equal(outcome.outcome === 'unreachable' ? outcome.code : '', 'channel_error');
    assertNoLeak(outcome, 'reaction outcome');
  });
});

describe('#104 place 6 — Graph directory and people lookups', () => {
  it('the directory source answers unavailable with a fixed sentence', async () => {
    const logs: string[] = [];
    for (const [status, code] of [
      [403, 'directory_forbidden'],
      [503, 'directory_read_failed'],
    ] as const) {
      const source = createTeamsDirectorySource({
        tenantId: TENANT_ID,
        resolver: { usersDelta: async () => Promise.reject(new GraphRequestError(status, `graph ${String(status)} ${LEAK_TEXT}`)) },
        log: (line) => logs.push(line),
      });

      const result = await source.delta();

      assert.equal(result.outcome, 'unavailable');
      assert.ok(result.outcome === 'unavailable' && result.message.includes(`(HTTP ${String(status)}, code ${code})`), JSON.stringify(result));
      assertNoLeak(result, 'directory result');
    }
    assert.ok(logs.some((line) => line.includes('directory_forbidden') && line.includes(LEAK_TOKEN)), 'the original is logged');
  });

  it('the people directory keeps its contract codes and passes no Graph text', async () => {
    const logs: string[] = [];
    for (const [status, contractCode] of [
      [403, 'not_configured'],
      [500, 'source_error'],
    ] as const) {
      const provider = createTeamsPeopleDirectoryProvider({
        resolver: { searchUsers: async () => Promise.reject(new GraphRequestError(status, LEAK_TEXT)) },
        log: (line) => logs.push(line),
      });

      const result = await provider.search('anna', { limit: 5 });

      assert.equal(result.outcome === 'unavailable' ? result.code : '', contractCode);
      assertNoLeak(result, 'people lookup');
    }
    assert.ok(logs.some((line) => line.includes('people_search_failed') && line.includes(LEAK_MAIL)), 'the original is logged');
  });

  it('a Graph POST whose error body carries the markers reaches no readiness or repair message', async () => {
    const graph = new SimulatedGraph();
    const refs = new TeamsConversationReferenceCache();
    capture(refs);
    graph.install(GROUP_CHAT_ID, MIRA, { consented: ['TeamsActivity.Send.Chat'] });
    graph.fail(GROUP_CHAT_ID, 'upgrade', 400, 'BadRequest', LEAK_TEXT);
    const provider = createTeamsReadinessProvider({
      botLabel: () => MIRA.name,
      graph: new TeamsGraphResolver({ tenantId: TENANT_ID, clientId: 'app', clientSecret: 'simulated', log: () => {}, fetchImpl: graph.fetch }),
      refs,
    });

    const outcome = await provider.repairConsent(GROUP_CHAT_ID, { asChannelKey: MIRA.key });

    assert.equal(outcome.outcome === 'failed' ? outcome.code : '', 'graph_error');
    assertNoLeak(outcome, 'repair outcome');
    assert.ok(logged.some((line) => line.includes('graph_request_failed') && line.includes(LEAK_URL)), 'the original is logged');
  });
});

describe('#104 place 1 — a failed post and send as the bot', () => {
  it('a group post that Teams refuses returns channel_error with a fixed sentence', async () => {
    const refs = new TeamsConversationReferenceCache();
    capture(refs);
    const adapter = createTeamsConversationSendAdapter({
      refs,
      sendProactive: async () => {
        throw leakyConnectorError(403);
      },
    });

    const outcome = await adapter.sendToConversation(GROUP_CHAT_ID, { text: 'Hallo' }, { asChannelKey: MIRA.key });

    assert.deepEqual(outcome, {
      outcome: 'unreachable',
      code: 'channel_error',
      message: 'Teams did not accept the message. (HTTP 403, code send_failed)',
    });
    assert.ok(logged.some((line) => line.includes('send_failed') && line.includes(LEAK_URL)), 'the original is logged');
  });

  it('a 1:1 on the kernel reference passes no platform text', async () => {
    const refs = new TeamsConversationReferenceCache();
    capture(refs);
    const sendProactive = async (): Promise<void> => {
      throw leakyConnectorError(502);
    };
    const targeted = createTeamsTargetedSendAdapter({ sendProactive, retry: { sleep: async () => {} } });

    const direct = await targeted.sendToUser(
      { principalId: 'user:anna', conversationRef: { conversation: { id: 'a:1' }, bot: { id: MIRA.key } } },
      { text: 'x' },
    );

    assert.equal(direct.outcome === 'unreachable' ? direct.code : '', 'channel_error');
    assert.equal(direct.outcome === 'unreachable' ? direct.message : '', 'Teams did not accept the direct message. (HTTP 502, code direct_send_failed)');
    assertNoLeak(direct, 'direct outcome');
  });
});

describe('#104 place 3 — a 1:1 as the bot', () => {
  function directHarness() {
    const connector = new SimulatedConnector();
    const refs = new TeamsConversationReferenceCache();
    const adapter = createTeamsTargetedSendAdapter({
      sendProactive: connector.sendProactive,
      retry: { sleep: async () => {} },
      direct: { refs, openDirectConversation: connector.openDirectConversation, botLabel: () => MIRA.name },
    });
    const target = { principalId: `user:${ANNA.aadObjectId}`, userRef: { kind: 'teams-aad' as const, id: ANNA.aadObjectId } };
    return { connector, send: () => adapter.sendToUser(target, { text: 'x' }, { asChannelKey: MIRA.key }) };
  }

  it('every classified outcome keeps its code and drops the platform text', async () => {
    const cases = [
      [connectorError(403, 'ConversationBlockedByUser', LEAK_TEXT), 'blocked'],
      [connectorError(403, 'ForbiddenOperationException', LEAK_TEXT), 'app_not_installed'],
      [connectorError(404, 'NotFound', LEAK_TEXT), 'user_not_found'],
      [connectorError(400, 'BadArgument', LEAK_TEXT), 'channel_error'],
    ] as const;
    for (const [failure, code] of cases) {
      const h = directHarness();
      h.connector.failDirect(MIRA, ANNA, failure);

      const outcome = await h.send();

      assert.equal(outcome.outcome === 'unreachable' ? outcome.code : '', code);
      assertNoLeak(outcome, `direct outcome ${code}`);
    }
    assert.ok(logged.some((line) => line.includes('direct_send_failed') && line.includes(LEAK_URL)), 'the original is logged');
  });
});

describe('#104 place 4 — the roster', () => {
  const original = TeamsInfo.getPagedMembers;
  afterEach(() => {
    (TeamsInfo as unknown as { getPagedMembers: unknown }).getPagedMembers = original;
  });

  it('a refused member list gives statusDetail with the status and a fixed sentence', async () => {
    (TeamsInfo as unknown as { getPagedMembers: unknown }).getPagedMembers = async () => {
      throw Object.assign(new Error(LEAK_TEXT), { statusCode: 403 });
    };
    const refs = new TeamsConversationReferenceCache();
    capture(refs);
    const connector = new SimulatedConnector();
    const adapter = createTeamsRosterAdapter({ refs, roster: new TeamsRosterProvider({}), sendProactive: connector.sendProactive });

    const roster = await adapter.getRoster(GROUP_CHAT_ID, { asChannelKey: MIRA.key });

    assert.equal(roster?.status, 'unknown');
    assert.equal(roster?.statusDetail, 'HTTP 403: Teams did not return the member list of this conversation. (code roster_read_failed)');
    assert.ok(logged.some((line) => line.includes('roster_read_failed') && line.includes(LEAK_URL)), 'the original is logged');
  });

  it('a proactive turn that fails gives a fixed sentence too', async () => {
    const refs = new TeamsConversationReferenceCache();
    capture(refs);
    const adapter = createTeamsRosterAdapter({
      refs,
      roster: new TeamsRosterProvider({}),
      sendProactive: async () => {
        throw leakyConnectorError(401);
      },
    });

    const roster = await adapter.getRoster(GROUP_CHAT_ID, { asChannelKey: MIRA.key });

    assert.equal(roster?.statusDetail, 'No turn could be opened in this conversation as this bot, so the member list was not read. (HTTP 401, code roster_turn_failed)');
    assertNoLeak(roster, 'roster');
  });

  it('the default-bot path still throws, but a plugin-written error', async () => {
    const refs = new TeamsConversationReferenceCache();
    capture(refs);
    const adapter = createTeamsRosterAdapter({
      refs,
      roster: new TeamsRosterProvider({}),
      sendProactive: async () => {
        throw leakyConnectorError(401);
      },
    });

    await assert.rejects(adapter.getRoster(GROUP_CHAT_ID), (err: unknown) => {
      assertNoLeak((err as Error).message, 'roster throw');
      assert.equal((err as { code?: unknown }).code, 'roster_turn_failed');
      return true;
    });
  });
});

describe('#104 place 5 — readiness', () => {
  it('a failed post is reported later as cannot_post without its text', async () => {
    const refs = new TeamsConversationReferenceCache();
    capture(refs);
    const send = createTeamsConversationSendAdapter({
      refs,
      sendProactive: async () => {
        throw leakyConnectorError(403);
      },
    });
    await send.sendToConversation(GROUP_CHAT_ID, { text: 'Hallo' }, { asChannelKey: MIRA.key });
    const provider = createTeamsReadinessProvider({ botLabel: () => MIRA.name, refs });

    const report = await provider.check(GROUP_CHAT_ID, { asChannelKey: MIRA.key });
    const cannotPost = report.missing.find((issue) => issue.code === 'cannot_post');

    assert.ok(cannotPost, JSON.stringify(report.missing));
    assert.match(cannotPost.message, /failed \(HTTP 403, code send_failed\)\./);
    assertNoLeak(report, 'readiness report');
  });

  it('a Graph read that fails names status and code only', async () => {
    const graph = new SimulatedGraph();
    const refs = new TeamsConversationReferenceCache();
    capture(refs);
    graph.install(GROUP_CHAT_ID, MIRA);
    graph.fail(GROUP_CHAT_ID, 'permissionGrants', 503, 'ServiceUnavailable', LEAK_TEXT);
    const provider = createTeamsReadinessProvider({
      botLabel: () => MIRA.name,
      graph: new TeamsGraphResolver({ tenantId: TENANT_ID, clientId: 'app', clientSecret: 'simulated', log: () => {}, fetchImpl: graph.fetch }),
      refs,
    });

    const report = await provider.check(GROUP_CHAT_ID, { asChannelKey: MIRA.key });

    assert.deepEqual(report.missing.map((issue) => issue.code), ['graph_error']);
    assert.match(report.missing[0]?.message ?? '', /\(HTTP 503, code graph_request_failed\)/);
    assertNoLeak(report, 'readiness report');
  });
});
