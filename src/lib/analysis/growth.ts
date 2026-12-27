/** Split the change into volume at the previous price and price/mix at current volume. */
export function decomposeSalesDeltaByQuantity(
  salesCurrent: number,
  salesPrevious: number,
  quantityCurrent: number,
  quantityPrevious: number,
): {
  volumeContribution: number;
  priceContribution: number;
  aspCurrent: number | null;
  aspPrevious: number | null;
  aspChangePct: number | null;
} {
  const q0 = quantityPrevious;
  const q1 = quantityCurrent;
  const p0 = q0 > 0 ? salesPrevious / q0 : 0;
  const p1 = q1 > 0 ? salesCurrent / q1 : 0;
  const volumeContribution = (q1 - q0) * p0;
  const priceContribution = q1 * (p1 - p0);
  const aspCurrent = q1 > 0 ? salesCurrent / q1 : null;
  const aspPrevious = q0 > 0 ? salesPrevious / q0 : null;
  const aspChangePct =
    aspPrevious != null && aspPrevious > 0 && aspCurrent != null
      ? ((aspCurrent - aspPrevious) / aspPrevious) * 100
      : null;
  return { volumeContribution, priceContribution, aspCurrent, aspPrevious, aspChangePct };
}

export function quantile(values: number[], q: number): number | null {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const pos = (v.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return v[lo] + (v[hi] - v[lo]) * (pos - lo);
}
