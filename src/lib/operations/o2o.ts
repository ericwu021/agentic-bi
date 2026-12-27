import type { Supplements } from './adapters';
import { cents, dollars } from '../analysis/money';
import type { Fact } from '../data/sample';
import { shift } from '../catalog';
import { group, only, ratio, total, pct, money } from './common';

export const channels = ['Search', 'Recommendations', 'Campaigns'] as const;
export type Channel = (typeof channels)[number];
export type Ad = {
  channel: Channel;
  name: string;
  spend: number;
  attributed: number;
  popularity: number;
  impressions: number;
  clicks: number;
};
export type MarketDay = {
  day: string;
  brand: string;
  product: string;
  sales: number;
  prior: number | null;
  spend: number;
  ads: Ad[];
};
export type StockSignal = {
  name: string;
  region: string;
  brand: string;
  product: string;
  daily: number;
  units: number;
  cover: number | null;
  stock: number | null;
  problem: 'Stockout' | 'Low inventory' | 'Low penetration' | 'Excess inventory';
  action: string;
  impact: number;
};
export type MarketData = { days: MarketDay[]; stores: StockSignal[]; asOf: string; sample: boolean };
export type Selection = { brand: string; product: string; months: string[] };
export const allProducts: Selection = { brand: '', product: '', months: [] };

const queries: Record<string, string[]> = {
  Daypack: ['lightweight daypack', 'hiking backpack', 'small trail bag'],
  Weekender: ['weekend travel bag', 'carry-on backpack', 'overnight pack'],
  Canopy: ['camp canopy', 'outdoor shade', 'sun shelter'],
  'Trail tarp': ['waterproof tarp', 'camping tarp', 'hiking shelter'],
  Flask: ['insulated flask', 'trail water bottle', 'compact thermos'],
  Lantern: ['camping light', 'rechargeable lantern', 'tent light'],
};
const usd = (cents: number) => Math.round(cents) / 100;
const sumMoney = <T>(list: T[], get: (row: T) => number) => dollars(total(list, (r) => cents(get(r))));
function syntheticAds(item: MarketDay, index: number, t: number): Ad[] {
  const budget = Math.round(100 * item.spend);
  const wave = Math.sin((t + index * 2) / 8);
  const search = Math.floor(budget * (0.55 + wave * 0.08));
  const recommend = Math.floor(budget * (0.26 + Math.cos(t / 13) * 0.04));
  const primary = Math.floor(search * (0.46 + 0.12 * wave)),
    second = Math.floor(search * 0.31);
  const costs = [primary, second, search - primary - second, recommend, budget - search - recommend];
  const names = [
    ...(queries[item.product] ?? ['trail gear', 'camp kit', 'outdoor equipment']),
    item.brand + (index % 2 ? ' · Recent viewers' : ' · New customers'),
    item.brand + (t % 7 < 2 ? ' · Weekend offer' : ' · Member offer'),
  ];
  return names.map((name, j) => {
    const channel: Channel = j < 3 ? 'Search' : j === 3 ? 'Recommendations' : 'Campaigns';
    const impressions =
      j === 4 ? 0 : Math.round(costs[j] * (1.6 + 0.45 * Math.cos(t / 9 + j)) * (0.8 + index * 0.03));
    const clicks = Math.round(impressions * (0.017 + 0.004 * Math.sin(t / 7 + j) + 0.002 * j));
    const popularity =
      j < 3
        ? Math.round(
            (4200 - 1100 * j) *
              (1 + index * 0.09) *
              (1 + 0.002 * t + 0.27 * Math.sin(t / 8 + j * 2 + index) + 0.07 * Math.cos(t * 1.2)),
          )
        : 0;
    const efficiency = [3.2, 1.76, 0.86, 2.69, 5.95][j] + 0.38 * Math.cos(t / 11 + index + j);
    const noSale = j === 2 && (t + index) % 19 === 0;
    return {
      name,
      channel,
      spend: usd(costs[j]),
      attributed: noSale ? 0 : usd(costs[j] * efficiency),
      impressions,
      clicks,
      popularity,
    };
  });
}
export function stockPositions(rows: Fact[], asOf: string, inventory?: Supplements['inventory']) {
  const recent = rows.filter((r) => r.day > shift(asOf, -30));
  const observed = only(recent.map((r) => r.day)).length || 1;
  const all = group(recent, (r) => JSON.stringify([r.location, r.product])).map(([, rs], index) => {
    const r = rs[0],
      online = rs.filter((f) => f.channel === 'Delivery'),
      latest = online.find((f) => f.day === asOf);
    const daily = sumMoney(rs, (v) => v.revenue) / observed,
      delivery = sumMoney(online, (v) => v.revenue) / observed;
    const units = total(online, (v) => v.units) / observed;
    const stock = inventory
      ? (inventory.get(JSON.stringify([r.location, r.product])) ?? null)
      : !latest
        ? null
        : !latest.in_stock
          ? 0
          : Math.round(units * [3, 8, 5, 17, 22, 11, 2, 180, 10, 5, 13, 6][index % 12]);
    const cover = stock == null ? null : ratio(stock, units);
    return {
      name: r.location,
      region: r.region,
      brand: r.category,
      product: r.product,
      daily,
      delivery,
      units,
      cover,
      stock,
      share: ratio(delivery, daily),
    };
  });
  return all;
}
function storeSignals(rows: Fact[], asOf: string, inventory?: Supplements['inventory']): StockSignal[] {
  const all = stockPositions(rows, asOf, inventory);
  const result: StockSignal[] = [];
  for (const [, peers] of group(all, (r) => r.brand)) {
    const order = peers.map((p) => p.daily).sort((a, b) => b - a);
    const benchmark = ratio(
      total(peers, (p) => p.delivery),
      total(peers, (p) => p.daily),
    );
    for (const p of peers) {
      if (p.cover == null || p.stock == null || !p.daily) continue;
      let problem: StockSignal['problem'], action: string, impact: number;
      if (p.stock === 0 && p.delivery > 0) {
        problem = 'Stockout';
        action = 'Restock immediately';
        impact = p.delivery;
      } else if (p.cover < 7) {
        problem = 'Low inventory';
        action = 'Replenish to 14 days';
        impact = p.delivery * (14 - p.cover);
      } else if (
        benchmark != null &&
        p.share != null &&
        p.share < benchmark * 0.5 &&
        p.daily >= order[Math.max(0, Math.ceil(peers.length * 0.3) - 1)]
      ) {
        problem = 'Low penetration';
        action = 'Verify listings before increasing local bids';
        impact = p.daily;
      } else if (p.cover > 120 && p.daily < order[Math.floor(order.length / 2)]) {
        problem = 'Excess inventory';
        action = 'Pause replenishment and check transfers';
        impact = p.delivery * p.cover;
      } else continue;
      result.push({ ...p, problem, action, impact });
    }
  }
  return result.sort(
    (a, b) => Number(b.problem === 'Stockout') - Number(a.problem === 'Stockout') || b.impact - a.impact,
  );
}

