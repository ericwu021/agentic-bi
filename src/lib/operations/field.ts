import type { Supplements } from './adapters';
import { cents, dollars } from '../analysis/money';
import { z } from 'zod';
import type { Fact } from '../data/sample';
import { shift } from '../catalog';
import {
  type Clock,
  group,
  only,
  ratio,
  pct,
  reference,
  paragraph,
  shortText,
  requireThat,
  lookup,
  reps,
  stamped,
} from './common';

export type StoreLine = {
  product: string;
  brand: string;
  listed: boolean;
  inStock: boolean;
  listedDays: number;
  quarterDays: number;
  outDays: number;
  units: number;
  sales: number;
};
export type Store = {
  id: string;
  region: string;
  account: string;
  rep: string;
  name: string;
  tag: string;
  lines: StoreLine[];
};
export type FieldData = { asOf: string; from: string; stores: Store[]; sample: boolean };
export function fieldData(rows: Fact[], asOf: string, sample: boolean, extra?: Supplements): FieldData {
  const quarterStart =
    asOf.slice(0, 5) +
    String(1 + 3 * Math.floor((Number(asOf.slice(5, 7)) - 1) / 3)).padStart(2, '0') +
    '-01';
  const selected = rows.filter((r) => r.day >= quarterStart && (!sample || r.channel === 'Delivery'));
  const regions = only(selected.map((r) => r.region));
  const quarterDays = only(selected.map((r) => r.day)).length;
  const stores = group(selected, (r) => r.location).map(([name, groupRows], i) => {
    const entry = extra?.stores?.get(name);
    const region = groupRows[0].region,
      n = regions.indexOf(region);
    const lines = group(groupRows, (r) => r.product).map(([product, items]) => {
      const latest = items.filter((r) => r.day === asOf);
      const listedDays = only(items.filter((r) => r.listed).map((r) => r.day)).length;
      const outDays = group(items, (r) => r.day).filter(
        ([, d]) => d.some((r) => r.listed) && !d.some((r) => r.in_stock),
      ).length;
      return {
        product,
        brand: items[0].category,
        listed: latest.some((r) => r.listed),
        inStock: latest.some((r) => r.in_stock),
        listedDays,
        quarterDays,
        outDays,
        units: items.reduce((s, r) => s + r.units, 0),
        sales: dollars(items.reduce((s, r) => s + cents(r.revenue), 0)),
      };
    });
    return {
      name,
      region,
      id: name,
      rep: sample ? reps[n % reps.length] : (entry?.rep ?? 'Unassigned'),
      account: sample ? ['Ridgeline', 'Basecamp'][i % 2] : (entry?.account ?? 'Independent'),
      tag: sample
        ? ['Flagship', 'Neighborhood', 'Transit', 'Neighborhood'][i % 4]
        : (entry?.tag ?? 'Store'),
      lines,
    };
  });
  return { stores, asOf, from: selected.reduce((d, r) => (r.day < d ? r.day : d), asOf), sample };
}
export const fieldFilter = z.strictObject({
  rep: z.string().max(100),
  region: z.string().max(160),
  brand: z.string().max(160),
  account: z.string().max(160),
  tag: z.string().max(160),
  listing: z.enum(['all', 'cold', 'partial', 'complete']),
  todayOut: z.boolean(),
});
export type FieldFilter = z.infer<typeof fieldFilter>;
export const allStores: FieldFilter = {
  rep: '',
  region: '',
  brand: '',
  account: '',
  tag: '',
  listing: 'all',
  todayOut: false,
};
export function kpis(stores: Store[]) {
  const lines = stores.flatMap((r) => r.lines),
    listed = lines.filter((l) => l.listed).length;
  const denominator = lines.reduce((s, r) => s + r.quarterDays, 0),
    out = lines.reduce((s, r) => s + r.outDays, 0);
  return {
    stores: stores.length,
    eligible: lines.length,
    listed,
    listing: ratio(listed, lines.length),
    stockout: ratio(out, denominator),
    out,
    denominator,
    todayOut: lines.filter((l) => l.listed && !l.inStock).length,
    missed: lines.filter((l) => !l.listed).length,
    storesListed: stores.filter((s) => s.lines.some((l) => l.listed)).length,
  };
}
export function buildBrandBoardMetricsFromFilteredRows(stores: Store[]) {
  const lines = stores.flatMap((s) => s.lines);
  return group(lines, (r) => r.product).map(([product, items]) => {
    const listed = items.filter((r) => r.listedDays > 0).length;
    const denominator = stores.length * items[0].quarterDays;
    return {
      product,
      brand: items[0].brand,
      listed,
      total: stores.length,
      listingRate: ratio(listed, stores.length),
      stockoutRate: ratio(
        items.reduce((s, r) => s + r.outDays, 0),
        denominator,
      ),
    };
  });
}
export function scopedStores(data: FieldData, f: FieldFilter): Store[] {
  const selected: Store[] = [];
  for (const store of data.stores) {
    if (
      (f.rep && f.rep !== store.rep) ||
      (f.region && f.region !== store.region) ||
      (f.account && f.account !== store.account) ||
      (f.tag && f.tag !== store.tag)
    )
      continue;
    const lines = store.lines.filter((l) => !f.brand || l.brand === f.brand);
    if (!lines.length) continue;
    const listed = lines.filter((l) => l.listed).length;
    const status = !listed ? 'cold' : listed === lines.length ? 'complete' : 'partial';
    if (f.listing !== 'all' && f.listing !== status) continue;
    if (f.todayOut && !lines.some((l) => l.listed && !l.inStock)) continue;
    selected.push({ ...store, lines });
  }
  return selected;
}
export function priorities(stores: Store[]) {
  return stores
    .map((store) => {
      const p = kpis([store]);
      const rate = Math.max(0, ...store.lines.map((l) => ratio(l.outDays, l.listedDays) ?? 0));
      const score = 35 * Number(!p.listed) + 12 * p.missed + 90 * rate;
      const action = store.lines
        .filter((l) => !l.listed || !l.inStock)
        .map((l) => (l.listed ? 'Restock ' : 'List ') + l.product);
      const risk = [...store.lines].sort(
        (a, b) => (ratio(b.outDays, b.listedDays) ?? 0) - (ratio(a.outDays, a.listedDays) ?? 0),
      )[0];
      return {
        store,
        score,
        p,
        action: action.length
          ? action.join(' · ')
          : risk?.outDays
            ? 'Check cover for ' + risk.product
            : 'Confirm shelf availability',
      };
    })
    .sort((a, b) => b.score - a.score || a.store.name.localeCompare(b.store.name, 'en'));
}

