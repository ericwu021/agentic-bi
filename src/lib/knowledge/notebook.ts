import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import type { Analysis } from '../agent/adHocAgentRun';
import type { ReportId } from '../catalog';
import { Problem } from '../problem';
import { allow } from '../policy';

export type Note = { analysis: Analysis; comments: { body: string; created: string }[] };
const id = z.uuid();
export const noteCommand = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('save'), id }),
  z.strictObject({ action: z.literal('comment'), id, body: z.string().trim().min(1).max(2000) }),
  z.strictObject({ action: z.literal('remove'), id }),
]);
type Command = z.infer<typeof noteCommand>;
const state = globalThis as typeof globalThis & { pendingAnalyses?: Map<string, Analysis> };
// Only the server's evidence can become a saved analysis. Unpinned answers expire.
const pending = (state.pendingAnalyses ??= new Map());
const expire = () => {
  for (const [key, run] of pending) if (Date.now() - Date.parse(run.created) > 3600000) pending.delete(key);
};
export function remember(a: Analysis) {
  if (a.status !== 'answered') return;
  expire();
  if (pending.size >= 100) pending.delete(pending.keys().next().value!);
  pending.set(a.id, a);
}
export function notebook(version: string, allowed: ReportId[], cmd?: Command): Note[] {
  if (!/^[0-9a-f]{12}$/.test(version)) throw new Problem(500, 'Invalid data version.');
  const dir = process.env.BI_NOTEBOOK_DIR?.trim() || join(process.cwd(), '.agentic-bi');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(dir, 'notes.sqlite'));
  try {
    db.exec(`PRAGMA busy_timeout=3000;
   PRAGMA foreign_keys=ON;
   CREATE TABLE IF NOT EXISTS analyses(id TEXT PRIMARY KEY, version TEXT NOT NULL, report TEXT NOT NULL, payload TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS replies(id INTEGER PRIMARY KEY, analysis TEXT REFERENCES analyses(id) ON DELETE CASCADE, body TEXT NOT NULL, created TEXT NOT NULL);`);
    const slots = allowed.map(() => '?').join(',');
    const where = `version=? AND report IN (${slots})`;
    if (cmd) {
      if (cmd.action === 'save') {
        expire();
        const a = pending.get(cmd.id);
        if (!a || a.version !== version)
          throw new Problem(410, 'Run the question again to save a fresh result.');
        allow(allowed, a.scope.report);
        db.prepare('INSERT OR IGNORE INTO analyses VALUES (?,?,?,?)').run(
          a.id,
          version,
          a.scope.report,
          JSON.stringify(a),
        );
      } else {
        const entry = db
          .prepare(`SELECT id FROM analyses WHERE id=? AND ${where}`)
          .get(cmd.id, version, ...allowed);
        if (!entry) throw new Problem(404, 'Analysis unavailable.');
        if (cmd.action === 'remove') db.prepare('DELETE FROM analyses WHERE id=?').run(cmd.id);
        else
          db.prepare('INSERT INTO replies(analysis,body,created) VALUES (?,?,?)').run(
            cmd.id,
            cmd.body,
            new Date().toISOString(),
          );
      }
    }
    const rows = db
      .prepare(`SELECT id,payload FROM analyses WHERE ${where} ORDER BY rowid DESC`)
      .all(version, ...allowed);
    const replies = db.prepare('SELECT body,created FROM replies WHERE analysis=? ORDER BY id');
    return rows.map((row) => ({
      analysis: JSON.parse(String(row.payload)) as Analysis,
      comments: replies.all(row.id).map((r) => ({ body: String(r.body), created: String(r.created) })),
    }));
  } finally {
    db.close();
  }
}
