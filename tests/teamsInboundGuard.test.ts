import { after, before, describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

import express from 'express';

// The router via the package entry (botbuilder is CJS, see
// messagesRouter.multibot.test.ts); the guard imports no runtime value.
import { createTeamsRouter } from '@idaria/channel-teams';
import { runGuardedTurn } from '../src/teamsInboundGuard.js';
import type { TeamsBot } from '../src/teamsBot.js';

/**
 * Field report (local Teams E2E): a POST on `/api/teams/messages` without an
 * activity `type` was never answered, for unauthenticated callers too. Every
 * request must now be answered, early and without a turn.
 */

let turns = 0;
const fakeBot = { run: async () => { turns += 1; } } as unknown as TeamsBot;

let server: Server;
let base: string;

before(async () => {
  const app = express();
  app.use(express.json());
  const { router } = createTeamsRouter({
    bot: fakeBot,
    bots: [{
      identity: {
        botSlug: 'hr',
        appId: '11111111-aaaa-4bbb-8ccc-111111111111',
        tenantId: 'tenant-a',
        appPasswordSecretRef: 'hr_password',
        appType: 'SingleTenant',
        displayName: 'HR',
      },
      appPassword: 'secret-a',
    }],
  });
  app.use('/api', router);
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
});

after(() => {
  server.closeAllConnections();
  server.close();
});

/** POST with a 3 s cap: a hanging request fails the test instead of the run. */
async function post(path: string, body: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: unknown }> {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(3_000),
  });
  const text = await res.text();
  // The guard answers JSON; botbuilder's own refusals are plain text.
  const isJson = (res.headers.get('content-type') ?? '').includes('json');
  return { status: res.status, body: isJson ? JSON.parse(text) as unknown : text };
}

const PATHS = ['/api/teams/messages', '/api/messages', '/api/teams/hr/messages'];

describe('inbound guard on the Teams messaging routes', () => {
  for (const path of PATHS) {
    it(`${path}: no type, no token → 401 at once`, async () => {
      const res = await post(path, { text: 'hallo' });
      assert.equal(res.status, 401);
      assert.deepEqual((res.body as { code: string }).code, 'teams.unauthenticated');
    });

    it(`${path}: no type, with a bearer token → 400 at once`, async () => {
      const res = await post(path, { text: 'hallo' }, { authorization: 'Bearer abc.def.ghi' });
      assert.equal(res.status, 400);
      assert.deepEqual((res.body as { code: string }).code, 'teams.invalid_activity');
    });
  }

  it('a typed activity without a token → 401, no turn', async () => {
    const res = await post('/api/teams/messages', { type: 'message', text: 'hallo' });
    assert.equal(res.status, 401);
    assert.equal(turns, 0);
  });

  it('a typed activity with a forged token is refused by the adapter (401), no turn', async () => {
    const res = await post(
      '/api/teams/messages',
      { type: 'message', text: 'hallo', serviceUrl: 'https://smba.trafficmanager.net/teams/', channelId: 'msteams' },
      { authorization: 'Bearer not-a-jwt' },
    );
    assert.equal(res.status, 401);
    assert.equal(turns, 0);
  });

  it('a non-object or array body → 400', async () => {
    assert.equal((await post('/api/teams/messages', [1, 2], { authorization: 'Bearer x' })).status, 400);
    assert.equal((await post('/api/teams/messages', { type: '  ' }, { authorization: 'Bearer x' })).status, 400);
  });
});

describe('runGuardedTurn', () => {
  function fakeRes() {
    const state = { status: 0, body: undefined as unknown, headersSent: false };
    const res = {
      get headersSent() { return state.headersSent; },
      status(code: number) { state.status = code; return res; },
      json(body: unknown) { state.body = body; state.headersSent = true; return res; },
    };
    return { state, res: res as never };
  }
  const req = { headers: { authorization: 'Bearer x' }, body: { type: 'message' } } as never;

  it('answers 500 when the adapter rejects without answering', async () => {
    const { state, res } = fakeRes();
    await runGuardedTurn(req, res, async () => { throw new Error('boom'); }, async () => {});
    assert.equal(state.status, 500);
  });

  it('answers 503 when authentication does not finish in time, and runs no turn afterwards', async () => {
    const { state, res } = fakeRes();
    let ran = false;
    await runGuardedTurn(
      req,
      res,
      async (_r, _s, logic) => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        await logic({});
      },
      async () => { ran = true; },
      { authDeadlineMs: 10 },
    );
    assert.equal(state.status, 503);
    assert.equal(ran, false);
  });

  it('runs the turn once the adapter authenticated it', async () => {
    const { state, res } = fakeRes();
    let ran = false;
    await runGuardedTurn(req, res, async (_r, _s, logic) => { await logic({}); }, async () => { ran = true; });
    assert.equal(ran, true);
    assert.equal(state.status, 0, 'the guard itself answered nothing');
  });
});
