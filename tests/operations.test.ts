import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sample } from '../src/lib/data/sample';
import { clock, roster, total } from '../src/lib/operations/common';
import {
  allStores,
  applyPlan,
  computeDsrPlanStatus,
  fieldData,
  scopedStores,
  suggestPlan,
  type FieldState,
} from '../src/lib/operations/field';
import {
  marketData,
  describeCostRatioRow,
  keywordSeries,
  selectMarket,
  adStats,
} from '../src/lib/operations/o2o';
import {
  applyOrder,
  computeScorecard,
  boardColumnOf,
  seedOrders,
  refreshOrders,
  reviewDay,
} from '../src/lib/operations/orders';
import {
  applyQ,
  advanceVotes,
  knowledge,
  mentions,
  official,
  tallyVotes,
  voteWindow,
  autoVoteWindow,
} from '../src/lib/operations/q';
import { seedQ } from '../src/lib/operations/qSeed';
import { areaFrom, prepare, transition, type Inputs } from '../src/lib/operations/engine';
import { transact } from '../src/lib/operations/repository';
const rows = sample(),
  asOf = '2026-06-30';
const ctx = clock(roster[0].name, new Date('2026-06-30T04:00:00Z'));
const field = fieldData(rows, asOf, true);
const market = marketData(rows, asOf, true);
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);
const input: Inputs = {
  sample: true,
  asOf,
  rows,
  reports: ['delivery', 'replenish', 'business'],
  version: '20260630aaaa',
};

