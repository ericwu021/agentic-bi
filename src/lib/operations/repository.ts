import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { type Area, type Inputs, type RecordSet, prepare, recordKey, transition } from './engine';

export function transact(area: Area, input: Inputs, body?: unknown) {
  const data = prepare(area, input);
  const key = recordKey(area, input);
  // A stable workspace can span data refreshes, even when its revision stays the same.
  const version = createHash('sha256')
    .update(JSON.stringify([key, input.version]))
    .digest('hex');
  const dir = process.env.BI_NOTEBOOK_DIR?.trim() || join(process.cwd(), '.agentic-bi');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(dir, 'workspaces.sqlite'));
  try {
    db.exec(
      'PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS workspaces(id TEXT PRIMARY KEY,payload TEXT NOT NULL); BEGIN IMMEDIATE;',
    );
    const row = db.prepare('SELECT payload FROM workspaces WHERE id=?').get(key);
    const prev = row ? (JSON.parse(String(row.payload)) as RecordSet<Area>) : undefined;
    const { record, view, changed } = transition(area, data, { sample: input.sample, version }, prev, body);
    if (changed)
      db.prepare(
        'INSERT INTO workspaces(id,payload) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload',
      ).run(key, JSON.stringify(record));
    db.exec('COMMIT;');
    return view;
  } finally {
    db.close();
  }
}
