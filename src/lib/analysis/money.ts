import { Problem } from '../problem';

export const isMoney = (name: string) => name === 'revenue' || name === 'spend' || name === 'market';

// Input amounts have already been validated as USD with at most two decimal places.
export const cents = (amount: number) => Math.round(amount * 100);

export function dollars(value: number) {
  if (!Number.isSafeInteger(value) || cents(value / 100) !== value) {
    throw new Problem(422, 'This amount exceeds the supported cent precision. Narrow the selection.');
  }
  return value / 100;
}

export function difference(current: number, previous: number) {
  return dollars(cents(current) - cents(previous));
}

/** Round a quantity times a unit price once. Half cents round away from zero. */
export function volumeCents(delta: number, previousRevenue: number, previousUnits: number) {
  if (previousUnits <= 0) throw new Problem(422, 'Volume requires prior unit sales.');
  const numerator = BigInt(Math.abs(delta)) * BigInt(cents(previousRevenue));
  const units = BigInt(previousUnits);
  const rounded = (numerator + units / 2n) / units;
  return Number(delta < 0 ? -rounded : rounded);
}
