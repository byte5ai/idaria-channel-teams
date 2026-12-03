import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';

import type { TurnContext } from 'botbuilder';
import type { Pool } from 'pg';

import {
  OBSERVED_CONVERSATION_KEEP_MS,
  OBSERVED_CONVERSATION_RESAVE_MS,
  parseObservedConversation,
  PgTeamsObservedConversationStore,
  TeamsConversationObserver,
} from '@idaria/channel-teams';
import type { TeamsConversation, TeamsObservedConversationPersistence } from '@idaria/channel-teams';

// Observed conversations across a restart: the store against a stateful
// stand-in for its table, and the observer against a recording persistence.

interface Row {
  conversation_id: string;
  conversation: unknown;
  seen_at: string;
}

class FakeTable {
  readonly rows = new Map<string, Row>();
  failWith: Error | undefined;
  statements = 0;

  readonly pool = {
    query: async (text: string, params: unknown[] = []) => {
      this.statements += 1;
      if (this.failWith) throw this.failWith;
      if (text.startsWith('CREATE')) return { rows: [] };
      if (text.startsWith('INSERT')) {
        const [id, json, seenAt] = params as [string, string, string];
        this.rows.set(id, { conversation_id: id, conversation: JSON.parse(json), seen_at: seenAt });
        return { rows: [] };
      }
      if (text.startsWith('DELETE')) {
        const [cutoff] = params as [string];
        for (const [id, row] of this.rows) if (row.seen_at < cutoff) this.rows.delete(id);
        return { rows: [] };
      }
      if (text.startsWith('SELECT')) return { rows: [...this.rows.values()] };
      throw new Error(`unexpected statement: ${text}`);
    },
  } as unknown as Pick<Pool, 'query'>;
}

const NOW = Date.parse('2026-12-03T08:00:00Z');

const chat = (over: Partial<TeamsConversation> = {}): TeamsConversation => ({
  conversationId: '19:abc@thread.v2',
  conversationType: 'groupChat',
  label: 'Teams · Vertrieb',
  tenantId: 'tenant-1',
  members: ['Alice Adams', 'Bob Brown'],
  memberCount: 2,
  lastSeenAt: NOW,
  ...over,
});

describe('PgTeamsObservedConversationStore', () => {
  it('returns what was saved, with the row time as last-seen', async () => {
    const table = new FakeTable();
    const store = new PgTeamsObservedConversationStore(table.pool, undefined, () => NOW);
    await store.save(chat());
    await store.save(chat({ label: 'Teams · Vertrieb EMEA' }));
    assert.deepEqual(await store.loadAll(), [chat({ label: 'Teams · Vertrieb EMEA' })]);
  });

  it('drops conversations past the keep time', async () => {
    const table = new FakeTable();
    const store = new PgTeamsObservedConversationStore(table.pool, undefined, () => NOW);
    await store.save(chat({ conversationId: 'old', lastSeenAt: NOW - OBSERVED_CONVERSATION_KEEP_MS - 1000 }));
    await store.save(chat({ conversationId: 'recent', lastSeenAt: NOW - 1000 }));
    assert.deepEqual((await store.loadAll()).map((c) => c.conversationId), ['recent']);
    assert.deepEqual([...table.rows.keys()], ['recent']);
  });

  it('skips a row that is not a conversation', async () => {
    const table = new FakeTable();
    table.rows.set('bad', { conversation_id: 'bad', conversation: { members: 'x' }, seen_at: new Date(NOW).toISOString() });
    const store = new PgTeamsObservedConversationStore(table.pool, undefined, () => NOW);
    assert.deepEqual(await store.loadAll(), []);
  });

  it('an unreachable table is logged once and degrades to nothing kept', async () => {
    const table = new FakeTable();
    table.failWith = new Error('permission denied for schema public');
    const logs: string[] = [];
    const store = new PgTeamsObservedConversationStore(table.pool, (m) => logs.push(m), () => NOW);
    await store.save(chat());
    assert.deepEqual(await store.loadAll(), []);
    assert.equal(logs.length, 1);
    assert.match(logs[0]!, /kept in memory only.*permission denied/);
  });
});

describe('parseObservedConversation', () => {
  it('takes id and time from the row and ignores foreign fields', () => {
    assert.deepEqual(
      parseObservedConversation(
        'a:dm1',
        { conversationId: 'other', label: 'Teams · DM · Alice', peerName: 'Alice', lastSeenAt: 1, extra: true, members: [] },
        NOW,
      ),
      { conversationId: 'a:dm1', label: 'Teams · DM · Alice', peerName: 'Alice', lastSeenAt: NOW },
    );
  });

  it('refuses a row without a label', () => {
    assert.equal(parseObservedConversation('x', { conversationType: 'personal' }, NOW), undefined);
    assert.equal(parseObservedConversation('x', null, NOW), undefined);
  });
});

