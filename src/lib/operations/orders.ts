import { z } from 'zod';
import { shift } from '../catalog';
import {
  daysBetween,
  addReply,
  commentForm,
  lookup,
  money,
  paragraph,
  pct,
  reference,
  requireThat,
  shortText,
  stamped,
  only,
  type Post,
  type Clock,
} from './common';
import { describeCostRatioRow, keywordSeries, type MarketData, type StockSignal } from './o2o';

export const actionTypes = {
  search_bid: 'Adjust search bid',
  search_pause: 'Pause a keyword',
  search_add: 'Add a search term',
  recommend_plan: 'Change recommendation plan',
  activity_exit: 'End an offer',
  budget_shift: 'Reallocate budget',
  store_supply: 'Store supply',
};
export type ActionType = keyof typeof actionTypes;
export const declineReasons = {
  data_wrong: 'Data issue',
  outdated: 'Already addressed',
  constraint: 'Platform or contract limit',
  strategy: 'Strategy conflict',
  timing: 'Poor timing',
  disagree: 'Disagree with the analysis',
  too_small: 'Impact too small',
};
export type DeclineReason = keyof typeof declineReasons;
export const orderColumns = {
  open: 'To decide',
  running: 'In progress',
  reviewed: 'Reviewed',
  declined: 'Declined',
};
export type BoardColumn = keyof typeof orderColumns;
export type OrderStatus = 'queued' | 'proposed' | 'accepted' | 'declined' | 'expired' | 'closed' | 'ended';
export type Patrol = {
  actor: string;
  at: string;
  execution: 'unknown' | 'confirmed' | 'not_seen';
  health: 'on_track' | 'watch' | 'alert';
  note: string;
};
export type Order = {
  id: string;
  brand: string;
  product: string;
  zone: 'Campaigns' | 'Supply';
  title: string;
  why: string;
  actionType: ActionType;
  issue: string;
  scope: string;
  forecastSalesLow: number;
  forecastSalesMid: number;
  forecastSalesHigh: number;
  forecastCostDelta: number;
  windowDays: number;
  confidence: number;
  createdAt: string;
  groupNo: number;
  status: OrderStatus;
  posts: Post[];
  parentId?: string;
  replacesParent?: boolean;
  declineReason?: DeclineReason;
  decisionNote?: string;
  decidedAt?: string;
  decidedBy?: string;
  measureStart?: string;
  endedAt?: string;
  endReason?: string;
  closedAt?: string;
  lesson?: string;
  executed?: 'yes' | 'no' | 'unclear';
  actualSalesDelta?: number;
  actualCostDelta?: number;
  hindsight?: 'si_right' | 'team_right' | 'unclear';
  history: Patrol[];
  stores: StockSignal[];
  sourceDate: string;
  priorLesson?: string;
  keyword?: string;
  checkedOn?: string;
};
export type OrderState = { orders: Order[]; prepared?: string };
export function boardColumnOf(o: Order): BoardColumn | null {
  if (o.status === 'proposed') return 'open';
  if (o.declineReason && (o.status === 'declined' || o.status === 'closed')) return 'declined';
  if (o.status === 'accepted') return 'running';
  if (o.status === 'closed' || o.status === 'ended') return 'reviewed';
  return null;
}
export function isInForecastRange(o: Order) {
  if (o.actualSalesDelta == null) return null;
  return (
    o.actualSalesDelta >= Math.min(o.forecastSalesLow, o.forecastSalesHigh) &&
    o.actualSalesDelta <= Math.max(o.forecastSalesLow, o.forecastSalesHigh)
  );
}
export function computeScorecard(orders: Order[]) {
  const s = {
    proposed: 0,
    decided: 0,
    accepted: 0,
    measured: 0,
    inRange: 0,
    declinedReviewed: 0,
    siRight: 0,
    teamRight: 0,
  };
  for (const o of orders) {
    if (o.status === 'expired' || o.status === 'queued') continue;
    s.proposed++;
    if (o.decidedAt) s.decided++;
    if (o.decidedAt && !o.declineReason && (o.status === 'accepted' || o.status === 'closed')) s.accepted++;
    if (o.status !== 'closed') continue;
    if (o.declineReason) {
      s.declinedReviewed++;
      if (o.hindsight === 'si_right') s.siRight++;
      if (o.hindsight === 'team_right') s.teamRight++;
    } else {
      const hit = isInForecastRange(o);
      if (hit != null) {
        s.measured++;
        if (hit) s.inRange++;
      }
    }
  }
  return s;
}
export const reviewLagDays = 3;
export const measureEnd = (o: Order) =>
  o.measureStart ? shift(o.measureStart, o.windowDays - 1) : undefined;
