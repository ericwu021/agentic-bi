import { dimensions, shift, type Scope } from '../catalog';
import type { DataInfo } from './load';
import type { Fact } from './sample';
import type { StoreGap } from './replenish';
import { cents, isMoney } from '../analysis/money';
import { fromCentSums, measures, type Source, type SnapshotRow } from './source';

/** A small-data adapter used by the browser demo and parity tests. No network or filesystem access. */
export function memorySource(info: DataInfo, rows: Fact[]): Source {
  function matches(row: Fact, scope: Scope) {
    return dimensions.every((d) => scope.filters[d] == null || row[d] === scope.filters[d]);
  }
  return {
    ...info,
    async select(scope, window) {
      const fields = measures(scope.report);
      const sums = new Map<string, SnapshotRow>();
      const groups = [
        [],
        ['day'],
        ['region'],
        ['region', 'location'],
        ['category'],
        ['category', 'product'],
        ['channel'],
      ] as const;
      for (const row of rows) {
        if (row.day < window.previousFrom || row.day > window.to || !matches(row, scope)) continue;
        const period = row.day >= window.from ? 'current' : 'previous';
        for (const group of groups) {
          const key = period + '|' + group.join('.') + '|' + group.map((d) => row[d]).join('\u0000');
          let sum = sums.get(key);
          if (!sum) {
            sum = { period, n: 0 };
            for (const d of group) sum[d] = row[d];
            for (const f of fields) sum[f] = 0;
            sums.set(key, sum);
          }
          sum.n = Number(sum.n) + 1;
          for (const f of fields) {
            const value = Number(row[f]);
            sum[f] = Number(sum[f]) + (isMoney(f) ? cents(value) : value);
          }
        }
      }
      return fromCentSums(Array.from(sums.values()), fields);
    },
    async gaps(scope) {
      const from = shift(info.asOf, 1 - scope.days);
      const items = new Map<string, { location: string; region: string; listed: number; lost: number }>();
      for (const row of rows) {
        if (row.day < from || !matches(row, scope)) continue;
        const key = row.location + '\u0000' + row.product;
        const item = items.get(key) ?? { location: row.location, region: row.region, listed: 0, lost: 0 };
        item.listed += row.listed ?? 0;
        item.lost += (row.listed ?? 0) - (row.in_stock ?? 0);
        items.set(key, item);
      }
      const stores = new Map<string, StoreGap>();
      for (const { location, region, listed, lost } of items.values()) {
        const store = stores.get(location) ?? {
          location,
          region,
          missingProducts: 0,
          listed: false,
          unavailable: 0,
          worstStockoutRate: 0,
        };
        if (!listed) store.missingProducts++;
        else store.listed = true;
        store.worstStockoutRate = Math.max(store.worstStockoutRate, listed ? lost / listed : 0);
        store.unavailable += lost;
        stores.set(location, store);
      }
      return Array.from(stores.values());
    },
  };
}
