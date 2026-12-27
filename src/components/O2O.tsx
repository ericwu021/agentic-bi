import { useMemo, useState } from 'react';
import { ArrowRight, ClipboardCheck, Download, Sparkles } from 'lucide-react';
import { group, isoMonth, money, monthLabel, only, pct, ratio } from '@/lib/operations/common';
import {
  actionReview,
  allProducts,
  describeCostRatioRow,
  keywordSeries,
  selectMarket,
  type Keyword,
  type MarketDay,
  type Selection,
} from '@/lib/operations/o2o';
import {
  Alert,
  Filter,
  Opening,
  Stats,
  SortHead,
  downloadText,
  sortRows,
  useArea,
  type ChangeTab,
} from './Operations';
import { KeywordTrends, SeriesChart } from './KeywordTrends';
import { WorkOrders } from './WorkOrders';

type Metrics = ReturnType<typeof describeCostRatioRow>;
const delta = (n: number | null) => (n == null ? '—' : (n > 0 ? '+' : '') + pct(n));
function Totals({ data, sample }: { data: Metrics; sample: boolean }) {
  const gap = data.costRatio == null ? null : 100 * (data.costRatio - 0.07);
  return (
    <Stats
      items={[
        [
          'O2O sales',
          money(data.sales),
          data.yoy == null ? (
            'Selected period'
          ) : (
            <>
              <span className={data.yoy >= 0 ? 'good-text' : 'bad-text'}>{delta(data.yoy)} YoY</span> ·{' '}
              {money(data.prior)} last year
            </>
          ),
        ],
        ['Total investment', money(data.investment), 'All channels'],
        [
          'Blended cost ratio',
          <span className="ratio-number">{pct(data.costRatio, 2)}</span>,
          sample && gap != null
            ? (gap > 0 ? '+' : '') + gap.toFixed(2) + ' pp vs. 7% reference'
            : 'Investment ÷ O2O sales',
        ],
        [
          'Sales per dollar',
          data.investment ? (data.sales / data.investment).toFixed(2) + '×' : '—',
          'O2O sales ÷ investment',
        ],
      ]}
    />
  );
}
function InvestmentPlot({ rows, data, detail }: { rows: MarketDay[]; data: Metrics; detail: () => void }) {
  const daily = only(rows.map((r) => isoMonth(r.day))).length === 1;
  const points = group(rows, (r) => (daily ? r.day : isoMonth(r.day)))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, items]) => {
      const { sales, investment, costRatio } = describeCostRatioRow(items);
      return { date, popularity: 0, attributed: sales, spend: investment, costRatio };
    });
  const parts = data.parts.filter((p) => p.spend > 0);
  return (
    <div className={'market-grid' + (parts.length ? '' : ' single')}>
      <section className="panel">
        <div className="op-head">
          <h2>Investment & cost ratio</h2>
          <span className="op-detail">{daily ? 'Daily' : 'Monthly'} · All channels</span>
        </div>
        <div className="op-scroll">
          <SeriesChart mode="cost" points={points} ratioLabel="Blended cost ratio" />
        </div>
      </section>
      {!!parts.length && (
        <section className="panel">
          <div className="op-head">
            <h2>Investment mix</h2>
            <button className="op-link" onClick={detail}>
              Breakdown <ArrowRight size={14} />
            </button>
          </div>
          <div className="stack mix-rows">
            {parts.map((p) => {
              const share = ratio(p.spend, data.investment);
              return (
                <div className="mix-row" key={p.channel}>
                  <div className="op-head">
                    <strong>{p.channel === 'Campaigns' ? 'Campaign subsidies' : p.channel}</strong>
                    <b>{money(p.spend)}</b>
                  </div>
                  <div className="mix-bar">
                    <span style={{ width: pct(share) }} />
                  </div>
                  <div className="op-head op-detail">
                    <span>{pct(share)} of budget</span>
                    <span>{pct(p.channelRatio)} of sales</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
function CostTable({ data }: { data: Metrics }) {
  if (!data.parts.some((r) => r.spend)) return null;
  return (
    <section className="panel">
      <div className="op-head">
        <div className="op-title">
          <h2>Investment by channel</h2>
          <p className="op-detail">
            Compare each channel against total sales and its own 24-hour attributed sales.
          </p>
        </div>
      </div>
      <div className="op-scroll">
        <table>
          <thead>
            <tr>
              <th>Channel</th>
              <th>Investment</th>
              <th>Budget share</th>
              <th>Cost ÷ O2O sales</th>
              <th>Attributed sales</th>
              <th>Cost ÷ attributed</th>
              <th>ROAS</th>
            </tr>
          </thead>
          <tbody>
            {data.parts.map((p) => (
              <tr key={p.channel}>
                <td>{p.channel}</td>
                <td>{money(p.spend, 2)}</td>
                <td>{pct(ratio(p.spend, data.investment))}</td>
                <td>{pct(p.channelRatio, 2)}</td>
                <td>{money(p.attributed, 2)}</td>
                <td className="ratio-number">{pct(p.costRatio)}</td>
                <td>{p.roi == null ? '—' : p.roi.toFixed(2) + '×'}</td>
              </tr>
            ))}
            <tr className="is-selected">
              <td>Total</td>
              <td>{money(data.investment, 2)}</td>
              <td>{data.investment ? '100%' : '—'}</td>
              <td>{pct(data.costRatio, 2)}</td>
              <td colSpan={3}>Attribution can overlap across channels.</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="table-note">
        The blended ratio uses O2O sales once. Channel ROAS uses attributed sales divided by investment.
      </div>
    </section>
  );
}
function CostBreakdown({ rows, filter }: { rows: MarketDay[]; filter: (s: Partial<Selection>) => void }) {
  const [dimension, setDimension] = useState('Brand');
  const [sort, setSort] = useState<[string, boolean]>(['investment', true]);
  const table = sortRows(
    group(rows, (r) =>
      dimension === 'Brand' ? r.brand : dimension === 'Product' ? r.product : isoMonth(r.day),
    ).map(([name, items]) => ({
      name,
      ...describeCostRatioRow(items),
    })),
    sort,
  );
  const head = (field: string, label: string) => <SortHead {...{ field, label, sort, onSort: setSort }} />;
  const hasAds = rows.some((r) => r.ads.length);
  return (
    <section className="panel">
      <div className="op-head">
        <h2>Cost ratio breakdown</h2>
        <div className="op-subnav" role="group" aria-label="Break down investment">
          {['Brand', 'Product', 'Month'].map((d) => (
            <button
              key={d}
              aria-pressed={d === dimension}
              onClick={() => {
                setDimension(d);
                setSort(d === 'Month' ? ['name', false] : ['investment', true]);
              }}
            >
              {d}
            </button>
          ))}
        </div>
        <button
          className="op-link"
          onClick={() => downloadText('investment.json', JSON.stringify(table, null, 2))}
        >
          <Download size={14} />
          Export
        </button>
      </div>
      <div className="op-scroll">
        <table>
          <thead>
            <tr>
              {head('name', dimension)}
              {head('sales', 'O2O sales')}
              {head('yoy', 'YoY')}
              {head('investment', 'Investment')}
              {head('costRatio', 'Blended ratio')}
              {hasAds && (
                <>
                  <th>Search</th>
                  <th>Recommendations</th>
                  <th>Subsidies</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {table.map((r) => (
              <tr key={r.name}>
                <td>
                  <button
                    className="op-link"
                    onClick={() => {
                      filter(
                        dimension === 'Month'
                          ? { months: [r.name] }
                          : dimension === 'Brand'
                            ? { brand: r.name, product: '' }
                            : { product: r.name },
                      );
                      window.scrollTo({ top: 0 });
                    }}
                  >
                    {dimension === 'Month' ? monthLabel(r.name) : r.name}
                    <ArrowRight size={12} />
                  </button>
                </td>
                <td>{money(r.sales)}</td>
                <td>{delta(r.yoy)}</td>
                <td>{money(r.investment, 2)}</td>
                <td>
                  <strong className="ratio-number">{pct(r.costRatio, 2)}</strong>
                </td>
                {hasAds &&
                  r.parts.map((p) => (
                    <td key={p.channel}>
                      {money(p.spend)}
                      <small>{pct(p.channelRatio, 2)} of sales</small>
                    </td>
                  ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="table-note">Choose a row to filter the report. Ratios use period totals.</p>
    </section>
  );
}
function Review({
  rows,
  propose,
  onTab,
}: {
  rows: MarketDay[];
  propose: (k: Keyword) => void;
  onTab: ChangeTab;
}) {
  const terms = keywordSeries(rows)
    .filter((k) => k.roi != null)
    .sort((a, b) => b.roi! - a.roi!);
  const findings = actionReview(rows);
  return (
    <section className="panel">
      <div className="op-head">
        <div className="op-title">
          <div className="op-line">
            <Sparkles size={17} className="blue" />
            <h2>Performance review</h2>
          </div>
          <p className="op-detail">
            Local rules · The review uses the selected period. Work orders check the latest 30 days.
          </p>
        </div>
        <button
          className="op-btn"
          onClick={() =>
            downloadText(
              'o2o-review.md',
              findings.map((f) => '## ' + f.title + '\n\n' + f.body).join('\n\n'),
            )
          }
        >
          <Download size={14} />
          Export review
        </button>
      </div>
      {findings.map((f, i) => {
        const term = i === 1 ? terms[0] : i === 2 ? terms.at(-1) : undefined;
        return (
          <div key={f.title} className="op-divider panel-pad op-head">
            <div className="op-title">
              <h3>{f.title}</h3>
              <p className="text-block">{f.body}</p>
            </div>
            {term ? (
              <button className="op-btn" onClick={() => propose(term)}>
                Check work orders <ArrowRight size={14} />
              </button>
            ) : i === 0 ? (
              <button className="op-link" onClick={() => onTab('investment')}>
                Inspect costs <ArrowRight size={14} />
              </button>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}
export default function O2O({ tab, onTab, canPlan }: { tab: string; onTab: ChangeTab; canPlan: boolean }) {
  const model = useArea('delivery');
  const [scope, select] = useState<Selection>(() => {
    const q = new URLSearchParams(location.search);
    return { ...allProducts, months: q.getAll('month').filter((m) => /^\d{4}-\d{2}$/.test(m)) };
  });
  const [target, setTarget] = useState<{ brand: string; keyword: string }>();
  const data = model.view?.data;
  const rows = useMemo(() => (data ? selectMarket(data, scope) : []), [data, scope]);
  const result = useMemo(() => describeCostRatioRow(rows), [rows]);
  if (!data) return <Opening model={model} />;
  const update = (s: Partial<Selection>) => {
    if (s.months) {
      const url = new URL(location.href);
      url.searchParams.delete('month');
      for (const month of s.months) url.searchParams.append('month', month);
      history.replaceState(null, '', url.toString());
    }
    select((prev) => ({ ...prev, ...s }));
  };
  const brands = only(data.days.map((r) => r.brand));
  const products = only(
    data.days.filter((r) => !scope.brand || r.brand === scope.brand).map((r) => r.product),
  );
  const months = only(data.days.map((r) => isoMonth(r.day)));
  const range = months.length > 1 && months[0].slice(0, 4) !== months.at(-1)!.slice(0, 4);
  const hasAds = rows.some((r) => r.ads.length);
  const propose = (k: Keyword) => {
    setTarget({ brand: k.brand, keyword: k.name });
    onTab('orders');
  };
  const go = (t: string) => {
    setTarget(undefined);
    onTab(t);
  };
  const detail = () => go('investment');
  const toggle = (m: string) => {
    const list = scope.months.includes(m) ? scope.months.filter((v) => v !== m) : [...scope.months, m];
    update({ months: list.length === months.length ? [] : list });
  };
  if (tab === 'orders')
    return (
      <div className="ops stack">
        <Alert model={model} />
        <WorkOrders
          canPlan={canPlan}
          model={model}
          initialBrand={target?.brand || scope.brand}
          keyword={target?.keyword ?? ''}
          clearKeyword={() => setTarget(undefined)}
        />
      </div>
    );
  return (
    <div className={'ops stack' + (tab === 'keywords' ? ' market-terms' : '')}>
      <Alert model={model} />
      <div className="op-head market-filters">
        <div className="op-filters">
          <Filter
            name="Brand"
            empty="All brands"
            items={brands}
            value={scope.brand}
            change={(brand) => update({ brand, product: '' })}
          />
          <Filter
            name="Product"
            empty="All products"
            items={products}
            value={scope.product}
            change={(product) => update({ product })}
          />
          <div className="op-field">
            <span>{data.sample ? data.asOf.slice(0, 4) + ' · ' : ''}Select one month for daily trends</span>
            <div className="op-subnav" role="group" aria-label="Months">
              <button aria-pressed={!scope.months.length} onClick={() => update({ months: [] })}>
                {data.sample ? 'YTD' : 'All'}
              </button>
              {months.map((m) => (
                <button key={m} aria-pressed={scope.months.includes(m)} onClick={() => toggle(m)}>
                  {range ? monthLabel(m) : monthLabel(m).slice(0, 3)}
                </button>
              ))}
            </div>
          </div>
          <button className="op-link reset-filters" onClick={() => update(allProducts)}>
            Reset
          </button>
        </div>
        <button className="op-btn" onClick={() => go('orders')}>
          <ClipboardCheck size={15} />
          Review orders <ArrowRight size={13} />
        </button>
      </div>
      {!rows.length ? (
        <div className="panel op-empty">No delivery observations for this selection.</div>
      ) : (
        <>
          <Totals data={result} sample={data.sample} />
          {tab === 'dashboard' && (
            <>
              <InvestmentPlot data={result} rows={rows} detail={detail} />
              {hasAds && (
                <KeywordTrends compact rows={rows} expand={() => go('keywords')} propose={propose} />
              )}
              <CostTable data={result} />
            </>
          )}
          {tab === 'keywords' && (
            <KeywordTrends key={JSON.stringify(scope)} rows={rows} propose={propose} />
          )}
          {tab === 'investment' && (
            <>
              <CostTable data={result} />
              <CostBreakdown rows={rows} filter={update} />
              {hasAds && (
                <>
                  <KeywordTrends rows={rows} channel="Recommendations" />
                  <KeywordTrends rows={rows} channel="Campaigns" />
                </>
              )}
            </>
          )}
          {tab === 'review' && <Review rows={rows} propose={propose} onTab={go} />}
        </>
      )}
      <p className="op-detail">
        {data.sample
          ? 'Synthetic delivery, search, recommendation and campaign data. The 7% reference is illustrative.'
          : hasAds
            ? 'Delivery observations and campaign attribution from your CSV files.'
            : 'Delivery rows from your dataset. Campaign attribution uses BI_CAMPAIGN_FILE.'}
      </p>
    </div>
  );
}