export const reviewDay = (o: Order) =>
  o.measureStart ? shift(o.measureStart, o.windowDays - 1 + reviewLagDays) : undefined;
const decline = z.enum(Object.keys(declineReasons) as [DeclineReason, ...DeclineReason[]]);
const delta = z.number().finite().min(-1e10).max(1e10);
export const orderCommand = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('prioritize'),
    brand: shortText,
    keyword: shortText,
  }),
  z.strictObject({ type: z.literal('accept'), id: reference, note: z.string().trim().max(2000) }),
  z.strictObject({ type: z.literal('decline'), id: reference, reason: decline, note: paragraph }),
  z.strictObject({ type: z.literal('undo'), id: reference }),
  z.strictObject({ type: z.literal('end'), id: reference, reason: paragraph }),
  z.strictObject({ type: z.literal('comment'), id: reference, post: commentForm }),
  z.strictObject({
    type: z.literal('patrol'),
    id: reference,
    execution: z.enum(['unknown', 'confirmed', 'not_seen']),
    health: z.enum(['on_track', 'watch', 'alert']),
    note: paragraph,
  }),
  z.strictObject({
    type: z.literal('measure'),
    id: reference,
    executed: z.enum(['yes', 'no', 'unclear']),
    sales: delta,
    cost: delta,
    lesson: paragraph,
  }),
  z.strictObject({
    type: z.literal('retrospect'),
    id: reference,
    hindsight: z.enum(['si_right', 'team_right', 'unclear']),
    lesson: paragraph,
  }),
  z.strictObject({
    type: z.literal('follow'),
    id: reference,
    title: shortText,
    reason: paragraph,
    replace: z.boolean(),
  }),
]);
export type OrderCommand = z.infer<typeof orderCommand>;
type Idea = {
  keyword?: string;
  title: string;
  why: string;
  actionType: ActionType;
  product: string;
  issue: string;
  scope: string;
  change: number;
  cost: number;
  stores: StockSignal[];
};
export function ideas(data: MarketData, brand: string, keyword?: string): Idea[] {
  const rs = data.days.filter((r) => r.brand === brand && r.day > shift(data.asOf, -30));
  if (!rs.length) return [];
  const observed = only(rs.map((r) => r.day)).length;
  const a = describeCostRatioRow(rs);
  const terms = keywordSeries(rs).sort(
    (a, b) => (b.costRatio ?? Number.MAX_VALUE) - (a.costRatio ?? Number.MAX_VALUE),
  );
  const result: Idea[] = [];
  for (const [i, term] of terms.entries()) {
    if (keyword && term.name !== keyword) continue;
    const ratio = term.costRatio,
      high = ratio == null || ratio > 0.6;
    const cut = ratio == null || ratio > 1.15;
    const actionType = cut ? 'search_pause' : 'search_bid';
    const action = cut ? 'Pause' : high ? 'Reduce bid 10% for' : 'Raise bid 5% for';
    result.push({
      title: action + ' “' + term.name + '”',
      keyword: term.name,
      product: term.product,
      issue: high ? 'Keyword efficiency' : 'High-return search demand',
      actionType,
      scope: 'Search · ' + term.brand,
      why: `In ${observed} observed days, ${money(term.spend, 2)} bought ${term.clicks.toLocaleString('en-US')} clicks and ${money(term.attributed, 2)} in attributed sales. The keyword cost ratio was ${pct(ratio)}. ${high ? 'Compare with a holdout and restore the bid if delivered sales fall.' : 'Keep the test within the daily budget. Revert if the return weakens.'}`,
      change: ((term.attributed * 7) / observed) * (high ? -0.032 : 0.045),
      cost: ((term.spend * 7) / observed) * (cut ? -1 : high ? -0.1 : 0.05),
      stores: [],
    });
    if (!keyword && i === 0) {
      const plan = keywordSeries(rs, 'Recommendations').sort((x, y) => y.spend - x.spend)[0];
      if (plan)
        result.push({
          title: 'Cap “' + plan.name + '” at 90% of daily spend',
          product: plan.product,
          issue: 'Recommendation spend',
          actionType: 'recommend_plan',
          scope: 'Recommendations · ' + brand,
          why: `The plan spent ${money(plan.spend)} at a ${pct(plan.costRatio)} attributed cost ratio. Compare click-through and net sales after the cap. Restore the previous cap if the sales loss exceeds the savings.`,
          change: -plan.attributed * 0.005,
          cost: (-plan.spend * 7) / (observed * 10),
          stores: [],
        });
    }
  }
  if (!keyword) {
    const offer = keywordSeries(rs, 'Campaigns').sort((x, y) => y.spend - x.spend)[0];
    if (offer)
      result.splice(2, 0, {
        title: 'Test a week without “' + offer.name + '”',
        product: offer.product,
        issue: 'Overlapping incentives',
        actionType: 'activity_exit',
        scope: 'Campaigns · ' + brand,
        why: `The subsidy cost ${money(offer.spend)} on ${money(offer.attributed)} in attributed sales. Exclude one audience for seven days and compare with the offer group.`,
        change: -offer.attributed * 0.01,
        cost: (-offer.spend * 7) / observed,
        stores: [],
      });
    if (a.investment > 0 && rs.some((r) => r.ads.length))
      result.push({
        title: 'Move 5% of the budget to peak hours',
        why: `Spend is ${pct(a.costRatio)} of O2O sales for ${brand}. Hold total spend constant and measure the difference for seven days.`,
        issue: 'Budget mix',
        scope: brand,
        actionType: 'budget_shift',
        product: rs[0].product,
        change: a.sales * 0.003,
        cost: 0,
        stores: [],
      });
    for (const s of data.stores.filter((s) => s.brand === brand)) {
      const replenishment = s.cover == null ? null : Math.max(0, Math.ceil((14 - s.cover) * s.units));
      result.push({
        title: s.action + ' · ' + s.name + ' · ' + s.product,
        why: `${s.name} has ${s.stock ?? 'unknown'} units and ${s.cover?.toFixed(1) ?? 'unknown'} days of cover. ${replenishment ? 'Confirm ' + replenishment + ' additional units to reach 14 days.' : 'Verify inventory before committing additional stock.'} Recheck in 48 hours.`,
        issue: s.problem,
        scope: s.region + ' › ' + s.name,
        actionType: 'store_supply',
        product: s.product,
        change: Math.min(s.impact, s.daily * 3) * 0.24,
        cost: 0,
        stores: [s],
      });
    }
  }
  return result;
}
function proposed(x: Idea, brand: string, c: Clock, data: MarketData, groupNo: number): Order {
  const mid = Math.round(x.change),
    span = Math.max(10, Math.round(Math.abs(x.change) * 0.52));
  return {
    id: c.uid(),
    title: x.title,
    keyword: x.keyword,
    why: x.why,
    brand,
    issue: x.issue,
    actionType: x.actionType,
    scope: x.scope,
    product: x.product,
    groupNo,
    zone: x.actionType === 'store_supply' ? 'Supply' : 'Campaigns',
    sourceDate: data.asOf,
    forecastSalesLow: mid - span,
    forecastSalesMid: mid,
    forecastSalesHigh: mid + span,
    forecastCostDelta: Math.round(x.cost),
    confidence: x.stores.length ? 0.77 : 0.65,
    windowDays: 7,
    createdAt: c.at,
    status: 'proposed',
    history: [],
    posts: [],
    stores: x.stores,
  };
}
export const quota = 3;
const buffer = 2;
const teams = ['Campaigns', 'Supply'] as const;
const zoneOf = (x: Idea) => (x.actionType === 'store_supply' ? 'Supply' : 'Campaigns');
const unclaimed = (o: Order) => o.status === 'proposed' && !o.parentId && o.posts.length === 0;
const teamOrders = (state: OrderState, brand: string, zone: Order['zone']) =>
  state.orders.filter((o) => o.brand === brand && o.zone === zone);
