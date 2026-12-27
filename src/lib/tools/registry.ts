import { z } from 'zod';
import {
  dimensions,
  metrics,
  reports,
  labels,
  change,
  type Board,
  type Dimension,
  type ReportId,
  type Scope,
  type MetricId,
} from '../catalog';
import { difference } from '../analysis/money';
import { decomposeSalesDeltaByQuantity, quantile } from '../analysis/growth';
import type { Source } from '../data/source';
import { readBoard } from '../data/board';
import { rankStores } from '../data/replenish';
import { filtersSchema } from '../scope';
import { Problem } from '../problem';
import { allow } from '../access';

export type Evidence = { tool: string; input: Record<string, unknown>; output: Record<string, unknown> };
export type Tool = {
  name: string;
  description: string;
  schema: z.ZodObject;
  run: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
};
export const sourceOf = (b: Board) => ({
  source: b.source,
  version: b.version,
  scope: b.scope,
  window: b.window,
  rows: b.count,
  previousRows: b.previousCount,
});
const metricInfo = (id: MetricId) => ({ id, ...metrics[id] });
export function summarize(b: Board) {
  return {
    ...sourceOf(b),
    current: b.current,
    previous: b.previous,
    definitions: reports[b.scope.report].keys.map(metricInfo),
  };
}
export function breakdown(
  b: Board,
  id: MetricId,
  by: Dimension,
  sort: 'highest' | 'lowest' | 'change',
  limit: number,
) {
  const values = b.breakdown[by].map((r) => {
    const current = r.current[id] ?? null,
      previous = r.previous[id] ?? null;
    return {
      name: r.key,
      current,
      previous,
      difference: current != null && previous != null ? current - previous : null,
      change: change(id, r),
    };
  });
  const field = sort === 'change' ? 'difference' : 'current';
  const ranked = values
    .filter((v) => v[field] != null)
    .sort(
      (a, b) =>
        (sort === 'lowest' ? 1 : -1) * (a[field]! - b[field]!) || a.name.localeCompare(b.name, 'en'),
    );
  const observed = values.flatMap((x) => (x.current == null ? [] : [x.current]));
  return {
    ...sourceOf(b),
    metric: metricInfo(id),
    dimension: labels[by],
    sort,
    groups: values.length,
    rankable: ranked.length,
    median: quantile(observed, 0.5),
    changeUnit: metrics[id].unit === 'rate' ? 'percentage points' : 'percent',
    segments: ranked.slice(0, limit),
  };
}
export function explainGrowth(b: Board) {
  const { current: a, previous: p } = b;
  if (a.units == null || a.revenue == null || p.units == null || p.revenue == null || !a.units || !p.units)
    throw new Problem(422, 'Both periods need positive unit sales for a price and volume split.');
  const change = difference(a.revenue, p.revenue);
  const split = decomposeSalesDeltaByQuantity(a.revenue, p.revenue, a.units, p.units);
  const contributions = b.breakdown.category
    .map((row) => {
      const delta = difference(row.current.revenue ?? 0, row.previous.revenue ?? 0);
      return {
        name: row.key,
        delta,
        netShare: change !== 0 ? delta / change : null,
        hasBothPeriods: row.current.revenue != null && row.previous.revenue != null,
      };
    })
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return {
    ...sourceOf(b),
    currentRevenue: a.revenue,
    previousRevenue: p.revenue,
    change,
    ...split,
    contributions,
    method:
      'Volume uses the prior unit price. Price and mix use current volume and include the rounding residual. New or missing categories contribute their observed side only. This is an arithmetic split, not causal attribution.',
  };
}

export function createRegistry(s: Source, allowed: ReportId[], focus?: Scope): Tool[] {
  if (focus) allow(allowed, focus.report);
  const list: Tool[] = [];
  for (const report of focus ? [focus.report] : allowed) {
    const m = reports[report];
    const filters = focus
      ? {}
      : {
          days: z.union([z.literal(7), z.literal(14), z.literal(28)]).default(s.days.at(-1)!),
          filters: filtersSchema.default({}),
        };
    const scope = (args: Record<string, unknown>): Scope =>
      focus ?? { report, days: args.days as Scope['days'], filters: args.filters as Scope['filters'] };
    const metric = z.enum(m.keys as [MetricId, ...MetricId[]]);
    const add = (
      name: string,
      description: string,
      shape: z.ZodRawShape,
      exec: (b: Board, args: Record<string, unknown>) => unknown,
    ) => {
      const schema = z.strictObject({ ...filters, ...shape });
      list.push({
        name,
        description,
        schema,
        async run(raw) {
          const args = schema.parse(raw);
          const board = await readBoard(s, scope(args));
          return (await exec(board, args)) as Record<string, unknown>;
        },
      });
    };
    const description = m.name + ' — ' + m.description + '. ';
    add(
      'summarize_' + report,
      description + 'Read both periods, row counts, metric definitions and source.',
      {},
      summarize,
    );
    add(
      'rank_' + report,
      description + 'Compare segments. Change ranks by current minus previous in the metric unit.',
      {
        metric,
        by: z.enum(dimensions),
        sort: z.enum(['highest', 'lowest', 'change']).default('highest'),
        limit: z.number().int().min(1).max(50).default(10),
      },
      (b, a) =>
        breakdown(
          b,
          a.metric as MetricId,
          a.by as Dimension,
          a.sort as 'highest' | 'lowest' | 'change',
          a.limit as number,
        ),
    );
    add(
      'trend_' + report,
      description + 'Read aligned daily values for one metric. Missing observations are null.',
      { metric },
      (b, a) => {
        const k = a.metric as MetricId;
        return {
          ...sourceOf(b),
          metric: metricInfo(k),
          days: b.series.map((r) => ({
            date: r.day,
            prior: r.prior,
            current: r.current[k] ?? null,
            previous: r.previous[k] ?? null,
          })),
        };
      },
    );
    if (report === 'business')
      add(
        'explain_growth',
        'Decompose revenue change into volume, price and mix, and rank category contributions.',
        {},
        explainGrowth,
      );
    if (report === 'replenish')
      add(
        'prioritize_locations',
        'Rank locations by listing gaps and peak stockout rate. Review only. Does not place orders.',
        { limit: z.number().int().min(1).max(50).default(10) },
        async (b, a) => ({ ...sourceOf(b), locations: await rankStores(s, b.scope, a.limit as number) }),
      );
  }
  return list;
}
