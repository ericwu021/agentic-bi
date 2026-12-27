import { z } from 'zod';
import { dimensions, reportIds, type Scope } from './catalog';
import { Problem } from './problem';

const label = z.string().trim().min(1).max(72);
export const filtersSchema = z.strictObject({
  region: label.optional(),
  category: label.optional(),
  location: label.optional(),
  product: label.optional(),
  channel: label.optional(),
});
export const scopeSchema = z.strictObject({
  report: z.enum(reportIds),
  days: z.union([z.literal(7), z.literal(14), z.literal(28)]),
  filters: filtersSchema,
});
export function readScope(url: URL): Scope {
  const p = url.searchParams;
  for (const k of p.keys())
    if (p.getAll(k).length > 1 || !['report', 'days', ...dimensions].includes(k))
      throw new Problem(400, 'Unexpected or duplicate filter.');
  const v = scopeSchema.safeParse({
    report: p.get('report'),
    days: Number(p.get('days')),
    filters: Object.fromEntries(dimensions.filter((k) => p.has(k)).map((k) => [k, p.get(k)])),
  });
  if (!v.success) throw new Problem(400, 'Invalid report, time window or filter.');
  return v.data;
}
export function scopeParams(scope: Scope) {
  return new URLSearchParams({
    report: scope.report,
    days: String(scope.days),
    ...scope.filters,
  }).toString();
}