export type PlanStatus = 'executing' | 'pending_review' | 'ended';
export const planLabels: Record<PlanStatus, string> = {
  executing: 'In progress',
  pending_review: 'Review due',
  ended: 'Ended',
};
export function computeDsrPlanStatus(
  plan: Pick<ExecutionPlan, 'archivedAt' | 'review' | 'reviewDay'>,
  today: string,
): PlanStatus {
  if (plan.archivedAt) return 'ended';
  if (today >= plan.reviewDay && !plan.review.trim()) return 'pending_review';
  return 'executing';
}
export function canArchiveDsrExecutionPlan(plan: ExecutionPlan) {
  return !plan.archivedAt && Boolean(plan.review.trim());
}

export const sections = z.strictObject({
  name: shortText,
  listingTarget: shortText,
  listingStrategy: paragraph,
  stockoutTarget: shortText,
  stockoutStrategy: paragraph,
});
export type Sections = z.infer<typeof sections>;
export type ExecutionPlan = Sections & {
  id: string;
  createdBy: string;
  createdAt: string;
  day: string;
  reviewDay: string;
  filters: FieldFilter;
  stores: Store[];
  asOf: string;
  review: string;
  progress: { author: string; at: string; body: string }[];
  archivedAt?: string;
  reviewBy?: string;
  reviewAt?: string;
  basedOn?: string;
};
export type StoreNote = { id: string; store: string; author: string; at: string; body: string };
export type FieldState = { plans: ExecutionPlan[]; notes: StoreNote[] };
export function suggestPlan(stores: Store[], f: FieldFilter): Sections {
  const ordered = priorities(stores),
    p = kpis(stores);
  const who = f.brand || 'All brands';
  const list = ordered.filter((r) => r.p.missed);
  const stock = ordered.filter((r) => r.p.todayOut || r.p.out);
  const listingStrategy = list.length
    ? list
        .slice(0, 5)
        .map(
          ({ store }) =>
            store.name +
            ' — list ' +
            store.lines
              .filter((l) => !l.listed)
              .map((l) => l.product)
              .join(', '),
        )
        .join('. ') + '. Confirm each listing in the next check.'
    : 'Verify the active assortment at ' +
      ordered
        .slice(0, 3)
        .map((r) => r.store.name)
        .join(', ') +
      '. Recheck visibility after assortment changes.';
  const stockoutStrategy = stock.length
    ? stock
        .slice(0, 4)
        .map(({ store }) => {
          const risk = store.lines.filter((l) => l.outDays > 0).sort((a, b) => b.outDays - a.outDays)[0];
          return (
            store.name +
            ' — check ' +
            risk.product +
            ' (' +
            risk.outDays +
            ' stockout ' +
            (risk.outDays === 1 ? 'day' : 'days') +
            ')'
          );
        })
        .join('. ') + '. Confirm the delivery date with each store and check stock again in 48 hours.'
    : 'Check inventory at each store and confirm the next delivery before the weekend.';
  return {
    name: (who + ' · ' + (f.region || stores[0]?.region || 'Store') + ' availability').slice(0, 160),
    listingTarget: 'Reach 100% listing (' + p.eligible + ' of ' + p.eligible + ' items)',
    listingStrategy,
    stockoutTarget: p.out
      ? 'Reduce the stockout rate from ' + pct(p.stockout) + ' to ' + pct((p.stockout ?? 0) * 0.7)
      : 'Keep the stockout rate at 0%',
    stockoutStrategy,
  };
}
export function followUp(plan: ExecutionPlan, stores: Store[]) {
  const p = kpis(stores);
  const before = kpis(plan.stores);
  const lead = priorities(stores)[0];
  return [
    `Current scope covers ${stores.length} stores. Listing is ${pct(p.listing)} (at entry ${pct(before.listing)}). Stockouts are ${pct(p.stockout)} (at entry ${pct(before.stockout)}).`,
    lead
      ? `Start with ${lead.store.name}. ${lead.action}. Record the delivery confirmation and the remaining gap.`
      : 'Check the store selection before updating the plan.',
    JSON.stringify(p) === JSON.stringify(before)
      ? 'The snapshot has not changed. Confirm the outcome in the field before closing.'
      : 'Compare the store notes with the latest snapshot.',
  ].join(' ');
}
export const planCommand = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('create'),
    filters: fieldFilter,
    form: sections,
    basedOn: reference.optional(),
  }),
  z.strictObject({ type: z.literal('note'), store: shortText, body: paragraph }),
  z.strictObject({ type: z.literal('progress'), id: reference, body: paragraph }),
  z.strictObject({ type: z.literal('review'), id: reference, body: paragraph }),
  z.strictObject({ type: z.literal('end'), id: reference }),
]);
export type PlanCommand = z.infer<typeof planCommand>;
export function applyPlan(state: FieldState, action: PlanCommand, ctx: Clock, data: FieldData) {
  if (action.type === 'note') {
    requireThat(
      data.stores.some((s) => s.id === action.store),
      'Choose a store.',
    );
    state.notes.unshift({
      id: ctx.uid(),
      store: action.store,
      author: ctx.actor,
      at: ctx.at,
      body: action.body,
    });
    return;
  }
  if (action.type === 'create') {
    requireThat(action.filters.rep, 'Select one field representative before saving the plan.');
    const stores = scopedStores(data, action.filters);
    requireThat(stores.length > 0, 'No stores match this plan. Adjust the store filters.');
    if (action.basedOn) lookup(state.plans, action.basedOn);
    state.plans.unshift({
      ...action.form,
      id: ctx.uid(),
      day: ctx.today,
      reviewDay: shift(ctx.today, 7),
      createdBy: ctx.actor,
      createdAt: ctx.at,
      asOf: data.asOf,
      stores,
      filters: action.filters,
      review: '',
      progress: [],
      basedOn: action.basedOn,
    });
    return;
  }
  const plan = lookup(state.plans, action.id);
  requireThat(!plan.archivedAt, 'Ended plans are read-only.');
  if (action.type === 'progress') plan.progress.push({ author: ctx.actor, at: ctx.at, body: action.body });
  if (action.type === 'review') {
    plan.review = action.body;
    plan.reviewAt = ctx.at;
    plan.reviewBy = ctx.actor;
  }
  if (action.type === 'end') {
    requireThat(canArchiveDsrExecutionPlan(plan), 'Save a review before ending your plan.');
    plan.archivedAt = ctx.at;
  }
}
export function seedField(data: FieldData, ctx: Clock): FieldState {
  const state: FieldState = { plans: [], notes: [] };
  if (!data.sample) return state;
  const cases = [
    ['East', 'Packs', -9, 'Restore pack availability'],
    ['South', 'Accessories', -3, 'Complete the accessories listing'],
    ['North', 'Shelter', -15, 'Check shelter listings'],
  ] as const;
  for (const [region, brand, n, name] of cases) {
    const day = shift(ctx.today, n);
    const rep = data.stores.find((s) => s.region === region)?.rep;
    if (!rep) continue;
    const f = { ...allStores, region, rep, brand };
    const stores = scopedStores(data, f);
    if (!stores.length) continue;
    applyPlan(
      state,
      { type: 'create', filters: f, form: { ...suggestPlan(stores, f), name } },
      { ...ctx, today: day, at: stamped(day), actor: rep },
      data,
    );
    const plan = state.plans[0];
    plan.progress.push({
      author: rep,
      at: stamped(day, 1),
      body:
        n === -3
          ? 'The account manager confirmed that the listing request is in review.'
          : 'Checked the assortment with the store lead and requested a stock count.',
    });
    if (n === -15) {
      plan.review = 'Both stores confirmed their assortment. Keep a weekly shelf check.';
      plan.reviewBy = rep;
      plan.reviewAt = stamped(day, 7);
      plan.archivedAt = stamped(day, 8);
    }
  }
  state.plans.sort((a, b) => b.day.localeCompare(a.day));
  const store = data.stores.find((s) => s.name === 'East Point');
  if (store)
    state.notes.push({
      id: ctx.uid(),
      store: store.id,
      body: 'Daypack stock runs low before the weekend. Confirm the next delivery with the store lead.',
      author: store.rep,
      at: stamped(ctx.today, -3),
    });
  return state;
}
