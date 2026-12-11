// The conversations the bot has been messaged in, kept across restarts.
//
// WHY. The administrator's channel list is built from what the observer has seen,
// and that lived in memory. The instance restarts on every deploy; after one,
// every conversation but the catch-all was gone from the list until somebody
// wrote in it again, and a binding on such a conversation was shown as stale
// under its raw id. The binding itself is the kernel's and kept routing.
//
// Same rules as `teamsMeetingStateStore.ts`: the table comes from
// `migrations/0003_observed_conversations.sql`, the same statements run at
// first use, every statement is a single autocommit query (transaction-mode
// pooler), and every failure degrades to memory with one log line.

import type { Pool } from 'pg';

import type {
  TeamsConversation,
  TeamsObservedConversationPersistence,
} from './teamsConversationObserver.js';

export const OBSERVED_CONVERSATIONS_TABLE = 'teams_observed_conversations';
/** A conversation nobody wrote in for this long leaves the list. */
export const OBSERVED_CONVERSATION_KEEP_MS = 180 * 24 * 60 * 60 * 1000;

/** The table, as `migrations/0003_observed_conversations.sql` creates it;
 *  `tests/sqlMigrations.test.ts` keeps both equal. */
export const OBSERVED_CONVERSATIONS_DDL: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS ${OBSERVED_CONVERSATIONS_TABLE} (
     conversation_id TEXT        PRIMARY KEY,
     conversation    JSONB       NOT NULL,
     seen_at         TIMESTAMPTZ NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS ${OBSERVED_CONVERSATIONS_TABLE}_seen_idx ON ${OBSERVED_CONVERSATIONS_TABLE} (seen_at)`,
];

const optionalString = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length > 0 ? value : undefined;

/** A stored row as a conversation, or `undefined` when it is not one. The
 *  row's own id and time win over what the JSON says. */
export function parseObservedConversation(
  conversationId: string,
  stored: unknown,
  seenAt: number,
): TeamsConversation | undefined {
  if (typeof stored !== 'object' || stored === null) return undefined;
  const row = stored as Record<string, unknown>;
  const label = optionalString(row['label']);
  if (label === undefined || !Number.isFinite(seenAt)) return undefined;
  const conversationType = optionalString(row['conversationType']);
  const tenantId = optionalString(row['tenantId']);
  const teamAadGroupId = optionalString(row['teamAadGroupId']);
  const peerName = optionalString(row['peerName']);
  const members = Array.isArray(row['members'])
    ? row['members'].filter((name): name is string => typeof name === 'string')
    : undefined;
  const memberCount =
    typeof row['memberCount'] === 'number' && Number.isFinite(row['memberCount'])
      ? row['memberCount']
      : undefined;
  return {
    conversationId,
    ...(conversationType !== undefined ? { conversationType } : {}),
    label,
    ...(tenantId !== undefined ? { tenantId } : {}),
    ...(teamAadGroupId !== undefined ? { teamAadGroupId } : {}),
    ...(peerName !== undefined ? { peerName } : {}),
    ...(members !== undefined && members.length > 0 ? { members } : {}),
    ...(memberCount !== undefined ? { memberCount } : {}),
    lastSeenAt: seenAt,
  };
}

interface ObservedRow {
  conversation_id: string;
  conversation: unknown;
  seen_at: Date | string;
}

export class PgTeamsObservedConversationStore implements TeamsObservedConversationPersistence {
  private ready: Promise<boolean> | undefined;

  constructor(
    private readonly pool: Pick<Pool, 'query'>,
    private readonly log?: (message: string) => void,
    private readonly now: () => number = Date.now,
  ) {}

  private ensureTable(): Promise<boolean> {
    this.ready ??= (async () => {
      try {
        for (const statement of OBSERVED_CONVERSATIONS_DDL) await this.pool.query(statement);
        return true;
      } catch (err) {
        this.log?.(
          `[teams] observed conversations are kept in memory only: the table '${OBSERVED_CONVERSATIONS_TABLE}' could not be created or reached (${err instanceof Error ? err.message : String(err)}). After a restart of the Teams channel, a conversation is listed again once somebody writes in it.`,
        );
        return false;
      }
    })();
    return this.ready;
  }

  async save(conversation: TeamsConversation): Promise<void> {
    if (!(await this.ensureTable())) return;
    await this.pool.query(
      `INSERT INTO ${OBSERVED_CONVERSATIONS_TABLE} (conversation_id, conversation, seen_at)
       VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (conversation_id) DO UPDATE SET
         conversation = EXCLUDED.conversation, seen_at = EXCLUDED.seen_at`,
      [
        conversation.conversationId,
        JSON.stringify(conversation),
        new Date(conversation.lastSeenAt).toISOString(),
      ],
    );
  }

  /** Every kept conversation. Rows past the keep time are deleted first. */
  async loadAll(): Promise<readonly TeamsConversation[]> {
    if (!(await this.ensureTable())) return [];
    const cutoff = new Date(this.now() - OBSERVED_CONVERSATION_KEEP_MS).toISOString();
    await this.pool.query(`DELETE FROM ${OBSERVED_CONVERSATIONS_TABLE} WHERE seen_at < $1`, [cutoff]);
    const result = await this.pool.query<ObservedRow>(
      `SELECT conversation_id, conversation, seen_at FROM ${OBSERVED_CONVERSATIONS_TABLE}`,
    );
    return result.rows.flatMap((row) => {
      const conversation = parseObservedConversation(
        row.conversation_id,
        row.conversation,
        new Date(row.seen_at).getTime(),
      );
      return conversation ? [conversation] : [];
    });
  }
}