function fillSlots(state: OrderState, brand: string, zone: Order['zone']) {
  const list = teamOrders(state, brand, zone);
  const free = quota - list.filter((o) => o.status === 'proposed').length;
  if (free <= 0) return;
  for (const next of list.filter((o) => o.status === 'queued').slice(0, free)) {
    const previous = list
      .filter((o) => o.lesson || o.declineReason || o.endReason)
      .sort((a, b) =>
        (b.closedAt ?? b.endedAt ?? b.decidedAt ?? '').localeCompare(
          a.closedAt ?? a.endedAt ?? a.decidedAt ?? '',
        ),
      );
    const similar = previous.find((o) => o.actionType === next.actionType) ?? previous[0];
    next.priorLesson = similar?.lesson || similar?.endReason || similar?.decisionNote;
    next.status = 'proposed';
  }
}
// An explicit follow-up or a restored decision may displace an untouched suggestion only.
function reserveSlot(state: OrderState, brand: string, zone: Order['zone']) {
  const active = teamOrders(state, brand, zone).filter((o) => o.status === 'proposed');
  if (active.length < quota) return;
  const last = active.findLast(unclaimed);
  requireThat(last, 'Decide one proposal in this lane first. Items under discussion stay visible.');
  last.status = 'queued';
}
function restricts(o: Order, x: Idea) {
  return (
    o.status !== 'expired' &&
    ((o.title === x.title &&
      (o.status === 'accepted' || o.status === 'proposed' || o.status === 'queued')) ||
      ((o.declineReason === 'constraint' || o.declineReason === 'strategy') &&
        o.actionType === x.actionType &&
        o.product === x.product &&
        o.keyword === x.keyword))
  );
}
/** A single ranked pool per brand and snapshot is shared by every member.
 * No background job is required. Reading the workspace advances it once per data refresh. */
