import {
  reports,
  dimensions,
  shift,
  type Scope,
  type Board,
  type Values,
  type Dimension,
  type Pair,
  type Segment,
} from '../catalog';
import { Problem } from '../problem';
import { scopeSchema } from '../scope';
import { evaluate, type SnapshotRow, type Source } from './source';
export function validateScope(s: Source, input: Scope) {
  const result = scopeSchema.safeParse(input);
  if (!result.success) throw new Problem(400, 'Invalid analysis scope.');
  const { report, days, filters } = result.data;
  if (!s.available.includes(report)) throw new Problem(403, 'Report unavailable.');
  if (!s.days.includes(days)) throw new Problem(422, 'This comparison needs more days of data.');
  for (const d of dimensions)
    if (filters[d] && !s.options[d].includes(filters[d]!))
      throw new Problem(422, 'Unknown filter. Reset the selection.');
  if (report === 'delivery' && filters.channel && filters.channel !== 'Delivery')
    throw new Problem(422, 'This report uses the Delivery channel.');
  return { report, days, filters: report === 'delivery' ? { ...filters, channel: 'Delivery' } : filters };
}
const caches = new WeakMap<Source, Map<string, Promise<Board>>>();
export function readBoard(s: Source, input: Scope) {
  const scope = validateScope(s, input);
  let cache = caches.get(s);
  if (!cache) {
    cache = new Map();
    caches.set(s, cache);
  }
  const id = JSON.stringify(scope);
  const pending = cache.get(id);
  if (pending) return pending;
  const run = compute(s, scope).catch((e) => {
    cache.delete(id);
    throw e;
  });
  if (cache.size >= 40) cache.delete(cache.keys().next().value!);
  cache.set(id, run);
  return run;
}
async function compute(s: Source, scope: Scope): Promise<Board> {
  const { days, report } = scope;
  const keys = reports[report].keys;
  const to = s.asOf,
    from = shift(to, 1 - days),
    previousFrom = shift(from, -days),
    previousTo = shift(from, -1);
  const rows = await s.select(scope, { from, to, previousFrom, previousTo });
  const empty = (): Pair => ({ current: {}, previous: {} });
  const totals = empty();
  const byDay = new Map<string, Values>();
  let count = 0,
    previousCount = 0;
  const grouped: Record<Dimension, Map<string, Segment>> = {
    region: new Map(),
    location: new Map(),
    category: new Map(),
    product: new Map(),
    channel: new Map(),
  };
  const read = (row: SnapshotRow): Values => evaluate(keys, row);
  for (const row of rows) {
    const side = row.period === 'current' ? 'current' : 'previous';
    if (row.day) {
      byDay.set(String(row.day), read(row));
      continue;
    }
    const dim: Dimension | undefined = row.location
      ? 'location'
      : row.product
        ? 'product'
        : row.region
          ? 'region'
          : row.category
            ? 'category'
            : row.channel
              ? 'channel'
              : undefined;
    if (!dim) {
      totals[side] = read(row);
      if (side === 'current') count = Number(row.n);
      else previousCount = Number(row.n);
      continue;
    }
    const key = String(row[dim]);
    const parent =
      dim === 'location' ? String(row.region) : dim === 'product' ? String(row.category) : undefined;
    const segment = grouped[dim].get(key) ?? { key, parent, ...empty() };
    segment[side] = read(row);
    grouped[dim].set(key, segment);
  }
  if (!count && !previousCount)
    throw new Problem(422, 'No observations match these filters. Clear a filter and try again.');
  const breakdown = Object.fromEntries(
    dimensions.map((d) => [d, [...grouped[d].values()].sort((a, b) => a.key.localeCompare(b.key, 'en'))]),
  ) as Record<Dimension, Segment[]>;
  const series = Array.from({ length: days }, (_, i) => {
    const day = shift(from, i),
      prior = shift(previousFrom, i);
    return { day, prior, current: byDay.get(day) ?? {}, previous: byDay.get(prior) ?? {} };
  });
  return {
    ...totals,
    scope,
    window: { from, to, previousFrom, previousTo },
    count,
    previousCount,
    source: s.source,
    version: s.version,
    series,
    breakdown,
  };
}
