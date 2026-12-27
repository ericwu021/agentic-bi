import { dollars, isMoney } from '../analysis/money';
import { reports, type MetricId, type ReportId, type Scope, type WindowInfo } from '../catalog';
import type { DataInfo } from './load';
import type { StoreGap } from './replenish';
import type { extras } from './sample';

export type Measure = 'orders' | 'revenue' | 'units' | (typeof extras)[number];
export type SnapshotRow = Record<string, number | string | boolean | null>;
/** Both built-in adapters sum integer cents, then return dollar values to metric consumers. */
export function fromCentSums(rows: SnapshotRow[], fields: Measure[]) {
  const amounts = fields.filter(isMoney);
  for (const row of rows) for (const key of amounts) row[key] = dollars(Number(row[key]));
  return rows;
}
export interface Source extends DataInfo {
  select: (scope: Scope, window: WindowInfo) => Promise<SnapshotRow[]>;
  gaps: (scope: Scope) => Promise<StoreGap[]>;
}
/** Aggregate at the requested grain first. Only then compute rates, averages and shares. */
export function measures(report: ReportId): Measure[] {
  return ['orders', 'units', 'revenue', ...reports[report].fields] as Measure[];
}
export function evaluate(keys: readonly MetricId[], row: SnapshotRow) {
  const v = (name: Measure | 'n') => Number(row[name]);
  const money = (k: 'revenue' | 'market' | 'spend') => Math.round(v(k) * 100) / 100;
  const ratio = (n: number, d: number) => (d === 0 ? null : n / d);
  const mentions = () => v('positive') + v('negative') + v('neutral');
  const value: Record<MetricId, () => number | null> = {
    revenue: () => money('revenue'),
    units: () => v('units'),
    orders: () => v('orders'),
    ticket: () => ratio(money('revenue'), v('orders')),
    price: () => ratio(money('revenue'), v('units')),
    spend: () => money('spend'),
    costRatio: () => ratio(money('spend'), money('revenue')),
    conversion: () => ratio(v('orders'), v('visits')),
    visits: () => v('visits'),
    headroom: () => v('capacity') - v('orders'),
    utilization: () => ratio(v('orders'), v('capacity')),
    shipped: () => v('shipped'),
    received: () => v('received'),
    traced: () => v('traced'),
    traceRate: () => ratio(v('traced'), v('shipped')),
    market: () => money('market'),
    share: () => ratio(money('revenue'), money('market')),
    availability: () => ratio(v('in_stock'), v('listed')),
    gaps: () => v('listed') - v('in_stock'),
    coverage: () => ratio(v('listed'), v('n')),
    unlisted: () => v('n') - v('listed'),
    sentiment: () => ratio(v('positive'), mentions()),
    mentions,
    positive: () => v('positive'),
    negative: () => v('negative'),
  };
  return Object.fromEntries(keys.map((k) => [k, value[k]()]));
}
