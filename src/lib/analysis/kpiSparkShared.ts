/** Align by date and preserve absent observations as nulls. Recorded zeroes remain visible. */
export interface KpiSpark {
  points: Array<{ x: string; y: number }>;

  xKind: 'day' | 'month';
  hint: string;

  partialMonth?: number | null;

  end?: string | null;

  prevPoints?: Array<{ x: string; y: number }>;
}

export function dailyPoints(
  byDay: Map<string, number>,
  end: string | undefined,
): Array<{ x: string; y: number }> {
  const out: Array<{ x: string; y: number }> = [];
  byDay.forEach((y, x) => {
    if (!Number.isFinite(y) || (end && x > end)) return;
    out.push({ x, y });
  });
  return out.sort((a, b) => a.x.localeCompare(b.x));
}
export interface TrendCompareDatum {
  x: string;

  cur: number | null;

  pending?: number;
  prev: number | null;
}

export function compareSeries(spark: KpiSpark): TrendCompareDatum[] {
  const byX = new Map<string, TrendCompareDatum>();
  const pendingX =
    spark.xKind === 'month' && spark.partialMonth != null ? String(spark.partialMonth) : null;
  for (const p of spark.points) {
    byX.set(
      p.x,
      p.x === pendingX ? { x: p.x, cur: null, pending: p.y, prev: null } : { x: p.x, cur: p.y, prev: null },
    );
  }
  for (const p of spark.prevPoints ?? []) {
    const row = byX.get(p.x) ?? { x: p.x, cur: null, prev: null };
    row.prev = p.y;
    byX.set(p.x, row);
  }
  const rows = Array.from(byX.values());
  return spark.xKind === 'month'
    ? rows.sort((a, b) => Number(a.x) - Number(b.x))
    : rows.sort((a, b) => a.x.localeCompare(b.x));
}