/** Extended sample campaign history is generated only for the built-in dataset.
 * Daily spend and sales in the shared observation window reconcile to the Delivery report. */
export function marketData(rows: Fact[], asOf: string, sample: boolean, extra?: Supplements): MarketData {
  const days: MarketDay[] = [];
  const available = rows.filter((r) => r.channel === 'Delivery');
  const start = sample ? asOf.slice(0, 4) + '-01-01' : asOf;
  let i = 0;
  for (const [, products] of group(available, (r) => r.product)) {
    const actual = group(products, (r) => r.day);
    const source = new Map(actual);
    const dates = sample
      ? Array.from({ length: Math.round((Date.parse(asOf) - Date.parse(start)) / 86400000) + 1 }, (_, n) =>
          shift(start, n),
        )
      : only([...source.keys()]);
    const avgDaily = sumMoney(products, (r) => r.revenue) / actual.length;
    dates.forEach((day, t) => {
      const rs = source.get(day);
      const variation = 1 + 0.24 * Math.sin((t + i) / 6) + 0.13 * Math.cos(t * 0.86) + 0.002 * (t - 119);
      const sales = rs ? sumMoney(rs, (x) => x.revenue) : usd(avgDaily * variation * 100);
      const spend = rs
        ? sumMoney(rs, (x) => x.spend ?? 0)
        : usd(sales * (0.09 + 0.025 * Math.cos((t + i) / 9) + 0.004 * i) * 100);
      const prior = sample ? usd((sales / (1.14 + 0.19 * Math.sin(t / 19 + i))) * 100) : null;
      const item: MarketDay = {
        day,
        brand: products[0].category,
        product: products[0].product,
        sales,
        spend,
        prior,
        ads: [],
      };
      if (sample) item.ads = syntheticAds(item, i, t);
      else item.ads = extra?.campaigns?.get(JSON.stringify([day, item.product])) ?? [];
      days.push(item);
    });
    i++;
  }
  return {
    asOf,
    days,
    stores: sample || extra?.inventory ? storeSignals(rows, asOf, extra?.inventory) : [],
    sample,
  };
}
export function selectMarket(data: MarketData, f: Selection) {
  return data.days.filter(
    (r) =>
      (!f.brand || f.brand === r.brand) &&
      (!f.product || r.product === f.product) &&
      (!f.months.length || f.months.includes(r.day.slice(0, 7))),
  );
}
export function adStats(ads: Ad[]) {
  const spend = sumMoney(ads, (r) => r.spend),
    attributed = sumMoney(ads, (r) => r.attributed),
    impressions = total(ads, (r) => r.impressions),
    clicks = total(ads, (r) => r.clicks);
  return {
    spend,
    attributed,
    impressions,
    clicks,
    popularity: total(ads, (r) => r.popularity),
    ctr: ratio(clicks, impressions),
    cpc: ratio(spend, clicks),
    cpm: ratio(1000 * spend, impressions),
    roi: ratio(attributed, spend),
    costRatio: ratio(spend, attributed),
  };
}
export function describeCostRatioRow(rows: MarketDay[]) {
  const sales = sumMoney(rows, (r) => r.sales),
    prior = rows.length && rows.every((r) => r.prior != null) ? sumMoney(rows, (r) => r.prior!) : null;
  const adRows = rows.flatMap((r) => r.ads);
  const parts = channels.map((channel) => {
    const a = adStats(adRows.filter((r) => r.channel === channel));
    return {
      channel,
      ...a,
      channelRatio: ratio(a.spend, sales),
      attributedShare: ratio(a.attributed, sales),
    };
  });
  const investment = sumMoney(rows, (r) => r.spend);
  return {
    sales,
    prior,
    yoy: prior ? ratio(sales - prior, prior) : null,
    investment,
    costRatio: ratio(investment, sales),
    parts,
  };
}
export type KeywordPoint = {
  date: string;
  popularity: number;
  spend: number;
  costRatio: number | null;
  attributed: number;
};
export function keywordSeries(
  rows: MarketDay[],
  channel: Channel = 'Search',
  daily = only(rows.map((r) => r.day.slice(0, 7))).length === 1,
) {
  const records = rows.flatMap((r) =>
    r.ads
      .filter((a) => a.channel === channel)
      .map((a) => ({ ...a, day: r.day, product: r.product, brand: r.brand })),
  );
  return group(records, (r) => JSON.stringify([r.brand, r.name])).map(([, bucket]) => {
    const name = bucket[0].name;
    const points: KeywordPoint[] = group(bucket, (x) => (daily ? x.day : x.day.slice(0, 7)))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, items]) => {
        const { popularity, spend, costRatio, attributed } = adStats(items);
        // No spend or no attributed sale is an undefined efficiency observation.
        return { date, popularity, spend, costRatio: spend > 0 ? costRatio : null, attributed };
      });
    return {
      name,
      product: only(bucket.map((x) => x.product)).join(', '),
      brand: bucket[0].brand,
      ...adStats(bucket),
      points,
    };
  });
}
export type Keyword = ReturnType<typeof keywordSeries>[number];
export function actionReview(rows: MarketDay[]) {
  const a = describeCostRatioRow(rows);
  const terms = keywordSeries(rows)
    .filter((k) => k.roi != null)
    .sort((a, b) => b.roi! - a.roi!);
  const best = terms[0],
    weak = terms.at(-1);
  const highest = a.parts.filter((p) => p.spend).sort((x, y) => y.spend - x.spend)[0];
  return [
    {
      title: 'Budget diagnosis',
      body: `Investment of ${money(a.investment)} on ${money(a.sales)} in sales gives a ${pct(a.costRatio)} blended cost ratio. ${highest ? highest.channel + ' contributes ' + pct(highest.channelRatio) + ' of sales.' : ''}`,
    },
    ...(best && weak
      ? [
          {
            title: 'Protect efficient demand',
            body: `“${best.name}” returned ${best.roi!.toFixed(2)}× on ${money(best.spend)}. Confirm that ${best.product} is available at the stores before expanding the bid.`,
          },
          {
            title: 'Test a smaller bid',
            body: `“${weak.name}” cost ${money(weak.spend)} for ${money(weak.attributed)} attributed sales. Test a 10% bid reduction for seven days. Compare sales and cost with the prior week before renewing.`,
          },
        ]
      : []),
    {
      title: 'Measurement',
      body: 'Compare the same products and time window. A change in attributed sales alone does not establish incremental demand.',
    },
  ];
}
