import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';

import { clientTimeZone } from '@idaria/channel-teams';

/**
 * The plugin states the person's zone only as the Teams client reported it.
 * Without one it states none, so the kernel reads the turn's clock in its
 * instance zone, the zone the turn's routines and triggers run in.
 */
describe('the zone a Teams turn states', () => {
  it('is the client-reported localTimezone', () => {
    assert.deepEqual(clientTimeZone({ localTimezone: 'America/New_York' }), { userTimeZone: 'America/New_York' });
  });

  it('is left out when the client reports none, never a fixed zone', () => {
    assert.deepEqual(clientTimeZone({}), {});
    assert.deepEqual(clientTimeZone({ localTimezone: '' }), {});
    assert.deepEqual(clientTimeZone({ localTimezone: 42 }), {});
    assert.deepEqual(clientTimeZone(undefined), {});
  });
});
