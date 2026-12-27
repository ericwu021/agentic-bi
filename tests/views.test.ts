import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reportIds } from '../src/lib/catalog';
import { sample } from '../src/lib/data/sample';
import { parseCsv, describe } from '../src/lib/data/load';
import { readStores, readCampaigns, readStock, workflowInputs } from '../src/lib/operations/adapters';
import { fieldData } from '../src/lib/operations/field';
import { marketData, describeCostRatioRow, keywordSeries } from '../src/lib/operations/o2o';
import { ideas } from '../src/lib/operations/orders';
import { recordKey, prepare, type Inputs } from '../src/lib/operations/engine';
import {
  allItems,
  detailReport,
  reportView,
  channelTotals,
  traceTotals,
  voiceScore,
  productivity,
  excerpts,
} from '../src/lib/operations/reportViews';
import { total } from '../src/lib/operations/common';
const rows = sample();
const asOf = '2026-06-30';
const source: Inputs = { sample: true, reports: [...reportIds], rows, asOf, version: '20260630aaaa' };
const example = (name: string) => readFileSync('examples/' + name + '.csv', 'utf8');

test('store productivity fixes the eligible location denominator and limits stockouts to a single item', () => {
  const data = reportView('stores', source);
  assert.equal(data.id, 'stores');
  const entire = productivity(data.stores, allItems, data);
  const tag = data.stores.filter((s) => s.tag === 'Neighborhood');
  assert.equal(entire.stores, 8);
  assert.equal(entire.stockout, null);
  const p = productivity(tag, { brand: 'Packs', product: 'Daypack' }, data);
  assert.equal(p.stores, tag.length);
  assert.equal(p.perStore, p.daily! / tag.length);
  const out = total(tag, (s) => s.lines.find((l) => l.product === 'Daypack')!.out!);
  assert.equal(p.stockout, out / (tag.length * data.days));
  const restricted = reportView('stores', { ...source, reports: ['stores'] });
  assert.equal(restricted.id, 'stores');
  assert.ok(restricted.stores.every((s) => s.lines.every((l) => l.listed === null && l.out === null)));
  assert.equal('rep' in restricted.stores[0], false);
  assert.throws(() => reportView('stores', { ...source, reports: ['business'] }), /unavailable/);
  assert.throws(
    () => detailReport(new URL('http://localhost/api/views?report=trace&report=social')),
    /Unknown/,
  );
});
test('flow cohorts reconcile, stores are distinct, and stock access follows delivery access', () => {
  const data = reportView('trace', source);
  assert.equal(data.id, 'trace');
  const total = traceTotals(data.rows);
  assert.equal(total.shipped, total.received + total.unreceived);
  assert.equal(total.received, total.scanned + total.unscanned);
  assert.equal(total.receivers, 8);
  assert.equal(total.sellers, 8);
  assert.equal(data.stock.length, 48);
  const limited = reportView('trace', { ...source, reports: ['trace'] });
  assert.equal(limited.id, 'trace');
  assert.deepEqual(limited.stock, []);
});
test('channel price, volume and first sales reconcile to the cent, including a new segment', () => {
  const data = reportView('omni', source);
  assert.equal(data.id, 'omni');
  const t = channelTotals(data.rows);
  assert.equal(t.change, 153987.7);
  assert.equal(t.revenue, 967947.42);
  assert.equal(Math.round((t.entry + t.price + t.volume) * 100), 15398770);
  const fresh = reportView('omni', {
    ...source,
    rows: rows.filter((r) => r.day >= data.from || r.product !== 'Flask'),
  });
  assert.equal(fresh.id, 'omni');
  const input = channelTotals(fresh.rows);
  assert.ok(input.entry > 0);
  assert.equal(
    Math.round((input.entry + input.price + input.volume) * 100),
    Math.round(input.change * 100),
  );
});
test('voice examples reconcile to platform counts and never appear for external data', () => {
  const data = reportView('social', source);
  assert.equal(data.id, 'social');
  const selected = data.rows.filter((r) => r.channel === 'Delivery' && r.brand === 'Packs');
  const a = voiceScore(selected);
  assert.equal(a.n, 1469);
  assert.equal(
    total(excerpts(selected, '', 'neg'), (r) => r.count),
    a.negatives,
  );
  assert.equal(
    total(excerpts(selected, '', 'pos'), (r) => r.count),
    a.positives,
  );
  assert.equal(a.positive, a.positives / a.n);
  const custom = reportView('social', { ...source, sample: false });
  assert.equal(custom.id, 'social');
  assert.deepEqual(excerpts(custom.rows, '', 'pos'), []);
});
test('validated supplemental files reproduce real local paths and reject inconsistent facts', async () => {
  const facts = parseCsv(example('operations'));
  const info = describe(facts, 'Local CSV');
  const stores = readStores(example('store-roster'), facts);
  const campaigns = readCampaigns(example('investment'), facts);
  const inventory = readStock(example('stock'), facts, info.asOf);
  const extra = { stores, campaigns, inventory };
  const daily = fieldData(facts, info.asOf, false, extra);
  assert.equal(daily.stores[0].rep, 'Riley West');
  const market = marketData(facts, info.asOf, false, extra);
  const terms = keywordSeries(market.days);
  assert.equal(terms.length, 2);
  assert.equal(terms[0].points.length, 14);
  const metrics = describeCostRatioRow(market.days);
  assert.equal(metrics.investment, 112);
  assert.equal(metrics.parts[0].spend, 112);
  assert.ok(ideas(market, 'Packs').some((i) => i.issue === 'Stockout'));
  assert.throws(
    () => readStores(example('store-roster').split('\n').slice(0, 2).join('\n'), facts),
    /missing/,
  );
  assert.throws(
    () => readCampaigns(example('investment').replace(',5.00,', ',5.01,'), facts),
    /match Delivery/,
  );
  assert.throws(() => readCampaigns(example('investment').replace(',150,7,', ',2,7,'), facts), /clicks/);
  assert.throws(
    () => readStock(example('stock').replace('Daypack,0', 'Daypack,10'), facts, info.asOf),
    /conflicts/,
  );
  const before = { ...process.env };
  try {
    Object.assign(process.env, {
      BI_STORE_FILE: 'examples/store-roster.csv',
      BI_CAMPAIGN_FILE: 'examples/investment.csv',
      BI_INVENTORY_FILE: 'examples/stock.csv',
      BI_WORKSPACE_ID: 'store-test',
    });
    const d = await workflowInputs({ ...info, facts }, info.available, 'delivery');
    assert.deepEqual(prepare('delivery', d), market);
    assert.equal(d.extra?.stores, undefined);
    assert.equal(recordKey('delivery', d), recordKey('delivery', { ...d, version: 'new' }));
    assert.notEqual(recordKey('q', d), recordKey('q', { ...d, reports: ['stores'] }));
    assert.notEqual(recordKey('delivery', d), recordKey('delivery', { ...d, workspace: 'other' }));
    const seeded = await workflowInputs(
      { ...info, facts, source: 'Synthetic data' },
      info.available,
      'delivery',
    );
    assert.ok(!seeded.extra && !seeded.workspace);
  } finally {
    for (const k of ['BI_STORE_FILE', 'BI_CAMPAIGN_FILE', 'BI_INVENTORY_FILE', 'BI_WORKSPACE_ID'])
      if (before[k] === undefined) delete process.env[k];
      else process.env[k] = before[k];
  }
});
