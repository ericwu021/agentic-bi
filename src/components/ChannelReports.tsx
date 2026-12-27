import { useState } from 'react';
import { ArrowRight, MessageSquare, TrendingUp } from 'lucide-react';
import { dateLabel, group, monthLabel, money, num, only, pct, ratio } from '@/lib/operations/common';
import {
  allItems,
  channelTotals,
  excerpts,
  productMatch,
  smallMonth,
  voiceScore,
  type ChannelView,
  type VoiceView,
} from '@/lib/operations/reportViews';
import { shift } from '@/lib/catalog';
import { Filter, Pages, Stats } from './Operations';
import { Bars, ProductFilters, ReportTable, type Column } from './ReportTables';

const measures: Column[] = [
  ['revenue', 'Revenue', 'amount'],
  ['growth', 'Growth', 'rate'],
  ['change', 'Change', 'amount'],
  ['contribution', 'Growth contribution', 'rate'],
  ['market', 'Market', 'cash'],
  ['share', 'Market share', 'rate'],
  ['shift', 'Share change', 'points'],
  ['average', 'Unit price', 'amount'],
];
export function ChannelLandscape({ data }: { data: ChannelView }) {
  const [filter, select] = useState(allItems);
  const [channel, choose] = useState('');
  const [level, groupBy] = useState<'brand' | 'product'>('brand');
  const [query, find] = useState('');
  const all = data.rows.filter((r) => productMatch(r, filter));
  const selected = all.filter((r) => !channel || r.channel === channel);
  const total = channelTotals(selected);
  const table = (items: typeof all, dim: 'brand' | 'product' | 'channel') => {
    const base = channelTotals(items);
    return group(items, (r) => r[dim]).map(([label, rs]) => {
      const entry = channelTotals(rs);
      return {
        label,
        ...entry,
        contribution: base.change ? entry.change / base.change : null,
        mix: ratio(entry.revenue, base.revenue),
      };
    });
  };
  const channels = table(all, 'channel');
  const products = table(selected, level).filter((t) =>
    t.label.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const split = table(selected, 'channel');
  const reset = () => {
    select(allItems);
    choose('');
    find('');
    groupBy('brand');
  };
  return (
    <>
      <div className="op-head">
        <div className="op-filters">
          <Filter
            name="Channel"
            items={only(data.rows.map((r) => r.channel))}
            value={channel}
            change={choose}
            empty="All channels"
          />
          <ProductFilters
            data={data.rows}
            scope={filter}
            onChange={(s) => {
              select(s);
              if (s.product || s.brand) groupBy('product');
            }}
          />
          <button className="op-link" onClick={reset}>
            Reset
          </button>
        </div>
        <div className="op-title period-note">
          <strong>
            {dateLabel(data.from)} – {dateLabel(data.asOf, true)}
          </strong>
          <small>
            vs. {dateLabel(data.before)} – {dateLabel(shift(data.from, -1), true)}
          </small>
        </div>
      </div>
      <Stats
        items={[
          ['Market size', money(total.market), 'Selected segments'],
          ['Revenue', money(total.revenue), pct(total.growth) + ' vs. prior ' + data.period + ' days'],
          [
            'Market share',
            pct(total.share, 2),
            total.shift == null ? 'No prior share' : total.shift.toFixed(2) + ' pp change',
          ],
          ['Average price', money(total.average, 2), num(total.units) + ' units'],
        ]}
      />
      <div className="facet-pair">
        <section className="panel">
          <div className="op-head">
            <div className="op-title">
              <h2>Channel mix</h2>
              <small>Share of revenue across channels</small>
            </div>
          </div>
          <Bars
            percent
            selected={channel}
            select={choose}
            items={channels.map((r) => ({ label: r.label, amount: r.mix ?? 0, caption: money(r.revenue) }))}
          />
        </section>
        <section className="panel">
          <div className="op-head">
            <div className="op-title">
              <h2>Channel growth contribution</h2>
              <small>Change against the previous period</small>
            </div>
          </div>
          <Bars
            selected={channel}
            select={choose}
            items={channels.map((r) => ({
              label: r.label,
              amount: r.change,
              caption: pct(r.contribution) + ' of net change',
            }))}
          />
        </section>
      </div>
      <ReportTable
        title="Channel landscape"
        first="Channel"
        rows={channels}
        selected={channel}
        columns={measures}
        pick={choose}
        help="Choose a channel to narrow products and the price and volume analysis."
      />
      <ReportTable
        key={level}
        title="Brands & products"
        first={level === 'brand' ? 'Brand' : 'Product'}
        rows={products}
        columns={measures}
        selected={filter[level]}
        pick={(label) => {
          if (level === 'brand') {
            select({ brand: label, product: '' });
            groupBy('product');
            find('');
          } else select({ ...filter, product: label });
        }}
        tools={
          <div className="op-line">
            <input
              type="search"
              aria-label="Find brands or products"
              placeholder="Search this table"
              value={query}
              onChange={(e) => find(e.target.value)}
            />
            <div className="op-subnav">
              {(['brand', 'product'] as const).map((k) => (
                <button
                  key={k}
                  aria-pressed={level === k}
                  onClick={() => {
                    groupBy(k);
                    find('');
                  }}
                >
                  {k === 'brand' ? 'Brands' : 'Products'}
                </button>
              ))}
            </div>
          </div>
        }
      />
      <div className="panel panel-pad stack dense">
        <h2 className="op-line">
          <TrendingUp size={16} className="blue" />
          Price and volume
        </h2>
        <div className="op-grid">
          <div className="scope-receipt">
            <strong>Volume · {money(total.volume, 2)}</strong>
            <span className="op-detail">
              Change in units at the previous unit price for each product and channel.
            </span>
          </div>
          <div className="scope-receipt">
            <strong>Price · {money(total.price, 2)}</strong>
            <span className="op-detail">
              Change in unit price applied to the current volume, including the rounding difference.
            </span>
          </div>
        </div>
        <p className="op-detail">
          {money(total.volume, 2)} + {money(total.price, 2)} + {money(total.entry, 2)} from products without
          prior units = <strong>{money(total.change, 2)} revenue change</strong>
        </p>
      </div>
      <ReportTable
        title="Revenue bridge by channel"
        first="Channel"
        rows={split}
        columns={[
          ['prior', 'Prior revenue', 'amount'],
          ['volume', 'Volume effect', 'amount'],
          ['price', 'Price effect', 'amount'],
          ['entry', 'New sales', 'amount'],
          ['revenue', 'Revenue', 'amount'],
          ['change', 'Change', 'amount'],
        ]}
      />
    </>
  );
}

type Side = 'pos' | 'neg';
function ScoreTrend({
  rows,
  subject,
  month,
  side,
  pick,
}: {
  rows: VoiceView['rows'];
  subject: string;
  month: string;
  side: Side;
  pick: (m: string, s: Side) => void;
}) {
  const months = group(rows, (r) => r.month)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, items]) => ({ label, ...voiceScore(items, subject) }));
  const max = Math.max(...months.flatMap((r) => [r.positive ?? 0, r.negative ?? 0]), 0.01);
  return (
    <section className="panel">
      <div className="op-head">
        <div className="op-title">
          <h2>Monthly sentiment · {subject || 'All topics'}</h2>
          <p className="op-detail">
            Choose a monthly rate to filter the feedback below. † Fewer than {smallMonth} mentions.
          </p>
        </div>
        <div className="op-line">
          <span className="tag good">Positive</span>
          <span className="tag bad">Negative</span>
        </div>
      </div>
      <div className="op-scroll">
        <div className="voice-months">
          {months.map(({ label, n, positive, negative }) => (
            <div key={label} className="voice-month">
              <strong>{monthLabel(label)}</strong>
              {(
                [
                  ['pos', positive],
                  ['neg', negative],
                ] as const
              ).map(([id, v]) => (
                <button
                  className={id}
                  aria-label={(id === 'pos' ? 'Positive' : 'Negative') + ' in ' + monthLabel(label)}
                  key={id}
                  aria-pressed={side === id && month === label}
                  onClick={() => pick(label, id)}
                >
                  <div className="mix-bar">
                    <span style={{ width: pct((v ?? 0) / max) }} />
                  </div>
                  <b>{pct(v)}</b>
                </button>
              ))}
              <small>
                {num(n)} mentions{n < smallMonth ? ' †' : ''}
              </small>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
export function VoiceScorecard({ data }: { data: VoiceView }) {
  const channels = only(data.rows.map((r) => r.channel));
  const [channel, select] = useState(channels[0]);
  const [pick, choose] = useState('');
  const [product, restrict] = useState('');
  const [month, setMonth] = useState(''),
    [period, setPeriod] = useState('');
  const [subject, focus] = useState('');
  const [side, setSide] = useState<Side>('neg');
  const [page, show] = useState(0);
  const [search, find] = useState('');
  const base = data.rows.filter((r) => r.channel === channel);
  const rows = base.filter((r) => (!period || r.month === period) && (!product || r.product === product));
  const brands = group(rows, (r) => r.brand)
    .map(([label, x]) => ({ label, ...voiceScore(x) }))
    .sort((a, b) => b.n - a.n);
  const brand = brands.find((r) => r.label === pick)?.label ?? brands[0]?.label ?? '';
  const current = rows.filter((r) => r.brand === brand);
  const timeline = base.filter((r) => r.brand === brand && (!product || r.product === product));
  const topics = only(current.flatMap((r) => r.topics.map((t) => t.name)));
  const stats = voiceScore(current);
  const details = timeline.filter((r) => !(month || period) || r.month === (month || period));
  const excerptsList = excerpts(details, subject, side).filter((r) =>
    Object.values(r).join(' ').toLowerCase().includes(search.trim().toLowerCase()),
  );
  const size = 6,
    currentPage = Math.min(page, Math.max(0, Math.ceil(excerptsList.length / size) - 1));
  const inspect = (m: string, s: Side) => {
    setMonth(m);
    setSide(s);
    show(0);
    find('');
  };
  const reset = () => {
    choose('');
    restrict('');
    setPeriod('');
    focus('');
    inspect('', 'neg');
  };
  return (
    <>
      <div className="op-head">
        <div className="op-filters">
          <Filter
            name="Platform"
            value={channel}
            change={(v) => {
              select(v);
              reset();
            }}
            items={channels}
          />
          <Filter
            name="Product"
            value={product}
            items={only(base.map((r) => r.product))}
            empty="All products"
            change={(v) => {
              restrict(v);
              choose('');
              inspect('', side);
            }}
          />
          <Filter
            name="Scorecard month"
            value={period}
            items={only(base.map((r) => r.month)).map((m) => [m, monthLabel(m)])}
            empty="All months"
            change={(v) => {
              setPeriod(v);
              inspect('', side);
            }}
          />
          <button className="op-link" onClick={reset}>
            Reset
          </button>
        </div>
        <span className="op-detail">
          Comparing brands within {channel} ·{' '}
          {data.sample ? (channel === 'Direct' ? 'Product reviews' : 'Social posts') : 'Mention counts'}
        </span>
      </div>
      <Stats
        items={[
          [brand || 'Brand', num(stats.n), 'Total mentions'],
          ['Positive', pct(stats.positive), num(stats.positives) + ' mentions'],
          ['Negative', pct(stats.negative), num(stats.negatives) + ' mentions'],
          ['Neutral', num(stats.n - stats.positives - stats.negatives), 'Included in the denominator'],
        ]}
      />
      <section className="panel">
        <div className="op-head">
          <div className="op-title">
            <h2>Brand scorecard</h2>
            <span className="op-detail">
              Select a brand or topic to inspect its monthly pattern. Rates include neutral mentions.
            </span>
          </div>
        </div>
        <div className="op-scroll">
          <table className="voice-score" aria-label="Brand scorecard">
            <thead>
              <tr>
                <th>Brand</th>
                <th>Mentions</th>
                <th>All topics</th>
                {topics.map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {brands.map((r) => (
                <tr key={r.label} className={r.label === brand ? 'is-selected' : ''}>
                  <td>
                    <button
                      className="op-link"
                      onClick={() => {
                        choose(r.label);
                        focus('');
                        inspect('', side);
                      }}
                    >
                      {r.label}
                      <ArrowRight size={13} />
                    </button>
                  </td>
                  <td>
                    {num(r.n)}
                    {r.n < smallMonth ? ' †' : ''}
                  </td>
                  {['', ...topics].map((t) => {
                    const score = voiceScore(
                      rows.filter((x) => x.brand === r.label),
                      t,
                    );
                    return (
                      <td key={t}>
                        <button
                          aria-label={(t || 'All topics') + ' for ' + r.label}
                          aria-pressed={subject === t && r.label === brand}
                          onClick={() => {
                            choose(r.label);
                            focus(t);
                            inspect('', side);
                          }}
                        >
                          <span className="good-text">{pct(score.positive)}</span> /{' '}
                          <span className="bad-text">{pct(score.negative)}</span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-note">
          <span className="good-text">Positive</span> / <span className="bad-text">Negative</span> share ·{' '}
          {data.sample
            ? 'Topic counts and excerpts are illustrative.'
            : 'Topic detail needs a labeled feedback source.'}
        </div>
      </section>
      <ScoreTrend rows={timeline} subject={subject} month={month} side={side} pick={inspect} />
      <section className="panel">
        <div className="op-head">
          <div className="op-title">
            <h2>Feedback · {brand}</h2>
            <small>
              {month || period ? monthLabel(month || period) : 'All months'} · {subject || 'All topics'} ·{' '}
              {num(voiceScore(details, subject)[side === 'pos' ? 'positives' : 'negatives'])} matching
              mentions
            </small>
          </div>
          <div className="op-line">
            <div className="op-subnav">
              <button aria-pressed={side === 'pos'} onClick={() => inspect(month, 'pos')}>
                Positive
              </button>
              <button aria-pressed={side === 'neg'} onClick={() => inspect(month, 'neg')}>
                Negative
              </button>
            </div>
            {month && (
              <button className="op-link" onClick={() => inspect('', side)}>
                Clear month
              </button>
            )}
            {data.sample && (
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  find(e.target.value);
                  show(0);
                }}
                aria-label="Find feedback"
                placeholder="Find feedback"
              />
            )}
          </div>
        </div>
        {excerptsList.slice(currentPage * size, currentPage * size + size).map((r, i) => (
          <div key={i} className="op-post panel-pad op-divider">
            <span className="avatar">
              <MessageSquare size={14} />
            </span>
            <div>
              <div className="op-line">
                <strong>{r.product}</strong>
                <span className="tag cold">{r.topic}</span>
                <small>
                  {monthLabel(r.month)} · {r.channel}
                </small>
              </div>
              <p>{r.text}</p>
              <span className="op-detail">Synthetic example · {r.count} mentions in this group</span>
            </div>
          </div>
        ))}
        {!excerptsList.length && (
          <p className="op-empty">
            {data.sample
              ? 'No matching examples.'
              : 'The CSV includes counts only. There is no comment text for this dataset.'}
          </p>
        )}
        <Pages length={excerptsList.length} page={currentPage} change={show} size={size} />
      </section>
    </>
  );
}
