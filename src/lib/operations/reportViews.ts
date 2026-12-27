import { shift } from '../catalog';
import { cents, dollars, difference } from '../analysis/money';
import { decomposeSalesDeltaByQuantity } from '../analysis/growth';
import type { Fact } from '../data/sample';
import { allow } from '../access';
import type { Inputs } from './engine';
import { fieldData, type Store } from './field';
import { group, isoMonth, only, ratio, requireThat, total } from './common';
import { stockPositions } from './o2o';
export const detailIds = ['stores', 'trace', 'omni', 'social'] as const;
export type DetailId = (typeof detailIds)[number];
export const isDetail = (id: string): id is DetailId => (detailIds as readonly string[]).includes(id);
export function detailReport(url: URL) {
  const id = url.searchParams.get('report') ?? '';
  requireThat(isDetail(id) && url.searchParams.size === 1, 'Unknown report view.', 400);
  return id;
}
const sales = <T>(rs: T[], get: (v: T) => number) => dollars(total(rs, (v) => cents(get(v))));
const distinct = <T>(rs: T[], get: (v: T) => string) => new Set(rs.map(get)).size;
export const productMatch = (
  r: { brand: string; product: string },
  s: { brand: string; product: string },
) => (!s.brand || s.brand === r.brand) && (!s.product || s.product === r.product);
export type ProductFilter = { brand: string; product: string };
export const allItems: ProductFilter = { brand: '', product: '' };
export type Territory = Pick<Store, 'region' | 'tag' | 'account'>;
export const allTerritories: Territory = { region: '', tag: '', account: '' };
export function territoryMatch(r: Territory, s: Territory, except?: keyof Territory) {
  return (Object.keys(allTerritories) as (keyof Territory)[]).every(
    (k) => k === except || !s[k] || r[k] === s[k],
  );
}
function storeView(d: Inputs) {
  const data = fieldData(d.rows, d.asOf, d.sample, d.extra);
  const rates = d.reports.includes('replenish');
  const stores = data.stores.map(({ region, name, account, tag, lines }) => ({
    region,
    name,
    account,
    tag,
    lines: lines.map(({ brand, product, sales, listedDays, outDays }) => ({
      brand,
      product,
      sales,
      listed: rates ? listedDays > 0 : null,
      out: rates ? outDays : null,
    })),
  }));
  return {
    id: 'stores',
    asOf: data.asOf,
    from: data.from,
    stores,
    rates,
    days: data.stores[0]?.lines[0].quarterDays ?? 0,
    sample: d.sample,
  } as const;
}
export type StoreView = ReturnType<typeof storeView>;
/** The location denominator follows the territory. Product filters affect the numerator only. */
export function productivity(
  stores: StoreView['stores'],
  s: ProductFilter,
  data: Pick<StoreView, 'days' | 'rates'>,
) {
  const rows = stores.map((r) => r.lines.filter((l) => productMatch(l, s)));
  const selected = rows.flat();
  const n = stores.length;
  const listed = rows.filter((r) => r.some((l) => l.listed)).length;
  const revenue = sales(selected, (r) => r.sales);
  const daily = ratio(revenue, data.days);
  return {
    stores: n,
    daily,
    perStore: ratio(revenue, n * data.days),
    listed: data.rates ? listed : null,
    listing: data.rates ? ratio(listed, n) : null,
    stockout:
      s.product && data.rates
        ? ratio(
            total(selected, (r) => r.out ?? 0),
            n * data.days,
          )
        : null,
  };
}
function traceView(d: Inputs) {
  const storeIndex = new Map(fieldData(d.rows, d.asOf, d.sample, d.extra).stores.map((s) => [s.name, s]));
  const canUseInventory = d.reports.includes('delivery') && (d.sample || !!d.extra?.inventory);
  const stock = canUseInventory
    ? stockPositions(d.rows, d.asOf, d.extra?.inventory).map(
        ({ name, region, brand, product, units, stock, cover, daily, delivery }) => ({
          name,
          region,
          brand,
          product,
          units,
          stock,
          cover,
          daily,
          delivery,
        }),
      )
    : [];
  const rows = group(d.rows, (r) =>
    JSON.stringify([isoMonth(r.day), r.location, r.product, r.channel]),
  ).map(([, bucket]) => {
    const r = bucket[0],
      store = storeIndex.get(r.location);
    return {
      month: isoMonth(r.day),
      brand: r.category,
      product: r.product,
      region: r.region,
      name: r.location,
      channel: r.channel,
      account: store?.account ?? 'Independent',
      tag: store?.tag ?? 'Store',
      shipped: total(bucket, (x) => x.shipped!),
      received: total(bucket, (x) => x.received!),
      scanned: total(bucket, (x) => x.traced!),
      units: total(bucket, (x) => x.units),
      revenue: sales(bucket, (x) => x.revenue),
    };
  });
  return { id: 'trace', asOf: d.asOf, rows, stock, sample: d.sample } as const;
}
export type TraceView = ReturnType<typeof traceView>;
export function traceTotals(rows: TraceView['rows']) {
  const shipped = total(rows, (r) => r.shipped),
    received = total(rows, (r) => r.received),
    scanned = total(rows, (r) => r.scanned);
  return {
    shipped,
    received,
    scanned,
    unreceived: shipped - received,
    unscanned: received - scanned,
    traceRate: ratio(scanned, shipped),
    units: total(rows, (r) => r.units),
    revenue: sales(rows, (r) => r.revenue),
    receivers: distinct(
      rows.filter((r) => r.received),
      (r) => r.name,
    ),
    sellers: distinct(
      rows.filter((r) => r.units),
      (r) => r.name,
    ),
  };
}
function marketView(d: Inputs) {
  const days = only(d.rows.map((r) => r.day)).length;
  const period = days >= 56 ? 28 : days >= 28 ? 14 : 7;
  const from = shift(d.asOf, 1 - period),
    before = shift(from, -period);
  const summarize = (items: Fact[]) => ({
    revenue: sales(items, (x) => x.revenue),
    market: sales(items, (x) => x.market!),
    units: total(items, (x) => x.units),
  });
  const rows = group(
    d.rows.filter((r) => r.day >= before),
    (r) => JSON.stringify([r.channel, r.product]),
  ).map(([, rs]) => {
    const r = rs[0];
    const now = summarize(rs.filter((x) => x.day >= from)),
      then = summarize(rs.filter((x) => x.day < from));
    const change = difference(now.revenue, then.revenue);
    const split = then.units
      ? decomposeSalesDeltaByQuantity(now.revenue, then.revenue, now.units, then.units)
      : null;
    return {
      brand: r.category,
      product: r.product,
      channel: r.channel,
      now,
      then,
      volume: split?.volumeContribution ?? 0,
      price: split?.priceContribution ?? 0,
      entry: split ? 0 : change,
    };
  });
  return { id: 'omni', rows, asOf: d.asOf, from, before, period } as const;
}
export type ChannelView = ReturnType<typeof marketView>;
export function channelTotals(rows: ChannelView['rows']) {
  const revenue = sales(rows, (r) => r.now.revenue),
    prior = sales(rows, (r) => r.then.revenue);
  const market = sales(rows, (r) => r.now.market),
    previousMarket = sales(rows, (r) => r.then.market);
  const change = difference(revenue, prior),
    units = total(rows, (r) => r.now.units);
  const share = ratio(revenue, market),
    prevShare = ratio(prior, previousMarket);
  return {
    revenue,
    prior,
    change,
    market,
    growth: ratio(change, prior),
    share,
    shift: share != null && prevShare != null ? (share - prevShare) * 100 : null,
    units,
    average: ratio(revenue, units),
    volume: sales(rows, (r) => r.volume),
    price: sales(rows, (r) => r.price),
    entry: sales(rows, (r) => r.entry),
    products: distinct(rows, (r) => r.product),
  };
}
const themes = {
  Availability: ['Found it at both stores.', 'It was unavailable when I tried to order.'],
  Value: ['The price felt fair for the quality.', 'The price went up before checkout.'],
  Quality: ['It held up well on the trail.', 'The finish was uneven along the edge.'],
  Service: ['The team answered my question right away.', 'My delivery arrived a day late.'],
};
const subjects = Object.keys(themes) as (keyof typeof themes)[];
export const smallMonth = 100;
function voiceView(d: Inputs) {
  const rows = group(d.rows, (r) => JSON.stringify([isoMonth(r.day), r.product, r.channel])).flatMap(
    ([, rs], index) => {
      const r = rs[0];
      const pos = total(rs, (x) => x.positive!),
        neg = total(rs, (x) => x.negative!),
        neutral = total(rs, (x) => x.neutral!);
      const count = pos + neg + neutral;
      const topics = d.sample
        ? subjects.map((name, i) => {
            const allocate = (n: number, offset: number) => {
              const weights = [15, 42, 9, 34].map((_, k) => [15, 42, 9, 34][(k + index + offset) % 4]);
              const prior = weights.slice(0, i).reduce((sum, w) => sum + w, 0);
              return Math.round((n * (prior + weights[i])) / 100) - Math.round((n * prior) / 100);
            };
            const p = allocate(pos, 0);
            const n = allocate(neg, 1);
            return { name, pos: p, neg: n };
          })
        : [];
      return {
        month: isoMonth(r.day),
        channel: r.channel,
        brand: r.category,
        product: r.product,
        pos,
        neg,
        neutral,
        count,
        topics,
      };
    },
  );
  return { id: 'social', rows, sample: d.sample, asOf: d.asOf } as const;
}
export type VoiceView = ReturnType<typeof voiceView>;
export function voiceScore(rows: VoiceView['rows'], subject = '') {
  const n = total(rows, (r) => r.count);
  const positives = total(rows, (r) =>
    subject ? (r.topics.find((t) => t.name === subject)?.pos ?? 0) : r.pos,
  );
  const negatives = total(rows, (r) =>
    subject ? (r.topics.find((t) => t.name === subject)?.neg ?? 0) : r.neg,
  );
  return { n, positive: ratio(positives, n), negative: ratio(negatives, n), positives, negatives };
}
export function excerpts(rows: VoiceView['rows'], subject: string, side: 'pos' | 'neg') {
  return rows.flatMap((r) =>
    r.topics
      .filter((t) => (!subject || t.name === subject) && t[side] > 0)
      .map((t) => ({
        topic: t.name,
        product: r.product,
        month: r.month,
        channel: r.channel,
        count: t[side],
        text: themes[t.name][side === 'pos' ? 0 : 1],
      })),
  );
}
export function reportView(id: DetailId, d: Inputs) {
  allow(d.reports, id);
  switch (id) {
    case 'stores':
      return storeView(d);
    case 'trace':
      return traceView(d);
    case 'omni':
      return marketView(d);
    case 'social':
      return voiceView(d);
  }
}
export type Detail = ReturnType<typeof reportView>;
