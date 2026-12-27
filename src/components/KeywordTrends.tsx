import { useEffect, useRef, useMemo, useState } from 'react';
import { ArrowRight, ChevronRight, Download, Expand, Search } from 'lucide-react';
import { dateLabel, monthLabel, money, pct, num } from '@/lib/operations/common';
import {
  keywordSeries,
  type KeywordPoint,
  type Keyword,
  type MarketDay,
  type Channel,
} from '@/lib/operations/o2o';
import { Dialog, Pages, SortHead, Stats, downloadText, sortRows } from './Operations';

type Trace = 'popularity' | 'spend' | 'costRatio';
const colors = { popularity: '#3563ef', spend: '#7589a8', costRatio: '#8555d5' };
const labels = { popularity: 'Search popularity', spend: 'Investment', costRatio: 'Attributed cost ratio' };
const valueLabel = (k: Trace, v: number | null) =>
  k === 'popularity' ? num(v) : k === 'spend' ? money(v, 2) : pct(v);
export const period = (d: string) => (d.length === 7 ? monthLabel(d) : dateLabel(d));
export function SeriesChart({
  points,
  mode,
  small = false,
  ratioLabel,
}: {
  points: KeywordPoint[];
  mode: 'popularity' | 'cost';
  small?: boolean;
  ratioLabel?: string;
}) {
  const [cursor, select] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const [frame, resize] = useState(730);
  useEffect(() => {
    const element = ref.current;
    if (!element || small) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) resize(Math.min(730, Math.max(280, entry.contentRect.width)));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [small]);
  const compact = frame < 510;
  const width = small ? 114 : frame,
    height = small ? 31 : 232;
  const x0 = small ? 3 : 62,
    x1 = small ? 111 : mode === 'cost' ? width - (compact ? 49 : 70) : width - 28,
    y0 = small ? 4 : 19,
    y1 = small ? 28 : 192;
  const keys: Trace[] = mode === 'popularity' ? ['popularity'] : ['spend', 'costRatio'];
  const x = (i: number) =>
    points.length === 1 ? (x0 + x1) / 2 : x0 + (i * (x1 - x0)) / (points.length - 1);
  const lines = keys.map((key) => {
    const values = points.map((p) => p[key]).filter((v): v is number => v != null);
    const max = Math.max(...values, 0.0001),
      min = Math.min(...values, max);
    const high = max * 1.08,
      low = small ? Math.max(0, min - (max - min) * 0.16) : 0;
    const y = (n: number) => y1 - ((n - low) * (y1 - y0)) / (high - low || 1);
    const path = points
      .map((p, i) => {
        const v = p[key];
        return v == null
          ? ''
          : (i > 0 && points[i - 1][key] != null ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1);
      })
      .join(' ');
    return { key, path, y, high };
  });
  if (!points.length) return <div className="op-empty">No observations</div>;
  const i = Math.min(cursor ?? points.length - 1, points.length - 1);
  const step = Math.max(1, Math.ceil((points.length - 1) / (compact ? 3 : 6)));
  return (
    <div ref={ref} className={small ? 'mini-chart' : 'detail-chart'}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        aria-hidden="true"
        onPointerMove={
          small
            ? undefined
            : (e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = ((e.clientX - rect.left) / rect.width) * width;
                select(
                  Math.max(
                    0,
                    Math.min(points.length - 1, Math.round(((x - x0) * (points.length - 1)) / (x1 - x0))),
                  ),
                );
              }
        }
      >
        {!small &&
          [0, 1, 2, 3, 4].map((n) => (
            <g key={n}>
              <line
                x1={x0}
                y1={y1 - (n / 4) * (y1 - y0)}
                x2={x1}
                y2={y1 - (n / 4) * (y1 - y0)}
                stroke="#dae2f2"
                strokeDasharray="4 4"
              />
              {lines.map(({ key, high }, j) => (
                <text
                  key={key}
                  x={j ? x1 + 10 : x0 - 10}
                  y={y1 - (n / 4) * (y1 - y0) + 4}
                  textAnchor={j ? 'start' : 'end'}
                  fontSize="11"
                  fill={colors[key]}
                >
                  {key === 'spend'
                    ? money((high * n) / 4)
                    : key === 'costRatio'
                      ? pct((high * n) / 4, 0)
                      : num(Math.round((high * n) / 4))}
                </text>
              ))}
            </g>
          ))}
        {!small &&
          points.map((p, j) =>
            j === points.length - 1 ||
            (j % step === 0 && j <= points.length - 1 - Math.max(1, step * 0.65)) ? (
              <text key={p.date} x={x(j)} y="217" textAnchor="middle" fontSize="11" fill="#62718b">
                {compact && p.date.length === 7 ? period(p.date).slice(0, 3) : period(p.date)}
              </text>
            ) : null,
          )}
        {!small && <line x1={x(i)} x2={x(i)} y1={y0} y2={y1} stroke="#c7cfe1" />}
        {lines.map(({ key, path, y }) => (
          <g key={key}>
            <path
              d={path}
              stroke={colors[key]}
              fill="none"
              strokeWidth={small ? 1.5 : 2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {points.map((p, j) => {
              const v = p[key];
              if (v == null) return null;
              const isolated = points[j - 1]?.[key] == null && points[j + 1]?.[key] == null;
              if (!isolated && j !== i && (small || points.length > 10)) return null;
              return (
                <circle
                  key={j}
                  cx={x(j)}
                  cy={y(v)}
                  r={small ? 1.8 : j === i ? 4.5 : 3}
                  fill={colors[key]}
                  stroke="white"
                  strokeWidth={small ? 0 : 1.2}
                />
              );
            })}
          </g>
        ))}
      </svg>
      {!small && (
        <>
          <div className="chart-caption">
            <strong>{period(points[i].date)}</strong>
            {keys.map((k) => (
              <span key={k}>
                <i style={{ background: colors[k] }} />
                {k === 'costRatio' && ratioLabel ? ratioLabel : labels[k]}{' '}
                <b>{valueLabel(k, points[i][k])}</b>
              </span>
            ))}
          </div>
          <input
            type="range"
            aria-label="Inspect trend period"
            min={0}
            max={points.length - 1}
            value={i}
            aria-valuetext={period(points[i].date)}
            onChange={(e) => select(Number(e.target.value))}
          />
        </>
      )}
    </div>
  );
}
export function KeywordView({
  item,
  mode,
  close,
  propose,
  channel = 'Search',
}: {
  channel?: Channel;
  item: Keyword;
  mode: 'cost' | 'popularity';
  close: () => void;
  propose?: (k: Keyword) => void;
}) {
  const [trace, setTrace] = useState(mode);
  return (
    <Dialog wide title={item.name} close={close}>
      <div className="stack">
        <div className="op-head">
          <div className="op-detail">
            {item.brand} · {item.product} · {item.points[0].date.length === 7 ? 'Monthly' : 'Daily'}
          </div>
          {channel === 'Search' && (
            <div className="op-subnav">
              <button aria-pressed={trace === 'popularity'} onClick={() => setTrace('popularity')}>
                Popularity
              </button>
              <button aria-pressed={trace === 'cost'} onClick={() => setTrace('cost')}>
                Investment + ratio
              </button>
            </div>
          )}
        </div>
        <Stats
          items={[
            ['Investment', money(item.spend, 2)],
            ['Attributed sales', money(item.attributed, 2)],
            ['Cost ratio', pct(item.costRatio)],
            ['Return on spend', item.roi == null ? '—' : item.roi.toFixed(2) + '×'],
          ]}
        />
        <div className="op-scroll">
          <SeriesChart points={item.points} mode={trace} />
        </div>
        <p className="op-help">
          Cost ratio uses investment divided by 24-hour attributed sales. Period ratios use totals. A break
          in the line means no spend or no attributed sale.
        </p>
        <details className="op-disclosure">
          <summary>
            <ChevronRight size={14} /> View data · {item.points.length} periods
          </summary>
          <div className="op-scroll">
            <table>
              <thead>
                <tr>
                  <th>Period</th>
                  {channel === 'Search' && <th>Popularity</th>}
                  <th>Investment</th>
                  <th>Attributed sales</th>
                  <th>Cost ratio</th>
                </tr>
              </thead>
              <tbody>
                {item.points.map((p) => (
                  <tr key={p.date}>
                    <td>{period(p.date)}</td>
                    {channel === 'Search' && <td>{num(p.popularity)}</td>}
                    <td>{money(p.spend, 2)}</td>
                    <td>{money(p.attributed, 2)}</td>
                    <td>{pct(p.costRatio)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
        <div className="modal-footer">
          <button
            className="op-link"
            style={{ marginRight: 'auto' }}
            onClick={() =>
              downloadText(channel.toLowerCase() + '-trend.json', JSON.stringify(item, null, 2))
            }
          >
            <Download size={14} />
            Export data
          </button>
          <button className="op-btn" onClick={close}>
            Close
          </button>
          {propose && (
            <button className="primary" onClick={() => propose(item)}>
              Review in work orders <ArrowRight size={14} />
            </button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
const cols = [
  ['spend', 'Investment'],
  ['attributed', 'Attributed sales'],
  ['costRatio', 'Cost ratio'],
  ['impressions', 'Impressions'],
  ['clicks', 'Clicks'],
  ['ctr', 'CTR'],
  ['cpc', 'CPC'],
  ['cpm', 'CPM'],
  ['roi', 'ROAS'],
];
export function KeywordTrends({
  rows,
  channel = 'Search',
  compact = false,
  expand,
  propose,
}: {
  rows: MarketDay[];
  channel?: Channel;
  compact?: boolean;
  expand?: () => void;
  propose?: (item: Keyword) => void;
}) {
  const [sort, setSort] = useState<[string, boolean]>([
    channel === 'Search' ? 'popularity' : 'spend',
    true,
  ]);
  const [term, setTerm] = useState(''),
    [page, setPage] = useState(0);
  const [focus, select] = useState<{ item: Keyword; mode: 'cost' | 'popularity' }>();
  const groups = useMemo(() => keywordSeries(rows, channel), [rows, channel]);
  const list = sortRows(
    groups.filter((k) => k.name.toLowerCase().includes(term.trim().toLowerCase())),
    sort,
  );
  const ranked = channel === 'Search',
    cap = compact ? 5 : 10;
  const title = ranked
    ? 'Top search terms'
    : channel === 'Recommendations'
      ? 'Recommendation plans'
      : 'Campaign subsidies';
  const label = ranked ? 'Keyword' : channel === 'Recommendations' ? 'Plan' : 'Campaign';
  const visibleCols = cols.filter(
    ([key]) =>
      (!compact || ['spend', 'costRatio', 'attributed', 'roi'].includes(key)) &&
      (channel !== 'Campaigns' || ['spend', 'costRatio', 'attributed'].includes(key)),
  );
  const [details, setDetails] = useState(false);
  const clickSort = (s: [string, boolean]) => {
    setPage(0);
    setSort(s);
  };
  const h = (field: string, label: string) => (
    <SortHead field={field} key={field} label={label} sort={sort} onSort={clickSort} />
  );
  if (!groups.length)
    return (
      <div className="panel op-empty">
        There is no {channel.toLowerCase()} attribution for this selection.
      </div>
    );
  return (
    <section className="panel">
      <div className="op-head">
        <div className="op-title">
          <h2>{title}</h2>
          <span className="op-detail">
            {groups[0].points[0].date.length === 7 ? 'Monthly' : 'Daily'} · {list.length}{' '}
            {ranked ? 'terms' : 'records'} · Select a trend to inspect it.
          </span>
        </div>
        {ranked && (
          <div className="op-subnav term-ranks" role="group" aria-label="Rank keywords">
            <button aria-pressed={sort[0] === 'popularity'} onClick={() => clickSort(['popularity', true])}>
              Top popularity
            </button>
            <button aria-pressed={sort[0] === 'spend'} onClick={() => clickSort(['spend', true])}>
              Top investment
            </button>
          </div>
        )}
        {expand && (
          <button className="op-link" onClick={expand}>
            All keywords <ArrowRight size={14} />
          </button>
        )}
        {!compact && ranked && (
          <span className="op-line">
            <Search size={14} />
            <input
              type="search"
              placeholder="Find a keyword"
              aria-label="Find a keyword"
              value={term}
              onChange={(e) => {
                setTerm(e.target.value);
                setPage(0);
              }}
            />
          </span>
        )}
      </div>
      <div className="term-tools">
        <label>
          Sort
          <select
            aria-label={'Sort by ' + label.toLowerCase() + ' metric'}
            value={sort[0]}
            onChange={(e) => clickSort([e.target.value, true])}
          >
            <option value="name">{label}</option>
            {ranked && <option value="popularity">Popularity</option>}
            {visibleCols.map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <button
          className="op-btn"
          aria-label={sort[1] ? 'Descending, switch to ascending' : 'Ascending, switch to descending'}
          onClick={() => clickSort([sort[0], !sort[1]])}
        >
          {sort[1] ? '↓' : '↑'}
        </button>
        {!compact && channel !== 'Campaigns' && (
          <button className="op-link" aria-pressed={details} onClick={() => setDetails(!details)}>
            {details ? 'Fewer metrics' : 'More metrics'}
          </button>
        )}
      </div>
      <div className="op-scroll term-scroll">
        <table
          aria-label={title}
          className={
            'keyword-table' +
            (ranked ? ' ranked' : '') +
            (details || compact ? ' all-metrics' : '') +
            (compact ? ' short-list' : '')
          }
        >
          <thead>
            <tr>
              {h('name', label)}
              {ranked && (
                <>
                  {h('popularity', 'Popularity')}
                  <th>Popularity trend</th>
                </>
              )}
              <th>Investment + ratio</th>
              {visibleCols.map(([key, name]) => h(key, name))}
            </tr>
          </thead>
          <tbody>
            {list.slice(page * cap, (page + 1) * cap).map((k, i) => (
              <tr key={JSON.stringify([k.brand, k.name])}>
                <td>
                  <button className="op-link" onClick={() => select({ item: k, mode: 'cost' })}>
                    <span className="row-no">{i + 1 + page * cap}</span>
                    {k.name}
                  </button>
                  <small>
                    {k.brand} · {k.product}
                  </small>
                </td>
                {ranked && (
                  <>
                    <td className="term-rank" data-label="Popularity">
                      {num(k.popularity)}
                    </td>
                    <td className="term-line" data-label="Popularity trend">
                      <button
                        aria-label={'Popularity trend for ' + k.name}
                        className="trend-open"
                        onClick={() => select({ item: k, mode: 'popularity' })}
                      >
                        <SeriesChart points={k.points} small mode="popularity" />
                        <Expand size={12} />
                      </button>
                    </td>
                  </>
                )}
                <td className="term-line" data-label="Investment + ratio">
                  <button
                    aria-label={'Investment trend for ' + k.name}
                    className="trend-open"
                    onClick={() => select({ item: k, mode: 'cost' })}
                  >
                    <SeriesChart points={k.points} small mode="cost" />
                    <Expand size={12} />
                  </button>
                </td>
                <td data-label="Investment">{money(k.spend, 2)}</td>
                <td data-label="Attributed sales">{money(k.attributed, 2)}</td>
                <td data-label="Cost ratio">
                  <strong className="ratio-number">{pct(k.costRatio)}</strong>
                </td>
                {!compact && channel !== 'Campaigns' && (
                  <>
                    <td data-label="Impressions" className="term-extra">
                      {num(k.impressions)}
                    </td>
                    <td data-label="Clicks" className="term-extra">
                      {num(k.clicks)}
                    </td>
                    <td data-label="CTR" className="term-extra">
                      {pct(k.ctr, 2)}
                    </td>
                    <td data-label="CPC" className="term-extra">
                      {money(k.cpc, 2)}
                    </td>
                    <td data-label="CPM" className="term-extra">
                      {money(k.cpm, 2)}
                    </td>
                  </>
                )}
                {channel !== 'Campaigns' && (
                  <td data-label="ROAS" className="term-extra">
                    {k.roi == null ? '—' : k.roi.toFixed(2) + '×'}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!list.length && (
        <div className="op-empty">
          No terms found.{' '}
          <button className="op-link" onClick={() => setTerm('')}>
            Clear search
          </button>
        </div>
      )}
      {!compact && <Pages length={list.length} page={page} size={cap} change={setPage} />}
      <div className="table-note op-line">
        <span className="swatch" style={{ background: colors.spend }} />
        Investment <span className="swatch" style={{ background: colors.costRatio }} />
        Cost ratio · spend ÷ attributed sales
      </div>
      {focus && (
        <KeywordView
          item={focus.item}
          channel={channel}
          mode={focus.mode}
          close={() => select(undefined)}
          propose={ranked ? propose : undefined}
        />
      )}
    </section>
  );
}
