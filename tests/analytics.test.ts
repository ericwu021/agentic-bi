import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import {
  snapshot,
  closeSnapshot,
  openSnapshot,
  retire,
  withSnapshotConnection,
} from '../src/lib/data/duckSnapshotStore';
import { readBoard } from '../src/lib/data/board';
import { describe, parseCsv, selectedReports } from '../src/lib/data/load';
import { reportIds, reportIdFromPath, reports, change, shift, type Scope } from '../src/lib/catalog';
import { compareSeries, dailyPoints } from '../src/lib/analysis/kpiSparkShared';
import { buildDrillRows } from '../src/lib/analysis/productDrillTree';
import { createRegistry, explainGrowth } from '../src/lib/tools/registry';
import { buildMcpBridge } from '../src/lib/tools/adHocMcpBridge';
import { fitToolResult } from '../src/lib/tools/toolResultFit';
import { queryWorkbook } from '../src/lib/knowledge/adHocWorkbookQuery';
import { runAdHocAgent } from '../src/lib/agent/adHocAgentRun';
import { decomposeSalesDeltaByQuantity } from '../src/lib/analysis/growth';
import { difference, dollars } from '../src/lib/analysis/money';
import { rankStores } from '../src/lib/data/replenish';
import { readScope } from '../src/lib/scope';
after(closeSnapshot);
const scope: Scope = { report: 'business', days: 28, filters: {} };
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.00001, `${a} != ${b}`);
test('README analysis reconciles with the category breakdown and the growth bridge', async () => {
  const b = await readBoard(await snapshot(), scope);
  assert.equal(b.current.revenue, 967947.42);
  assert.equal(b.previous.revenue, 813959.72);
  assert.equal(b.current.orders, 10863);
  assert.equal(b.current.units, 12542);
  assert.equal(b.count, 2688);
  near(b.current.ticket!, b.current.revenue! / b.current.orders!);
  const split = explainGrowth(b);
  assert.equal(split.previousRevenue, 813959.72);
  assert.equal(split.currentRevenue, 967947.42);
  assert.equal(split.change, 153987.7);
  assert.equal(split.volumeContribution, 154330.41);
  assert.equal(split.priceContribution, -342.71);
  assert.equal(split.contributions[0].delta, 127139.02);
  near(split.change, split.volumeContribution + split.priceContribution);
  near(
    split.change,
    split.contributions.reduce((sum, g) => sum + g.delta, 0),
  );
  assert.equal(split.contributions[0].name, 'Packs');
  assert.equal((split.contributions[0].netShare! * 100).toFixed(1), '82.6');
  assert.equal(change('revenue', b)?.toFixed(1), '18.9');
  assert.equal(b.window.previousTo, shift(b.window.from, -1));
});
test('growth reconciles to cents for a half-cent unit price, declining volume and unchanged revenue', () => {
  for (const [currentUnits, expected] of [
    [3, 0.01],
    [1, -0.01],
    [2, 0],
  ] as const) {
    const result = decomposeSalesDeltaByQuantity(0.01, 0.01, currentUnits, 2);
    assert.equal(result.volumeContribution, expected);
    assert.equal(result.priceContribution + result.volumeContribution, 0);
  }
  assert.equal(difference(0.1, 0.3), -0.2);
  assert.equal(difference(114.32, 114.32), 0);
  assert.throws(() => dollars(Number.MAX_SAFE_INTEGER + 1), /cent precision/);
});
test('all seven reports reconcile with tools in all three time windows', async () => {
  const s = await snapshot();
  for (const report of reportIds)
    for (const days of [7, 14, 28] as const) {
      const b = await readBoard(s, { report, days, filters: {} });
      const tool = buildMcpBridge(createRegistry(s, [report]));
      const e = await tool.call('summarize_' + report, { days });
      assert.deepEqual(e.output.current, b.current);
      assert.deepEqual(e.output.previous, b.previous);
      assert.equal(b.series.length, days);
      assert.equal(b.series[0].day, b.window.from);
      for (const k of reports[report].keys) assert.ok(Number.isFinite(b.current[k]));
      const answer = await runAdHocAgent(s, {
        scope: b.scope,
        mode: 'local',
        question: reports[report].question,
      });
      assert.equal(answer.status, 'answered');
      assert.equal(answer.evidence.length, 2, report);
    }
});
test('filters recompute ratios from totals and cannot change the delivery channel', async () => {
  const s = await snapshot();
  const b = await readBoard(s, { report: 'delivery', days: 14, filters: { region: 'North' } });
  near(b.current.costRatio!, b.current.spend! / b.current.revenue!);
  assert.equal(b.breakdown.region.length, 1);
  assert.equal(b.breakdown.channel[0].key, 'Delivery');
  assert.throws(() => readBoard(s, { ...scope, report: 'delivery', filters: { channel: 'Direct' } }));
  assert.throws(() => readBoard(s, { ...scope, filters: { region: 'Unknown' } }));
  const stores = await rankStores(s, { ...scope, report: 'replenish', filters: { region: 'East' } });
  assert.ok(stores.length && stores.every((x) => x.region === 'East'));
  assert.ok(stores.every((r, i) => !i || r.score <= stores[i - 1].score));
});
test('window alignment preserves zeroes and gaps', () => {
  const points = dailyPoints(
    new Map([
      ['2026-01-01', 0],
      ['2026-01-04', 4],
    ]),
    '2026-01-03',
  );
  const result = compareSeries({
    points,
    prevPoints: [{ x: '2026-01-03', y: 77 }],
    xKind: 'day',
    hint: '',
  });
  assert.deepEqual(
    result.map((r) => [r.cur, r.prev]),
    [
      [0, null],
      [null, 77],
    ],
  );
  assert.equal(change('share', { current: { share: 0.25 }, previous: { share: 0 } }), 25);
  assert.equal(change('units', { current: { units: 8 }, previous: { units: 0 } }), null);
});
test('drill tree keeps a parent open and sibling leaves within reach', () => {
  const rows = buildDrillRows<string, 'region' | 'location'>({
    levels: ['region', 'location'],
    focus: [
      { level: 'region', key: 'North' },
      { level: 'location', key: 'B' },
    ],
    expanded: new Set(),
    topRows: [],
    topLevel: 'region',
    keyOf: (r) => r,
    sort: (r) => r,
    childrenOf: (level) => ({
      rows: level === 'region' ? ['North', 'South'] : ['A', 'B'],
      error: null,
      loading: false,
    }),
  });
  assert.deepEqual(
    rows.map((r) => r.key),
    ['North', 'A', 'B'],
  );
  assert.equal(rows[0].forced, true);
  assert.equal(rows[2].selected, true);
});
const header = 'day,region,location,category,product,channel,revenue,orders,units';
const csv = [
  header,
  ...Array.from({ length: 14 }, (_, i) =>
    [shift('2026-01-01', i), 'East', "O'Neil", 'Accessories', 'Flask', 'Direct', i * 10, i, i].join(','),
  ),
].join('\n');
test('a minimal adapter hides unsupported reports, binds values and retires after in-flight work', async () => {
  const rows = parseCsv(csv);
  const info = describe(rows, 'Local CSV');
  assert.deepEqual(info.available, ['business']);
  assert.deepEqual(info.days, [7]);
  const s = await openSnapshot({ ...info, rows });
  const b = await readBoard(s, { report: 'business', days: 7, filters: { location: "O'Neil" } });
  assert.equal(b.current.revenue, 700);
  assert.equal(b.previous.revenue, 210);
  assert.throws(() => readBoard(s, scope));
  await withSnapshotConnection(s, async (con) => {
    retire(s);
    assert.equal(s.connections.length, 2);
    await con.run('SELECT 1');
  });
  assert.equal(s.connections.length, 0);
});
test('reject duplicate grain, invalid dates and malformed amounts', () => {
  assert.throws(() => parseCsv(csv + '\n' + csv.split('\n')[1]));
  assert.throws(() => parseCsv(csv.replace('2026-01-01', '2026-02-30')));
  assert.throws(() => parseCsv(csv.replace(',0,0,0', ',bad,0,0')));
  assert.throws(() => describe(parseCsv(csv.split('\n').slice(1).join('\n')), 'test'));
  assert.throws(() => parseCsv(csv.replace('region', 'unknown')));
});
test('only configured names and a single copy of each filter are accepted', () => {
  assert.deepEqual(selectedReports('social,omni', ['business', 'omni']), ['omni']);
  assert.throws(() => selectedReports('unknown', ['business']));
  assert.equal(reportIdFromPath('/Omni'), 'omni');
  assert.equal(reportIdFromPath('/unknown'), null);
  assert.throws(() => readScope(new URL('http://localhost/?report=omni&days=7&days=28')));
});
test('workbook keyword counts include off-page matches and avoid double counting', () => {
  const sheet = {
    name: 'Feedback',
    columns: 2,
    rows: [
      ['item', 'text'],
      ['flask', 'blue blue'],
      ['other', 'green'],
      ['blue', 'grey'],
    ].map((cells, i) => ({ rowNo: i + 1, cells })),
  };
  const result = queryWorkbook([sheet], {
    countKeywords: ['blue|green'],
    matchColumns: ['text'],
    rowCount: 1,
    maxChars: 8000,
  });
  assert.match(JSON.stringify(result.keywordCounts), /"hits":2/);
  assert.match(JSON.stringify(result.data), /"returnedRows":1/);
});
test('structure-aware truncation preserves totals, ordering and the character limit', () => {
  const text = JSON.stringify({
    total: 77,
    rows: Array.from({ length: 77 }, (_, i) => ({ i, values: 'long text'.repeat(12) })),
  });
  const out = fitToolResult(text, { max: 1000 });
  const parsed = JSON.parse(out);
  assert.equal(parsed.total, 77);
  assert.equal(parsed.rows[0].i, 0);
  assert.ok(parsed.rows.length < 77 && parsed.rows.length > 0);
  assert.ok(parsed.truncation.length);
  assert.ok(out.length <= 1000);
  assert.ok(fitToolResult('foo'.repeat(700), { max: 120 }).length <= 120);
});
