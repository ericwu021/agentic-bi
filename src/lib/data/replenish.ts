import type { Source } from './source';
import type { Scope } from '../catalog';
import { validateScope } from './board';
import { Problem } from '../problem';

export interface StoreGap {
  location: string;
  region: string;
  missingProducts: number;
  listed: boolean;
  worstStockoutRate: number;
  unavailable: number;
}
/** Rank observed gaps using an explicit, replaceable heuristic. It never places orders. */
export function scoreStore(s: StoreGap) {
  const gapWeight = s.missingProducts * 12;
  const coldBoost = s.listed ? 0 : 35;
  const stockWeight = s.worstStockoutRate * 90;
  const parts: string[] = [];
  if (!s.listed) parts.push('no active listings');
  if (s.missingProducts) parts.push(`${s.missingProducts} products without listings`);
  if (s.worstStockoutRate > 0) parts.push(`${(s.worstStockoutRate * 100).toFixed(1)}% peak stockout rate`);
  return {
    ...s,
    score: Math.round((gapWeight + coldBoost + stockWeight) * 100) / 100,
    reason: parts.join(', ') || 'No gaps observed',
  };
}
export async function rankStores(s: Source, input: Scope, maxResults = 10) {
  const scope = validateScope(s, input);
  if (scope.report !== 'replenish') throw new Problem(403, 'Replenishment access required.');
  return (await s.gaps(scope))
    .map(scoreStore)
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.location.localeCompare(b.location, 'en'))
    .slice(0, Math.min(50, Math.max(1, maxResults)));
}