export function refreshOrders(state: OrderState, data: MarketData, c: Clock) {
  let changed = false;
  if (state.prepared !== data.asOf) {
    for (const o of state.orders) {
      if (o.status === 'queued' || unclaimed(o)) o.status = 'expired';
    }
    for (const brand of only(data.days.map((r) => r.brand))) {
      const existing = state.orders.filter((o) => o.brand === brand);
      const groupNo = 1 + existing.reduce((max, o) => Math.max(max, o.groupNo), 0);
      const candidates = ideas(data, brand);
      for (const zone of teams) {
        const proposals = candidates
          .filter(
            (x) =>
              zoneOf(x) === zone &&
              !existing.some((o) => restricts(o, x) || (o.title === x.title && o.sourceDate === data.asOf)),
          )
          .slice(0, quota + buffer);
        for (const x of proposals) {
          state.orders.push({ ...proposed(x, brand, c, data, groupNo), status: 'queued' });
        }
        fillSlots(state, brand, zone);
      }
    }
    state.prepared = data.asOf;
    changed = true;
  }
  for (const o of state.orders) {
    if (
      o.status !== 'accepted' ||
      !o.measureStart ||
      c.today < o.measureStart ||
      c.today >= reviewDay(o)! ||
      o.checkedOn === c.today
    )
      continue;
    const elapsed = daysBetween(o.measureStart, c.today) + 1;
    const current = data.days.filter(
      (r) => r.brand === o.brand && r.day >= o.measureStart! && r.day <= measureEnd(o)! && r.day <= c.today,
    );
    const latest = o.history[0]?.execution;
    const progress = elapsed > o.windowDays ? 'Waiting for reporting' : `Day ${elapsed} of ${o.windowDays}`;
    const observed = current.length ? describeCostRatioRow(current) : undefined;
    const summary = observed
      ? `Brand sales ${money(observed.sales)} and investment ${money(observed.investment)} through ${current.reduce((d, r) => (r.day > d ? r.day : d), '')}. These totals alone cannot establish the effect of this action.`
      : 'No observations for this window yet. Check the next data refresh before judging the result.';
    const check =
      latest === 'confirmed'
        ? 'Execution was confirmed by the team.'
        : elapsed >= 3
          ? 'Please confirm execution with the owner.'
          : 'Waiting for confirmation of execution.';
    o.posts.push({ id: c.uid(), at: c.at, author: 'SI', body: `${progress} · ${summary} ${check}` });
    o.checkedOn = c.today;
    changed = true;
  }
  return changed;
}
function prioritize(state: OrderState, data: MarketData, c: Clock, brand: string, term: string) {
  const existing = state.orders.filter((o) => o.brand === brand && o.status !== 'expired');
  const x = ideas(data, brand, term).find((x) => x.keyword === term);
  requireThat(x, 'No observations for this term in the last 30 days.');
  const next = existing.find((o) => o.keyword === term && o.status === 'queued');
  requireThat(
    !existing.some((o) => o.keyword === term && o.status !== 'queued'),
    'Open the existing work order for this term.',
  );
  reserveSlot(state, brand, 'Campaigns');
  const o =
    next ??
    proposed(
      x,
      brand,
      c,
      data,
      existing.reduce((n, o) => Math.max(n, o.groupNo), 1),
    );
  if (next) state.orders.splice(state.orders.indexOf(next), 1);
  o.status = 'proposed';
  o.posts.push({ id: c.uid(), author: c.actor, at: c.at, body: 'Prioritized from the keyword trend.' });
  state.orders.unshift(o);
}
export function applyOrder(state: OrderState, a: OrderCommand, c: Clock, data: MarketData) {
  if (a.type === 'prioritize') {
    prioritize(state, data, c, a.brand, a.keyword);
    return;
  }
  const o = lookup(state.orders, a.id);
  const post = (body: string) => o.posts.push({ id: c.uid(), author: c.actor, at: c.at, body });
  if (a.type === 'comment') {
    addReply(
      o.posts,
      a.post,
      c,
      `${o.why} The proposed seven-day sales change is ${money(o.forecastSalesLow)} to ${money(o.forecastSalesHigh)}. ${o.lesson ?? 'Record the actual sales and cost changes after the measurement window.'}`,
    );
    return;
  }
  if (a.type === 'accept' || a.type === 'decline') {
    requireThat(o.status === 'proposed', 'This order has already been decided.');
    o.status = a.type === 'accept' ? 'accepted' : 'declined';
    o.decidedAt = c.at;
    o.decidedBy = c.actor;
    o.decisionNote = a.note;
    o.measureStart = shift(c.today, 1);
    if (a.type === 'decline') o.declineReason = a.reason;
    if (a.type === 'accept' && o.replacesParent && o.parentId) {
      const parent = lookup(state.orders, o.parentId);
      requireThat(parent.status === 'accepted', 'The original order is no longer in progress.');
      parent.status = 'ended';
      parent.endedAt = c.at;
      parent.endReason = 'Replaced by ' + o.title;
    }
    post(
      (a.type === 'accept' ? 'Accepted' : 'Declined · ' + declineReasons[a.reason]) +
        (a.note ? ' — ' + a.note : ''),
    );
    fillSlots(state, o.brand, o.zone);
    return;
  }
  if (a.type === 'undo') {
    requireThat(
      ['accepted', 'declined'].includes(o.status) &&
        o.decidedBy === c.actor &&
        !o.history.length &&
        !o.replacesParent,
      'Only your unmeasured decision can be changed.',
    );
    requireThat(
      !state.orders.some((x) => x.parentId === o.id && x.replacesParent),
      'Resolve the replacement order first.',
    );
    reserveSlot(state, o.brand, o.zone);
    o.status = 'proposed';
    delete o.checkedOn;
    delete o.declineReason;
    delete o.decidedAt;
    delete o.decidedBy;
    delete o.measureStart;
    delete o.decisionNote;
    post('Returned to the decision queue.');
    return;
  }
  if (a.type === 'end' || a.type === 'patrol') {
    requireThat(o.status === 'accepted', 'Choose an order in progress.');
    if (a.type === 'end') {
      o.status = 'ended';
      o.endReason = a.reason;
      o.endedAt = c.at;
      post('Ended early — ' + a.reason);
    } else {
      o.history.unshift({
        actor: c.actor,
        at: c.at,
        execution: a.execution,
        health: a.health,
        note: a.note,
      });
      post('Progress check — ' + a.note);
    }
    return;
  }
  if (a.type === 'follow') {
    requireThat(
      o.status === 'closed' || o.status === 'accepted' || o.status === 'ended',
      'Choose a reviewed or active order.',
    );
    requireThat(!a.replace || o.status === 'accepted', 'Only active orders can be replaced.');
    requireThat(
      !state.orders.some((x) => x.parentId === a.id && x.status === 'proposed'),
      'Decide the open follow-up first.',
    );
    reserveSlot(state, o.brand, o.zone);
    const next = proposed(
      { ...o, title: a.title, why: a.reason, cost: o.forecastCostDelta, change: o.forecastSalesMid },
      o.brand,
      c,
      data,
      o.groupNo + 1,
    );
    next.parentId = o.id;
    next.replacesParent = a.replace;
    next.priorLesson = o.lesson;
    state.orders.unshift(next);
    post('Proposed follow-up — ' + next.title);
    return;
  }
  requireThat(
    c.today >= (reviewDay(o) ?? '9999-12-31'),
    'The measurement window and three-day reporting lag have not elapsed.',
  );
  if (a.type === 'measure') {
    requireThat(o.status === 'accepted', 'Only accepted orders take measured outcomes.');
    o.executed = a.executed;
    o.actualSalesDelta = a.sales;
    o.actualCostDelta = a.cost;
  } else {
    requireThat(o.status === 'declined', 'Only declined orders take a hindsight decision.');
    o.hindsight = a.hindsight;
  }
  o.status = 'closed';
  o.closedAt = c.at;
  o.lesson = a.lesson;
  post('Review — ' + a.lesson);
}
export function seedOrders(data: MarketData, c: Clock): OrderState {
  const state: OrderState = { orders: [] };
  if (!data.sample) {
    refreshOrders(state, data, c);
    return state;
  }
  for (const brand of only(data.days.map((d) => d.brand))) {
    const candidates = ideas(data, brand);
    const items = candidates
      .filter((x) => !x.stores.length)
      .slice(0, 5)
      .map((x) => proposed(x, brand, c, data, 1));
    if (items.length < 5) continue;
    const [running, declined, closed] = [items[1], items[3], items[4]];
    for (const o of [running, declined, closed]) {
      o.createdAt = stamped(c.today, -16);
      o.decidedAt = stamped(c.today, -15);
      o.measureStart = shift(c.today, -14);
      o.decidedBy = 'Alex Rivera';
    }
    running.status = 'accepted';
    running.decisionNote = 'Use the previous week as the baseline.';
    running.history.push({
      actor: 'Maya Brooks',
      at: stamped(c.today, -12),
      execution: 'confirmed',
      health: 'watch',
      note: 'The cap is live. Review the change in sales before renewing.',
    });
    declined.status = 'declined';
    declined.declineReason = 'timing';
    declined.decisionNote = 'Hold until the current campaign ends.';
    closed.status = 'closed';
    closed.executed = 'yes';
    closed.closedAt = stamped(c.today, -3);
    closed.actualSalesDelta = closed.forecastSalesMid + 4;
    closed.actualCostDelta = closed.forecastCostDelta - 2;
    closed.lesson = 'Check stock cover before bidding on high-volume terms.';
    state.orders.push(running, declined, closed);
  }
  refreshOrders(state, data, c);
  return state;
}
