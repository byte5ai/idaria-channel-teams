import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';

// Pure mapping, so the relative import is enough (no adapter, no dist).
import { membershipHints, teamsCoInviteHints } from '../src/teamsCoInviteHints.js';

const APP = '28:0A1B2C3D-0000-4000-8000-000000000001';

describe('teamsCoInviteHints (idaria ADR 0386)', () => {
  it('names the bot that was added, as the kernel routes it', () => {
    assert.deepEqual(teamsCoInviteHints({ recipient: { id: ` ${APP} `, name: 'Mira' }, channelData: undefined }), {
      botChannelKey: APP.toLowerCase(),
    });
  });

  it('names the team of a team-scope activity by its group id, not by the thread id', () => {
    assert.deepEqual(
      teamsCoInviteHints({
        recipient: { id: APP, name: 'Mira' },
        channelData: { team: { id: '19:abc@thread.tacv2', aadGroupId: ' 11111111-2222-3333-4444-555555555555 ' } },
      }),
      { botChannelKey: APP.toLowerCase(), scopeId: '11111111-2222-3333-4444-555555555555' },
    );
  });

  it('states no team in a chat, and none from malformed channel data', () => {
    for (const channelData of [undefined, null, 'x', { team: 'x' }, { team: {} }, { team: { aadGroupId: '  ' } }, { team: { aadGroupId: 7 } }]) {
      assert.equal(teamsCoInviteHints({ recipient: { id: APP, name: '' }, channelData }).scopeId, undefined);
    }
  });

  it('states no bot when the recipient is not a bot identity', () => {
    for (const recipient of [undefined, { id: '', name: '' }, { id: '29:user', name: '' }, { id: '28:', name: '' }]) {
      assert.equal(
        teamsCoInviteHints({ recipient: recipient as never, channelData: undefined }).botChannelKey,
        undefined,
      );
    }
  });
});

describe('membershipHints (idaria ADR 0386)', () => {
  const activity = {
    recipient: { id: APP, name: 'Mira' },
    channelData: { team: { aadGroupId: '11111111-2222-3333-4444-555555555555' } },
  };
  const scopeId = '11111111-2222-3333-4444-555555555555';

  it('names this bot when it was added', () => {
    assert.deepEqual(membershipHints(activity, 'added'), { botChannelKey: APP.toLowerCase(), scopeId });
  });

  it('lists this bot among the bots that left when it was removed', () => {
    assert.deepEqual(membershipHints(activity, 'removed'), { removedBotChannelKeys: [APP.toLowerCase()], scopeId });
  });

  it('names no bot when people came or went, but still the team', () => {
    assert.deepEqual(membershipHints(activity, 'other'), { scopeId });
    assert.deepEqual(membershipHints({ recipient: activity.recipient, channelData: undefined }, 'other'), {});
  });
});
