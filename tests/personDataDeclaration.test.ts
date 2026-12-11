// idaria ADR 0426 — the person data declaration in `permissions.sql.tables`.
// The kernel refuses to activate a plugin whose declaration has a problem, so
// a typo has to fail here and not in an administrator's purge. The parsers are the
// ones the kernel runs (`@idaria/plugin-api` >= 1.137.0).
import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { parsePersonPathsDeclaration, parseSqlTablesDeclaration } from '@idaria/plugin-api';
import { parse } from 'yaml';

import { QUESTION_CARDS_TABLE } from '../src/teamsQuestionCardStore.js';
import { MEETING_STATES_TABLE } from '../src/teamsMeetingStateStore.js';
import { OBSERVED_CONVERSATIONS_TABLE } from '../src/teamsObservedConversationStore.js';

const root = process.cwd();

interface Manifest {
  permissions: {
    sql: { ledger: string; tables?: unknown };
    memory?: { person_paths?: unknown };
  };
}

const manifest = parse(readFileSync(join(root, 'manifest.yaml'), 'utf8')) as Manifest;

/** Every table the migrations create. */
function migrationTables(): string[] {
  const names = new Set<string>();
  for (const file of readdirSync(join(root, 'migrations'))) {
    const sql = readFileSync(join(root, 'migrations', file), 'utf8');
    for (const match of sql.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?([a-z_][a-z0-9_]*)/gi)) names.add(match[1]!);
  }
  return [...names].sort();
}

/** Tables the plugin owns but does not declare, and why (reported to the
 *  administrator as `plugin_data_undeclared`, which is the truth for them). */
const UNDECLARED_ON_PURPOSE: Readonly<Record<string, string>> = {
  [QUESTION_CARDS_TABLE]: 'candidate AAD ids at card.questions[].candidates[]: two array levels, json_path allows one',
  [OBSERVED_CONVERSATIONS_TABLE]: 'display names without any identity key ADR 0426 can match',
};

/** Kernel tables this plugin uses; the kernel declares them itself
 *  (`kernelPersonData.ts`), a manifest naming them is refused. */
const KERNEL_TABLES = ['teams_attachments', 'teams_conversation_refs'];

describe('idaria ADR 0426 — person data declaration', () => {
  it('permissions.sql.tables parses without issues', () => {
    const { issues } = parseSqlTablesDeclaration(manifest.permissions.sql.tables);
    assert.deepEqual(issues, []);
  });

  it('declares the ledger and every migration table, except the documented ones', () => {
    const { tables } = parseSqlTablesDeclaration(manifest.permissions.sql.tables);
    const declared = tables.map((t) => t.name).sort();
    const expected = [manifest.permissions.sql.ledger, ...migrationTables()]
      .filter((name) => !(name in UNDECLARED_ON_PURPOSE))
      .sort();
    assert.deepEqual(declared, expected);
    // The stores' runtime DDL creates the same tables as the migrations.
    const fromMigrations = migrationTables();
    for (const name of [QUESTION_CARDS_TABLE, MEETING_STATES_TABLE, OBSERVED_CONVERSATIONS_TABLE]) {
      assert.ok(fromMigrations.includes(name), `${name} has a migration`);
    }
  });

  it('the ledger carries no person keys and no kernel table is named', () => {
    const { tables } = parseSqlTablesDeclaration(manifest.permissions.sql.tables);
    const ledger = tables.find((t) => t.name === manifest.permissions.sql.ledger);
    assert.equal(ledger?.person, 'none');
    for (const name of KERNEL_TABLES) assert.ok(!tables.some((t) => t.name === name), `${name} is the kernel's`);
  });

  it('declares no memory person paths (the plugin owns no memory tree)', () => {
    const { paths, issues } = parsePersonPathsDeclaration(manifest.permissions.memory?.person_paths);
    assert.deepEqual(issues, []);
    assert.deepEqual(paths, []);
  });
});
