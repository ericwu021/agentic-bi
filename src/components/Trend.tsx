import { useId, useState } from 'react';
import { ChartNoAxesCombined, Table2, TrendingUp, TrendingDown } from 'lucide-react';
import {
  format,
  formatChange,
  change,
  metrics,
  prettyDate,
  reports,
  type Board,
  type Pair,
  type MetricId,
} from '@/lib/catalog';
import { dailyPoints, compareSeries } from '@/lib/analysis/kpiSparkShared';

type XY = { x: number; y: number };
function curve(points: XY[]) {
  if (!points.length) return '';
  let path = `M${points[0].x},${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    const dx = (b.x - a.x) * 0.34;
    path += ` C${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`;
  }
  return path;
}
function segments(ys: Array<number | null>, lo: number, hi: number, w: number, h: number) {
  const result: XY[][] = [];
  let active: XY[] = [];
  ys.forEach((v, i) => {
    if (v == null) {
      active = [];
      return;
    }
    if (!active.length) result.push(active);
    active.push({ x: (w * i) / Math.max(1, ys.length - 1), y: h * (1 - (v - lo) / (hi - lo)) });
  });
  return result;
}
function nice(x: number) {
  if (x <= 0) return 1;
  const base = 10 ** Math.floor(Math.log10(x));
  return ([1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * base >= x) ?? 10) * base;
}
export function Delta({ metric, pair }: { metric: MetricId; pair: Pair }) {
  const value = change(metric, pair);
  const direction = metrics[metric];
  const increase = value != null && value > 0;
  const good = 'lower' in direction && direction.lower ? !increase : increase;
  return (
    <span
      className={
        value == null || Math.abs(value) < 0.05 ? 'delta neutral' : 'delta ' + (good ? 'up' : 'down')
      }
    >
      {value != null &&
        Math.abs(value) >= 0.05 &&
        (increase ? <TrendingUp size={13} /> : <TrendingDown size={13} />)}
      {formatChange(metric, value)}
    </span>
  );
}
export function Kpis({
  board,
  active,
  select,
}: {
  board: Board;
  active: MetricId;
  select: (id: MetricId) => void;
}) {
  return (
    <div className="kpis">
      {reports[board.scope.report].keys.map((id) => {
        const points = board.series.map((p) => p.current[id] ?? null);
        const ys = points.filter((x) => x != null);
        const lo = Math.min(...ys),
          hi = Math.max(...ys);
        const lines = segments(points, lo - 0.01, hi + 0.01, 90, 28);
        return (
          <button
            className="kpi"
            type="button"
            key={id}
            onClick={() => select(id)}
            aria-pressed={id === active}
            title={metrics[id].formula}
          >
            <span className="kpi-label">{metrics[id].label}</span>
            <strong>{format(id, board.current[id])}</strong>
            <span className="kpi-bottom">
              <Delta metric={id} pair={board} />
              <svg
                aria-hidden="true"
                width="76"
                height="26"
                viewBox="0 -2 90 32"
                preserveAspectRatio="none"
              >
                {lines.map((p, i) => (
                  <path
                    key={i}
                    d={curve(p)}
                    fill="none"
                    stroke="currentColor"
                    vectorEffect="non-scaling-stroke"
                    strokeWidth="1.65"
                    strokeLinecap="round"
                  />
                ))}
              </svg>
            </span>
          </button>
        );
      })}
    </div>
  );
}
function dates(b: Board, k: MetricId) {
  function series(side: 'current' | 'previous') {
    const items = new Map<string, number>();
    for (const day of b.series) if (day[side][k] != null) items.set(day.day, day[side][k]!);
    return dailyPoints(items, b.window.to);
  }
  const aligned = compareSeries({
    points: series('current'),
    prevPoints: series('previous'),
    xKind: 'day',
    hint: '',
  });
  const positions = new Map(aligned.map((p) => [p.x, p]));
  return b.series.map(({ day, prior }) => ({
    day,
    prior,
    cur: positions.get(day)?.cur ?? null,
    prev: positions.get(day)?.prev ?? null,
  }));
}
export function Trend({ board, metric }: { board: Board; metric: MetricId }) {
  const [hover, setHover] = useState<number | null>(null);
  const [compare, setCompare] = useState(true);
  const [table, setTable] = useState(false);
  const data = dates(board, metric);
  const idx = hover == null ? null : Math.min(data.length - 1, hover);
  const selected = idx == null ? null : data[idx];
  const current = data.map((p) => p.cur);
  const previous = data.map((p) => p.prev);
  const values = [...current, ...(compare ? previous : [])].filter((x) => x != null);
  const percent = metrics[metric].unit === 'rate';
  const high = Math.max(0, ...values),
    low = Math.min(...values, high);
  const step = nice(Math.max((high - low) * 1.16, high * 0.24, percent ? 0.04 : 4) / 4);
  let min = Math.max(0, Math.floor((low - step * 0.35) / step) * step);
  let max = min + 4 * step;
  while (max < high) {
    min += step;
    max += step;
  }
  if (percent && max > 1 && high <= 1) {
    max = 1;
    min = Math.max(0, max - 4 * step);
  }
  const tick = (max - min) / 4;
  const scaleY = (v: number) => 100 - (100 * (v - min)) / (max - min);
  const axis = (v: number) =>
    percent ? (v * 100).toFixed(tick < 0.01 ? 1 : 0) + '%' : format(metric, v, true);
  const gradient = 'fill' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const w = 720,
    h = 210;
  const line = (ys: (number | null)[], primary: boolean) =>
    segments(ys, min, max, w, h).map((p, i) => (
      <g key={i}>
        {primary && (
          <path d={curve(p) + `L${p.at(-1)!.x},${h} L${p[0].x},${h} Z`} fill={`url(#${gradient})`} />
        )}
        {p.length === 1 ? (
          <circle cx={p[0].x} cy={p[0].y} r="3" fill={primary ? 'var(--blue)' : '#94a3bc'} />
        ) : (
          <path
            d={curve(p)}
            stroke={primary ? 'var(--blue)' : '#9aa9c2'}
            strokeWidth={primary ? 2.6 : 1.9}
            vectorEffect="non-scaling-stroke"
            strokeDasharray={primary ? undefined : '5 5'}
            fill="none"
            strokeLinecap="round"
          />
        )}
      </g>
    ));
  const interval = board.scope.days;
  const x = (i: number) => (100 * i) / (data.length - 1);
  const hit = (i: number) => {
    const p = data[i];
    return (
      prettyDate(p.day) +
      ', ' +
      format(metric, p.cur) +
      (compare ? ', previous ' + format(metric, p.prev) : '')
    );
  };
  return (
    <section aria-label="Trend" className="panel trend">
      <div className="panel-top">
        <h2>{metrics[metric].label} trend</h2>
        <div className="segment">
          <button
            aria-label="Show chart"
            title="Show chart"
            aria-pressed={!table}
            onClick={() => setTable(false)}
          >
            <ChartNoAxesCombined size={16} />
          </button>
          <button
            aria-label="Show daily table"
            title="Show daily table"
            aria-pressed={table}
            onClick={() => setTable(true)}
          >
            <Table2 size={16} />
          </button>
        </div>
      </div>
      <div className="legend">
        <span>
          <i />
          Last {interval} days
        </span>
        <button
          title="Toggle the comparison period"
          aria-pressed={compare}
          onClick={() => setCompare(!compare)}
        >
          <i />
          Previous {interval} days
        </button>
      </div>
      {table ? (
        <div className="daily-scroll">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>{metrics[metric].label}</th>
                {compare && (
                  <>
                    <th>Prior date</th>
                    <th>Prior value</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.day}>
                  <td>{prettyDate(r.day)}</td>
                  <td>{format(metric, r.cur)}</td>
                  {compare && (
                    <>
                      <td>{prettyDate(r.prior)}</td>
                      <td>{format(metric, r.prev)}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          className="plot"
          aria-label={metrics[metric].label + ' daily chart'}
          role="slider"
          tabIndex={0}
          aria-valuemin={1}
          aria-valuemax={data.length}
          aria-valuenow={(idx ?? data.length - 1) + 1}
          aria-valuetext={hit(idx ?? data.length - 1)}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            setHover(
              Math.max(
                0,
                Math.min(
                  data.length - 1,
                  Math.round(((e.clientX - rect.left) / rect.width) * (data.length - 1)),
                ),
              ),
            );
          }}
          onPointerLeave={() => setHover(null)}
          onFocus={() => setHover(data.length - 1)}
          onBlur={() => setHover(null)}
          onKeyDown={(e) => {
            if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) {
              e.preventDefault();
              setHover(
                e.key === 'Home'
                  ? 0
                  : e.key === 'End'
                    ? data.length - 1
                    : Math.max(
                        0,
                        Math.min(
                          data.length - 1,
                          (idx ?? data.length - 1) + (e.key === 'ArrowRight' ? 1 : -1),
                        ),
                      ),
              );
            }
          }}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="gridline" style={{ top: 25 * i + '%' }}>
              <span>{axis(max - i * tick)}</span>
            </div>
          ))}
          <svg aria-hidden="true" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
            <defs>
              <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#386af2" stopOpacity=".19" />
                <stop offset="1" stopColor="#5684fa" stopOpacity=".01" />
              </linearGradient>
            </defs>
            {compare && line(previous, false)}
            {line(current, true)}
          </svg>
          {Array.from({ length: 7 }, (_, i) => Math.round((i * (data.length - 1)) / 6)).map((i, n) => (
            <span className={'x-label ' + (n % 2 ? 'minor' : '')} key={i} style={{ left: x(i) + '%' }}>
              {prettyDate(data[i].day)}
            </span>
          ))}
          {!values.length && <span className="no-points">No observations</span>}
          {idx != null && selected && (
            <>
              <div className="pointer" style={{ left: x(idx) + '%' }} />
              {selected.cur != null && (
                <i className="marker" style={{ top: scaleY(selected.cur) + '%', left: x(idx) + '%' }} />
              )}
              <div
                className="tooltip"
                style={idx >= data.length / 2 ? { right: 100 - x(idx) + '%' } : { left: x(idx) + '%' }}
              >
                <div>
                  {prettyDate(selected.day)} <b>{format(metric, selected.cur)}</b>
                </div>
                {compare && (
                  <div>
                    {prettyDate(selected.prior)} <b>{format(metric, selected.prev)}</b>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
      <div className="formula">{metrics[metric].formula}</div>
    </section>
  );
}