class RecordingPersistence implements TeamsObservedConversationPersistence {
  readonly saves: TeamsConversation[] = [];
  stored: TeamsConversation[] = [];
  failSave: Error | undefined;
  failLoad: Error | undefined;

  async save(conversation: TeamsConversation): Promise<void> {
    if (this.failSave) throw this.failSave;
    this.saves.push(conversation);
  }

  async loadAll(): Promise<readonly TeamsConversation[]> {
    if (this.failLoad) throw this.failLoad;
    return this.stored;
  }
}

const turn = (activity: Record<string, unknown>): TurnContext => ({ activity }) as unknown as TurnContext;
const dmTurn = (name = 'Alice Adams'): TurnContext =>
  turn({ conversation: { id: 'a:dm1', conversationType: 'personal' }, from: { id: 'u1', name } });
const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe('TeamsConversationObserver persistence', () => {
  it('lists restored conversations after a restart', async () => {
    const persistence = new RecordingPersistence();
    persistence.stored = [chat(), chat({ conversationId: 'a:dm1', conversationType: 'personal', label: 'Teams · DM · Alice Adams' })];
    const observer = new TeamsConversationObserver();
    observer.attachPersistence(persistence);
    assert.equal(await observer.restore(), 2);
    assert.deepEqual(observer.list().map((c) => c.label).sort(), ['Teams · DM · Alice Adams', 'Teams · Vertrieb']);
  });

  it('a conversation seen before the restore finished stays as seen', async () => {
    const persistence = new RecordingPersistence();
    persistence.stored = [chat({ conversationId: 'a:dm1', conversationType: 'personal', label: 'Teams · DM · Old Name' })];
    const observer = new TeamsConversationObserver();
    observer.attachPersistence(persistence);
    observer.observe(dmTurn('Alice Adams'));
    assert.equal(await observer.restore(), 0);
    assert.equal(observer.list()[0]?.label, 'Teams · DM · Alice Adams');
  });

  it('writes a new conversation once, and again only when it changes or after the resave time', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: NOW });
    const persistence = new RecordingPersistence();
    const observer = new TeamsConversationObserver();
    observer.attachPersistence(persistence);

    observer.observe(dmTurn());
    t.mock.timers.tick(60_000);
    observer.observe(dmTurn());
    await settle();
    assert.equal(persistence.saves.length, 1);

    observer.observe(dmTurn('Alice Brown'));
    await settle();
    assert.equal(persistence.saves.length, 2);
    assert.equal(persistence.saves[1]?.label, 'Teams · DM · Alice Brown');

    t.mock.timers.tick(OBSERVED_CONVERSATION_RESAVE_MS);
    observer.observe(dmTurn('Alice Brown'));
    await settle();
    assert.equal(persistence.saves.length, 3);
  });

  it('a restored conversation is not written again by its next message', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: NOW });
    const persistence = new RecordingPersistence();
    persistence.stored = [
      { conversationId: 'a:dm1', conversationType: 'personal', label: 'Teams · DM · Alice Adams', peerName: 'Alice Adams', lastSeenAt: NOW - 1000 },
    ];
    const observer = new TeamsConversationObserver();
    observer.attachPersistence(persistence);
    await observer.restore();
    observer.observe(dmTurn());
    await settle();
    assert.equal(persistence.saves.length, 0);
  });

  it('writes the roster once it arrives', async () => {
    const persistence = new RecordingPersistence();
    const observer = new TeamsConversationObserver(undefined, async () => ({ names: ['Alice Adams', 'Bob Brown'], count: 2 }));
    observer.attachPersistence(persistence);
    observer.observe(turn({ conversation: { id: '19:g@thread.skype', conversationType: 'groupChat' } }));
    await settle();
    await settle();
    assert.deepEqual(persistence.saves.at(-1)?.members, ['Alice Adams', 'Bob Brown']);
    assert.equal(persistence.saves.at(-1)?.label, 'Teams · Group chat: Alice, Bob');
  });

  it('a failed write is logged, does not break the turn, and is tried again', async () => {
    const persistence = new RecordingPersistence();
    persistence.failSave = new Error('connection terminated');
    const logs: string[] = [];
    const observer = new TeamsConversationObserver();
    observer.attachPersistence(persistence, (m) => logs.push(m));
    observer.observe(dmTurn());
    await settle();
    assert.equal(observer.size(), 1);
    assert.match(logs[0]!, /'a:dm1' was not saved \(connection terminated\)/);

    persistence.failSave = undefined;
    observer.observe(dmTurn());
    await settle();
    assert.equal(persistence.saves.length, 1);
  });

  it('a failed read leaves the list empty and says so', async () => {
    const persistence = new RecordingPersistence();
    persistence.failLoad = new Error('relation does not exist');
    const logs: string[] = [];
    const observer = new TeamsConversationObserver();
    observer.attachPersistence(persistence, (m) => logs.push(m));
    assert.equal(await observer.restore(), 0);
    assert.equal(observer.size(), 0);
    assert.match(logs[0]!, /could not be read back \(relation does not exist\)/);
  });
});