test('a plan freezes its representative, scope and targets, with a seven-day review and immutable close', () => {
  const state: FieldState = { plans: [], notes: [] };
  const filters = { ...allStores, rep: 'Maya Brooks', brand: 'Packs' };
  const stores = scopedStores(field, filters);
  assert.equal(stores.length, 2);
  const form = suggestPlan(stores, filters);
  assert.throws(
    () => applyPlan(state, { type: 'create', filters: allStores, form }, ctx, field),
    /representative/,
  );
  assert.throws(
    () => applyPlan(state, { type: 'create', filters: { ...filters, region: 'South' }, form }, ctx, field),
    /No stores/,
  );
  applyPlan(state, { type: 'create', filters, form }, ctx, field);
  const p = state.plans[0],
    id = p.id;
  assert.equal(p.reviewDay, '2026-07-07');
  assert.equal(p.stores.length, 2);
  assert.equal(computeDsrPlanStatus(p, '2026-07-06'), 'executing');
  assert.equal(computeDsrPlanStatus(p, '2026-07-07'), 'pending_review');
  assert.throws(() => applyPlan(state, { type: 'end', id }, ctx, field), /review/);
  applyPlan(state, { type: 'progress', id, body: 'Store visit' }, ctx, field);
  applyPlan(state, { type: 'note', store: 'East Point', body: 'Revisit Friday' }, ctx, field);
  assert.equal(p.progress.length, 1);
  applyPlan(state, { type: 'review', id, body: 'Confirmed stock' }, ctx, field);
  applyPlan(state, { type: 'end', id }, ctx, field);
  assert.equal(computeDsrPlanStatus(p, '2026-07-08'), 'ended');
  assert.throws(() => applyPlan(state, { type: 'progress', id, body: 'Change' }, ctx, field), /read-only/);
});
test('keyword ratios are weighted by attributed sales and never substituted for the O2O sales ratio', () => {
  const original = rows.filter((r) => r.channel === 'Delivery');
  const days = market.days.filter((d) => d.day >= '2026-05-06');
  const all = describeCostRatioRow(days);
  near(
    all.sales,
    total(original, (r) => r.revenue),
  );
  near(
    all.investment,
    total(original, (r) => r.spend!),
  );
  near(
    all.investment,
    total(all.parts, (r) => r.spend),
  );
  near(
    all.costRatio!,
    total(all.parts, (r) => r.channelRatio!),
  );
  for (const part of all.parts) near(part.channelRatio!, part.costRatio! * part.attributedShare!);
  const terms = keywordSeries(market.days);
  assert.equal(terms.length, 18);
  const june = selectMarket(market, { brand: 'Packs', product: 'Daypack', months: ['2026-06'] });
  const daily = keywordSeries(june);
  assert.equal(daily[0].points.length, 30);
  assert.ok(daily.some((k) => k.points.some((x) => x.costRatio === null)));
  for (const term of terms) {
    assert.equal(term.points.length, 6);
    near(term.costRatio!, 1 / term.roi!);
    near(
      term.points[5].costRatio!,
      keywordSeries(market.days.filter((d) => d.day.startsWith('2026-06'))).find(
        (x) => x.name === term.name,
      )!.costRatio!,
    );
  }
  assert.equal(adStats([]).costRatio, null);
  const custom = marketData(rows, asOf, false);
  assert.equal(keywordSeries(custom.days).length, 0);
  assert.equal(custom.stores.length, 0);
});
test('work orders apply capacity, reasons, field checks, forecast scoring, reporting lag and replacement', () => {
  const s = seedOrders(market, ctx);
  const o = s.orders.find((x) => x.status === 'proposed' && x.brand === 'Packs')!;
  const decline = s.orders.find((x) => x.zone === 'Supply' && x.status === 'proposed')!;
  applyOrder(s, { type: 'accept', id: o.id, note: 'Approved' }, ctx, market);
  assert.equal(boardColumnOf(o), 'running');
  assert.equal(reviewDay(o), '2026-07-10');
  applyOrder(
    s,
    { type: 'patrol', id: o.id, health: 'on_track', execution: 'confirmed', note: 'Bid changed' },
    ctx,
    market,
  );
  assert.throws(() => applyOrder(s, { type: 'undo', id: o.id }, ctx, market));
  const measure = {
    type: 'measure',
    id: o.id,
    sales: o.forecastSalesLow,
    cost: 10,
    executed: 'yes',
    lesson: 'Pause the next increase.',
  } as const;
  assert.throws(() => applyOrder(s, measure, ctx, market), /window/);
  applyOrder(s, measure, { ...ctx, today: '2026-07-10' }, market);
  assert.equal(computeScorecard([o]).inRange, 1);
  assert.equal(boardColumnOf(o), 'reviewed');
  applyOrder(s, { type: 'decline', id: decline.id, reason: 'timing', note: 'Hold' }, ctx, market);
  applyOrder(
    s,
    { type: 'retrospect', id: decline.id, hindsight: 'team_right', lesson: 'Wait for the shipment.' },
    { ...ctx, today: '2026-07-10' },
    market,
  );
  assert.equal(boardColumnOf(decline), 'declined');
  assert.equal(computeScorecard([decline]).teamRight, 1);
  const parent = s.orders.find((x) => x.status === 'accepted')!;
  applyOrder(
    s,
    { type: 'follow', id: parent.id, title: 'Adjust the cap', reason: 'Supply recovered', replace: true },
    ctx,
    market,
  );
  assert.equal(parent.status, 'accepted');
  applyOrder(s, { type: 'accept', id: s.orders[0].id, note: '' }, ctx, market);
  assert.equal(parent.status, 'ended');
  assert.equal(refreshOrders(s, market, ctx), false);
  for (const zone of ['Supply', 'Campaigns'])
    assert.ok(
      s.orders.filter((x) => x.brand === 'Packs' && x.zone === zone && x.status === 'proposed').length <= 3,
    );
});
test('Project Mgt preserves pinned posts and history, locks the exact voter list, and settles a majority', () => {
  const s = seedQ(true, ctx),
    p = s.projects[0],
    node = p.nodes.find((n) => n.id === 'stock')!;
  const at = { project: p.id, node: node.id };
  assert.ok(mentions(s, ctx.actor).length > 0);
  applyQ(s, { type: 'discuss', ...at, post: { body: 'Add a holdout for the west region.' } }, ctx);
  applyQ(s, { type: 'pin', ...at, post: node.posts.at(-1)!.id }, ctx);
  assert.equal(official(node)?.no, 3);
  applyQ(s, { type: 'restore', ...at, version: 2 }, ctx);
  assert.equal(official(node)?.no, 4);
  assert.equal(official(node)?.body, node.versions[1].body);
  applyQ(s, { type: 'open', ...at }, ctx);
  assert.equal(node.votes[0].revision, 4);
  assert.equal(node.votes[0].voters.length, 3);
  assert.throws(() => applyQ(s, { type: 'clear', ...at }, ctx), /locked/);
  assert.throws(() => applyQ(s, { type: 'vote', ...at, choice: 'oppose', note: '' }, ctx), /note/);
  assert.throws(
    () => applyQ(s, { type: 'vote', ...at, choice: 'agree', note: '' }, { ...ctx, actor: 'Noor Patel' }),
    /locked voter/,
  );
  for (const [i, v] of node.votes[0].voters.entries()) {
    applyQ(
      s,
      { type: 'vote', ...at, choice: i === 2 ? 'oppose' : 'agree', note: i === 2 ? 'Need a holdout' : '' },
      { ...ctx, actor: v.name },
    );
    advanceVotes(s, ctx);
  }
  assert.equal(node.status, 'passed');
  assert.equal(tallyVotes(node.votes[0].voters).agree, 2);
  assert.throws(() => applyQ(s, { type: 'restore', ...at, version: 1 }, ctx), /locked/);
  assert.ok(knowledge(s, 'holdout').some((r) => r.source === 'Decision'));
  assert.ok(knowledge(s, 'Thursday').some((r) => r.source.startsWith('Attachment')));
});
test('Project Mgt starts eligible votes after a due date and unlocks a missed majority after two workdays', () => {
  assert.deepEqual(voteWindow('2026-07-03'), { from: '2026-07-03', to: '2026-07-06' });
  assert.equal(autoVoteWindow('2026-07-03', '2026-07-04'), null);
  const s = seedQ(true, ctx);
  const p = s.projects[0],
    n = p.nodes.find((n) => n.id === 'stock')!;
  n.due = '2026-06-29';
  advanceVotes(s, ctx);
  assert.equal(n.status, 'voting');
  advanceVotes(s, { ...ctx, today: '2026-07-02' });
  assert.equal(n.status, 'active');
  assert.equal(n.votes[0].result, 'returned');
  assert.equal(p.nodes.find((n) => n.id === 'voice')!.votes.length, 0);
});
test('the server rejects unauthorized report scopes, blank actions, stale writes and arbitrary actor names', () => {
  assert.throws(() => areaFrom(new URL('http://localhost/?area=delivery'), ['business']), /unavailable/);
  assert.throws(() => prepare('replenish', { ...input, reports: ['business'] }), /unavailable/);
  const { record } = transition('delivery', market, input, undefined);
  const write = (cmd: unknown) =>
    transition('delivery', market, input, record, {
      actor: ctx.actor,
      version: input.version,
      rev: record.rev,
      command: cmd,
    });
  assert.throws(() => write({ type: 'decline', id: 'test', reason: 'timing', note: ' ' }), /required/);
  const old = process.env.BI_NOTEBOOK_DIR;
  const dir = mkdtempSync(join(tmpdir(), 'agentic-bi-workspace-'));
  try {
    process.env.BI_NOTEBOOK_DIR = dir;
    const v = transact('q', input);
    const cmd = {
      rev: v.rev,
      version: v.version,
      actor: ctx.actor,
      command: {
        type: 'discuss',
        node: 'stock',
        project: 'availability',
        post: { body: 'Sign-off from supply' },
      },
    };
    assert.throws(() => transact('q', input, { ...cmd, version: 'old' }), /underlying data/);
    const v2 = transact('q', input, cmd);
    assert.equal(v2.rev, v.rev + 1);
    assert.throws(() => transact('q', input, cmd), /Someone/);
    assert.throws(() => transact('q', input, { ...cmd, rev: v2.rev, actor: 'Unknown' }), /member/);
    assert.deepEqual(transact('q', input), v2);
  } finally {
    if (old === undefined) delete process.env.BI_NOTEBOOK_DIR;
    else process.env.BI_NOTEBOOK_DIR = old;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a stable workspace keeps its records across refreshes and rejects writes on a superseded dataset', () => {
  const previous = process.env.BI_NOTEBOOK_DIR;
  const dir = mkdtempSync(join(tmpdir(), 'agentic-bi-reload-'));
  try {
    process.env.BI_NOTEBOOK_DIR = dir;
    const before = { ...input, workspace: 'field-team' };
    const after = { ...before, version: 'refresh-2' };
    const a = transact('q', before);
    const b = transact('q', after);
    assert.equal(a.rev, b.rev);
    assert.deepEqual(a.state, b.state);
    assert.notEqual(a.version, b.version);
    const body = {
      actor: ctx.actor,
      rev: a.rev,
      version: a.version,
      command: {
        type: 'discuss',
        node: 'stock',
        project: 'availability',
        post: { body: 'Update the targets.' },
      },
    };
    assert.throws(() => transact('q', after, body), /underlying data/);
    assert.throws(() => transact('q', { ...before, workspace: 'other-team' }, body), /underlying data/);
    assert.equal(transact('q', after, { ...body, version: b.version }).rev, b.rev + 1);
  } finally {
    if (previous === undefined) delete process.env.BI_NOTEBOOK_DIR;
    else process.env.BI_NOTEBOOK_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('team queues refill once, preserve discussions, stop when exhausted and use fresh data for new proposals', () => {
  const s = seedOrders(market, ctx);
  const campaigns = () => s.orders.filter((o) => o.brand === 'Packs' && o.zone === 'Campaigns');
  const visible = () => campaigns().filter((o) => o.status === 'proposed');
  const queued = () => campaigns().filter((o) => o.status === 'queued');
  assert.equal(visible().length, 3);
  assert.equal(queued().length, 2);
  const first = visible()[0];
  const originalIds = visible().map((o) => o.id);
  assert.equal(refreshOrders(s, market, { ...ctx, actor: 'Noor Patel' }), false);
  assert.deepEqual(
    visible().map((o) => o.id),
    originalIds,
  );
  applyOrder(s, { type: 'accept', id: first.id, note: '' }, ctx, market);
  assert.equal(visible().length, 3);
  assert.equal(queued().length, 1);
  const tomorrow = { ...ctx, today: '2026-07-01', at: '2026-07-01T04:00:00Z' };
  assert.equal(first.measureStart, tomorrow.today);
  assert.equal(refreshOrders(s, market, tomorrow), true);
  assert.equal(refreshOrders(s, market, tomorrow), false);
  assert.match(first.posts.at(-1)!.body, /Day 1 of 7.*No observations/);
  applyOrder(s, { type: 'undo', id: first.id }, tomorrow, market);
  assert.equal(visible().length, 3);
  assert.equal(queued().length, 2);
  const remaining = visible().length + queued().length;
  for (let i = 0; i < remaining; i++) {
    applyOrder(
      s,
      { type: 'decline', id: visible()[0].id, reason: 'timing', note: 'Revisit next week.' },
      ctx,
      market,
    );
  }
  assert.equal(visible().length, 0);
  assert.equal(refreshOrders(s, market, ctx), false);
  assert.equal(refreshOrders(s, { ...market, asOf: '2026-07-01' }, tomorrow), true);
  const keep = visible()[0];
  applyOrder(s, { type: 'comment', id: keep.id, post: { body: 'Waiting for a count.' } }, tomorrow, market);
  refreshOrders(s, { ...market, asOf: '2026-07-02' }, tomorrow);
  assert.ok(visible().includes(keep));
  assert.equal(visible().length, 3);
});
test('Project Mgt moves an item with evidence and records a project lead decision without fabricating votes', () => {
  const s = seedQ(true, ctx),
    p = s.projects[0],
    n = p.nodes.find((x) => x.id === 'handoff')!;
  const target = { project: p.id, node: n.id };
  applyQ(
    s,
    {
      type: 'discuss',
      ...target,
      post: {
        body: '@SI The receiving gate opened at eight.',
        file: { name: 'hours.csv', text: 'day,hours\nMon,8' },
      },
    },
    { ...ctx, actor: 'Jordan Bell' },
  );
  const ref = n.posts[0];
  applyQ(s, { type: 'pin', ...target, post: ref.id }, { ...ctx, actor: 'Noor Patel' });
  const fields = {
    type: 'edit',
    ...target,
    title: n.title,
    goal: n.goal,
    members: n.members,
    lead: n.lead,
    blocked: n.blocked,
    due: n.due,
  } as const;
  assert.throws(() => applyQ(s, { ...fields, parent: n.id }, ctx), /unlocked parent/);
  applyQ(s, { ...fields, parent: 'budget' }, ctx);
  assert.equal(n.parentId, 'budget');
  assert.equal(official(n)!.no, 1);
  assert.equal(n.posts[0].file?.name, 'hours.csv');
  const approval = {
    type: 'resolve',
    ...target,
    reason: 'Logistics verified the receiving hours.',
    evidence: ref.id,
  } as const;
  assert.throws(() => applyQ(s, approval, { ...ctx, actor: 'Jordan Bell' }), /project lead/);
  assert.throws(
    () => applyQ(s, { ...approval, evidence: n.posts.find((x) => x.author === 'SI')!.id }, ctx),
    /original team/,
  );
  applyQ(s, approval, ctx);
  assert.equal(n.votes.length, 0);
  assert.equal(n.blocked, '');
  assert.equal(n.status, 'passed');
  const d = knowledge(s, 'Logistics').find((x) => x.source === 'Decision')!;
  assert.match(d.body, /Jordan Bell.*receiving gate/);
  assert.ok(!knowledge(s, 'hours.csv').every((x) => x.source === 'Decision'));
  assert.throws(() => applyQ(s, { type: 'open', ...target }, ctx), /locked/);
});
