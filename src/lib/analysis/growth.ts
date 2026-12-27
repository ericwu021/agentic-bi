import { cents, dollars, volumeCents } from './money';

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
  const volume = volumeCents(q1 - q0, salesPrevious, q0);
  const volumeContribution = dollars(volume);
  // The residual assigns rounding to price and mix so the bridge reconciles in cents.
  const priceContribution = dollars(cents(salesCurrent) - cents(salesPrevious) - volume);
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
