import { isMoney } from '../analysis/money';
import { fromCentSums, measures, type Source, type SnapshotRow } from './source';
import { dimensions, shift, type Scope, type WindowInfo } from '../catalog';
import { DuckDBInstance, type DuckDBConnection } from '@duckdb/node-api';
import { load, type DataInfo } from './load';
import { type Fact } from './sample';

export interface OpenSnapshot extends Source {
  facts: Fact[];
  instance: DuckDBInstance;
  connections: DuckDBConnection[];
  next: number;
  inflight: number;
  retired: boolean;
}

/** Publish a fully loaded snapshot. Identifiers come from the fixed field allowlist.
 * The appender binds values directly, so data files never supply SQL. */
export async function openSnapshot(input: DataInfo & { rows: Fact[] }): Promise<OpenSnapshot> {
  const { rows, ...info } = input;
  const instance = await DuckDBInstance.create(':memory:', {
    threads: '2',
    enable_external_access: 'false',
    memory_limit: '256MB',
  });
  const connections: DuckDBConnection[] = [];
  try {
    const con = await instance.connect();
    connections.push(con);
    const labels = new Set(['day', 'region', 'location', 'category', 'product', 'channel']);
    await con.run(
      'CREATE TABLE facts (' +
        info.fields.map((k) => '"' + k + '" ' + (labels.has(k) ? 'VARCHAR' : 'DOUBLE')).join(',') +
        ')',
    );
    const appender = await con.createAppender('facts');
    try {
      for (const row of rows) {
        for (const key of info.fields) {
          const v = row[key];
          if (typeof v === 'string') appender.appendVarchar(v);
          else if (typeof v === 'number') appender.appendDouble(v);
          else throw new Error('Missing field');
        }
        appender.endRow();
      }
    } finally {
      appender.closeSync();
    }
    connections.push(await instance.connect());
    const opened: OpenSnapshot = {
      ...info,
      facts: rows,
      instance,
      connections,
      next: 0,
      inflight: 0,
      retired: false,
      select: (scope, window) => select(opened, scope, window),
      gaps: (scope) => gaps(opened, scope),
    };
    return opened;
  } catch (e) {
    for (const c of connections) c.closeSync();
    instance.closeSync();
    throw e;
  }
}
function closeWhenIdle(s: OpenSnapshot) {
  if (s.retired && s.inflight === 0 && s.connections.length) {
    for (const con of s.connections.splice(0)) con.closeSync();
    s.instance.closeSync();
  }
}
export function retire(s: OpenSnapshot) {
  s.retired = true;
  closeWhenIdle(s);
}
export async function withSnapshotConnection<T>(
  s: OpenSnapshot,
  run: (con: DuckDBConnection) => Promise<T>,
): Promise<T> {
  if (s.retired) throw new Error('Snapshot has been retired');
  const con = s.connections[s.next++ % s.connections.length];
  s.inflight++;
  try {
    return await run(con);
  } finally {
    s.inflight--;
    closeWhenIdle(s);
  }
}
/** Read by column to avoid building an intermediate object for each cell. */
export async function querySnapshot(
  s: OpenSnapshot,
  sql: string,
  values: string[] = [],
): Promise<SnapshotRow[]> {
  return withSnapshotConnection(s, async (con) => {
    const reader = await con.runAndReadAll(sql, values);
    const names = reader.columnNames();
    const cols = reader.getColumnsJS();
    const n = reader.currentRowCount;
    const rows: SnapshotRow[] = new Array(n);
    for (let i = 0; i < n; i++) {
      const out: SnapshotRow = {};
      for (let j = 0; j < names.length; j++) {
        const v = cols[j][i];
        if (typeof v === 'bigint' && !Number.isSafeInteger(Number(v))) throw new RangeError('Out of range');
        out[names[j]] = typeof v === 'bigint' ? Number(v) : (v as SnapshotRow[string]);
      }
      rows[i] = out;
    }
    return rows;
  });
}
// Version this process-wide slot when the adapter interface changes during hot reload.
const state = globalThis as typeof globalThis & { agenticSnapshotV4?: Promise<OpenSnapshot> };
export async function snapshot() {
  return (state.agenticSnapshotV4 ??= load()
    .then(openSnapshot)
    .catch((e) => {
      delete state.agenticSnapshotV4;
      throw e;
    }));
}
export async function closeSnapshot() {
  const s = state.agenticSnapshotV4;
  delete state.agenticSnapshotV4;
  if (s) retire(await s);
}

/** All identifiers come from the catalog. All external values are parameters. */
async function select(s: OpenSnapshot, scope: Scope, { from, to, previousFrom }: WindowInfo) {
  const { filters, report } = scope;
  const values = [from, previousFrom, to];
  const clauses = ['"day" BETWEEN ? AND ?'];
  for (const d of dimensions)
    if (filters[d]) {
      clauses.push(`"${d}" = ?`);
      values.push(filters[d]!);
    }
  const fields = measures(report);
  const cols = fields.map((k) =>
    isMoney(k) ? `SUM(CAST(ROUND("${k}" * 100) AS BIGINT)) AS "${k}"` : `SUM("${k}") AS "${k}"`,
  );
  const sql = `WITH selected AS (
 SELECT *, CASE WHEN "day" >= ? THEN 'current' ELSE 'previous' END AS period
 FROM facts WHERE ${clauses.join(' AND ')})
 SELECT period, "day", region, location, category, product, channel, COUNT(*) AS n, ${cols.join(',')}
 FROM selected
 GROUP BY period, GROUPING SETS ((), ("day"), (region), (region,location), (category), (category,product), (channel))`;
  return fromCentSums(await querySnapshot(s, sql, values), fields);
}
async function gaps(s: OpenSnapshot, scope: Scope) {
  const values = [shift(s.asOf, 1 - scope.days)];
  const where = ['"day">=?'];
  for (const d of dimensions)
    if (scope.filters[d]) {
      where.push(`"${d}"=?`);
      values.push(scope.filters[d]!);
    }
  const rows = await querySnapshot(
    s,
    `WITH products AS (
 SELECT location,region,product,SUM(listed) AS seen, SUM(listed-in_stock) AS lost
 FROM facts WHERE ${where.join(' AND ')} GROUP BY location,region,product)
 SELECT location,region,SUM(CASE WHEN seen=0 THEN 1 ELSE 0 END) AS missing,
 SUM(seen) AS listed, SUM(lost) AS unavailable, COALESCE(MAX(lost/NULLIF(seen,0)),0) AS worst
 FROM products GROUP BY location,region`,
    values,
  );
  return rows.map((r) => ({
    location: String(r.location),
    region: String(r.region),
    missingProducts: Number(r.missing),
    listed: Number(r.listed) > 0,
    worstStockoutRate: Number(r.worst),
    unavailable: Number(r.unavailable),
  }));
}
