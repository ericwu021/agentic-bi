import { shift } from '../catalog';

/** One observation per day, channel, location and product. All names and events are synthetic. */
export const required = [
  'day',
  'region',
  'location',
  'category',
  'product',
  'channel',
  'revenue',
  'orders',
  'units',
] as const;
export const extras = [
  'visits',
  'spend',
  'capacity',
  'shipped',
  'received',
  'traced',
  'market',
  'listed',
  'in_stock',
  'positive',
  'neutral',
  'negative',
] as const;
export type Field = (typeof required)[number] | (typeof extras)[number];
export type Fact = Record<'day' | 'region' | 'location' | 'category' | 'product' | 'channel', string> &
  Record<'revenue' | 'orders' | 'units', number> &
  Partial<Record<(typeof extras)[number], number>>;
const items = [
  ['Packs', 'Daypack', 72],
  ['Packs', 'Weekender', 98],
  ['Shelter', 'Canopy', 145],
  ['Shelter', 'Trail tarp', 64],
  ['Accessories', 'Flask', 32],
  ['Accessories', 'Lantern', 45],
] as const;
const regions = ['North', 'East', 'South', 'West'];
export function sample(): Fact[] {
  let seed = 117;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const rows: Fact[] = [];
  for (let d = 0; d < 56; d++) {
    const day = shift('2026-06-30', d - 55);
    const pulse =
      1 +
      0.11 * Math.sin(((d - 2) * Math.PI * 2) / 7) +
      0.065 * Math.sin(d * 0.63) +
      0.055 * Math.sin(d * 1.72);
    const season = (1 + 0.003 * d) * (1 + 0.21 * Math.exp(-Math.pow((d - 46) / 2.7, 2)));
    for (let r = 0; r < regions.length; r++)
      for (let j = 1; j <= 2; j++) {
        const region = regions[r],
          location = region + ' ' + (j === 1 ? 'Point' : 'Park');
        for (const [i, [category, product, price]] of items.entries())
          for (const channel of ['Direct', 'Delivery']) {
            const delivery = channel === 'Delivery';
            const trend =
              d < 28
                ? 1
                : category === 'Packs'
                  ? 1 + (0.34 * (d - 27)) / 28
                  : category === 'Shelter'
                    ? 0.92
                    : 1.03;
            const listed = Number(!(j === 2 && r === 2 && i === 5 && delivery) && rand() > 0.015);
            const in_stock = Number(listed && rand() > (r === 1 && j === 1 && i < 2 ? 0.29 : 0.035));
            const potential =
              (5.2 - i * 0.42) * (1 + r * 0.09) * (delivery ? 0.62 : 1) * (j === 1 ? 1 : 0.84);
            const orders = in_stock
              ? Math.round(potential * pulse * trend * season * (0.52 + 0.97 * rand()))
              : 0;
            const units = orders + Math.floor(rand() * orders * 0.52);
            const revenue =
              Math.round(units * price * (1 - 0.08 * rand()) * (d >= 28 && i < 2 ? 1.04 : 1) * 100) / 100;
            const visits = Math.round(potential * (7 + rand() * 9)) + orders;
            const spend =
              Math.round((orders + rand()) * price * (delivery ? 0.105 : 0.05) * (1 + i * 0.09) * 100) /
              100;
            const shipped = units + Math.floor(rand() * 5);
            const received = Math.max(0, shipped - (rand() < 0.14 ? 1 : 0));
            const traced = Math.max(0, received - (rand() < (r === 2 ? 0.5 : 0.23) ? 1 : 0));
            const capacity = Math.max(
              orders,
              Math.ceil(potential * (1.5 + 0.8 * rand() + (r === 3 ? 0.5 : 0))),
            );
            const market =
              Math.round((revenue + 45) * (delivery ? 4.4 : 3.3) * (1 + rand() * 0.35) * 100) / 100;
            const positive = Math.floor(rand() * (orders + 1) * 0.7),
              negative = Number(rand() < (i === 4 ? 0.43 : 0.18)),
              neutral = Number(rand() < 0.37);
            rows.push({
              day,
              region,
              location,
              category,
              product,
              channel,
              revenue,
              orders,
              units,
              visits,
              spend,
              capacity,
              shipped,
              received,
              traced,
              market,
              listed,
              in_stock,
              positive,
              negative,
              neutral,
            });
          }
      }
  }
  return rows;
}
