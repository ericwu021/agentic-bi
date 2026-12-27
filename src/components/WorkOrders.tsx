import { useState, type CSSProperties } from 'react';
import { ArrowRight, ChevronRight, MessageCircle, Sparkles } from 'lucide-react';
import { dateLabel, money, only, pct, ratio } from '@/lib/operations/common';
import {
  actionTypes,
  boardColumnOf,
  computeScorecard,
  declineReasons,
  ideas,
  isInForecastRange,
  quota,
  reviewDay,
  type BoardColumn,
  type Order,
} from '@/lib/operations/orders';
import { ActorSelect, Filter, Refresh, type AreaModel } from './Operations';
import { OrderDetail, healthName } from './OrderDetail';

type Lane = { key: BoardColumn; label: string; zone?: Order['zone'] };
const lanes: Lane[] = [
  { key: 'open', label: 'Campaigns', zone: 'Campaigns' },
  { key: 'open', label: 'Store supply', zone: 'Supply' },
  { key: 'running', label: 'In progress' },
  { key: 'reviewed', label: 'Reviewed' },
  { key: 'declined', label: 'Declined' },
];
export function WorkOrders({
  model,
  initialBrand,
  keyword,
  clearKeyword,
  canPlan,
}: {
  model: AreaModel<'delivery'>;
  initialBrand: string;
  keyword: string;
  clearKeyword: () => void;
  canPlan: boolean;
}) {
  const { state, data, today, version } = model.view!;
  const brands = only([
    ...data.days.map((r) => r.brand),
    ...state.orders.filter((o) => boardColumnOf(o)).map((o) => o.brand),
  ]);
  const preference = 'agentic-bi.orders.brand.' + version;
  const [brand, setBrand] = useState(() => {
    if (initialBrand && brands.includes(initialBrand)) return initialBrand;
    try {
      const saved = localStorage.getItem(preference);
      if (saved !== null && (!saved || brands.includes(saved))) return saved;
    } catch {
      /* The filters also work without persistent storage. */
    }
    return brands.find((b) => b === 'Packs') ?? brands[0] ?? '';
  });
  const [zone, setZone] = useState<'Supply' | 'Campaigns' | 'Both'>('Both');
  const [issue, focus] = useState('');
  const [active, show] = useState('');
  const [orderSearch, search] = useState('');
  const orders = state.orders.filter((o) => (!brand || o.brand === brand) && boardColumnOf(o));
  const forZone = orders.filter(
    (o) => (zone === 'Both' || o.zone === zone) && (brand || o.status !== 'proposed'),
  );
  const filtered = forZone.filter(
    (o) =>
      (!issue || o.issue === issue) &&
      [o.brand, o.title, o.scope, o.why, o.product, o.decisionNote, o.lesson]
        .join(' ')
        .toLowerCase()
        .includes(orderSearch.trim().toLowerCase()),
  );
  const score = computeScorecard(forZone);
  const columns = lanes
    .filter((l) => !l.zone || (brand && (zone === 'Both' || l.zone === zone)))
    .map((l) => ({
      ...l,
      items: filtered.filter((o) => boardColumnOf(o) === l.key && (!l.zone || l.zone === o.zone)),
    }));
  const list = columns.flatMap((l) => l.items);
  const chosen = orders.find((o) => o.id === active);
  const targeted = keyword ? orders.find((o) => o.keyword === keyword) : undefined;
  const idea = keyword && !targeted ? ideas(data, brand, keyword)[0] : undefined;
  const count = (team: Order['zone']) =>
    orders.filter((o) => o.status === 'proposed' && o.zone === team).length;
  const reserve = state.orders.filter(
    (o) => o.brand === brand && o.status === 'queued' && (zone === 'Both' || o.zone === zone),
  ).length;
  const reset = () => {
    focus('');
    clearKeyword();
    model.clear();
    search('');
  };
  async function prioritize() {
    const result = await model.send({ type: 'prioritize', brand, keyword });
    if (result) {
      show(result.state.orders[0].id);
      reset();
    }
  }
  if (!data.days.some((r) => r.ads.length) && !data.stores.length && !orders.length)
    return (
      <section className="panel op-empty">
        No work orders for this snapshot. Add campaign attribution or stock levels to assess new
        opportunities.
      </section>
    );
  return (
    <div className="stack">
      <div className="op-head order-tools">
        <div className="op-filters">
          <Filter
            name="Work order brand"
            items={brands}
            empty="All brands · Progress"
            value={brand}
            change={(v) => {
              setBrand(v);
              reset();
              try {
                localStorage.setItem(preference, v);
              } catch {
                /* Keep this choice in the current view only. */
              }
            }}
          />
          <Filter
            name="Responsibility"
            value={zone}
            items={[['Both', 'All responsibilities'], 'Campaigns', ['Supply', 'Store supply']]}
            change={(s) => {
              setZone(s as typeof zone);
              reset();
            }}
          />
          <Filter
            name="Issue"
            items={only(forZone.map((o) => o.issue))}
            value={issue}
            change={focus}
            empty="All issues"
          />
          <input
            type="search"
            aria-label="Find work orders"
            placeholder="Find work orders"
            value={orderSearch}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <ActorSelect {...model} />
      </div>
      {keyword && (
        <div className="op-head op-help">
          <div>
            <strong>Search term · {keyword}</strong>
            <p>
              {targeted
                ? 'This term is already tracked.'
                : (idea?.why ?? 'No campaign observations for this term in the last 30 days.')}
            </p>
          </div>
          <div className="op-line">
            <button className="op-btn" onClick={clearKeyword}>
              Dismiss
            </button>
            {targeted ? (
              <button className="primary" onClick={() => show(targeted.id)}>
                Open linked order
              </button>
            ) : (
              idea && (
                <button className="primary" disabled={model.busy} onClick={() => void prioritize()}>
                  Prioritize this term
                </button>
              )
            )}
          </div>
        </div>
      )}
      <div className="panel order-score">
        <div className="op-title">
          <div className="op-line">
            <Sparkles size={16} className="blue" />
            <h2>Smart work orders</h2>
          </div>
          <span className="op-detail">
            {brand
              ? `${count('Campaigns')} / ${quota} campaigns · ${count('Supply')} / ${quota} supply`
              : 'Select a brand to review proposals'}
          </span>
        </div>
        <div>
          <span>Accepted</span>
          <strong>
            {score.accepted} / {score.decided}
          </strong>
          <small>
            {score.decided
              ? pct(ratio(score.accepted, score.decided), 0) + ' of decisions'
              : 'No decisions yet'}
          </small>
        </div>
        <div>
          <span>Within forecast</span>
          <strong>
            {score.inRange} / {score.measured}
          </strong>
          <small>Measured orders</small>
        </div>
        <div>
          <span>Declines reviewed</span>
          <strong>{score.declinedReviewed}</strong>
          <small>
            Team {score.teamRight} · SI {score.siRight}
          </small>
        </div>
        <div className="stack dense queue-status">
          <strong>{brand ? reserve + ' in reserve' : 'All brands'}</strong>
          <small>
            {brand ? (reserve ? 'Next in line after a decision' : 'Awaiting new data') : 'Progress only'}
          </small>
        </div>
      </div>
      <div className="op-head">
        <p className="op-detail">
          Super Intelligence (SI) · {data.sample ? 'Local rules on synthetic data' : 'Local rules'} ·{' '}
          {dateLabel(data.asOf, true)} ·{' '}
          {brand
            ? 'One shared queue per brand. Select an order to review the evidence.'
            : 'Open a brand to see its campaign and supply queues.'}
        </p>
        <Refresh model={model} />
      </div>
      <div className="board-jump" aria-label="Jump to a work order lane">
        {columns.map((l) => (
          <button
            key={l.label}
            onClick={() =>
              document
                .getElementById('orders-' + (l.zone ?? l.key))
                ?.scrollIntoView({ block: 'start', inline: 'start' })
            }
          >
            {l.label} <b>{l.items.length}</b>
          </button>
        ))}
      </div>
      <div className="order-board" style={{ '--lanes': columns.length } as CSSProperties}>
        {columns.map((l) => (
          <section
            id={'orders-' + (l.zone ?? l.key)}
            className={'order-lane lane-' + l.key}
            key={l.label}
            aria-label={l.label}
          >
            <div className="op-line">
              <span className="swatch" />
              <h3>{l.label}</h3>
              <span className="lane-count">{l.items.length}</span>
            </div>
            {l.zone && (
              <small className="lane-prompt">
                To decide · {l.zone === 'Campaigns' ? 'Channel team' : 'Field team'}
              </small>
            )}
            {l.items.map((o) => (
              <OrderCard key={o.id} o={o} today={today} select={() => show(o.id)} column={l.key} />
            ))}
            {!l.items.length && <div className="lane-empty">No matching orders</div>}
          </section>
        ))}
      </div>
      <details className="panel op-disclosure panel-pad">
        <summary>
          <ChevronRight size={15} />
          Issue analysis & lessons
        </summary>
        <div className="stack dense">
          <p className="op-detail">
            Campaign and supply proposals use the latest 30 days. The board limits each brand to three open
            proposals per team. A reviewed result or a decline reason informs the next group.
          </p>
          {only(orders.map((o) => o.issue)).map((i) => (
            <div className="op-head op-divider" key={i}>
              <button
                className="op-link"
                onClick={() => {
                  setZone('Both');
                  focus(i);
                  search('');
                  window.scrollTo({ top: 0 });
                }}
              >
                {i} <ArrowRight size={13} />
              </button>
              <small>{only(orders.filter((o) => o.issue === i).map((o) => o.scope)).join(' · ')}</small>
            </div>
          ))}
          {orders
            .filter((o) => o.lesson)
            .map((o) => (
              <div key={o.id} className="timeline-item">
                <button className="op-link" onClick={() => show(o.id)}>
                  {o.title}
                </button>
                <p>{o.lesson}</p>
              </div>
            ))}
        </div>
      </details>
      {chosen && (
        <OrderDetail
          key={chosen.id}
          model={model}
          order={chosen}
          close={() => {
            show('');
            model.clear();
          }}
          canPlan={canPlan}
          step={(direction) => {
            const i = list.findIndex((o) => o.id === active);
            const next = list[i + direction];
            if (i >= 0 && next) {
              model.clear();
              show(next.id);
            }
          }}
          show={show}
        />
      )}
    </div>
  );
}
function OrderCard({
  o,
  today,
  column,
  select,
}: {
  o: Order;
  today: string;
  column: BoardColumn;
  select: () => void;
}) {
  return (
    <button className="panel order-card" onClick={select}>
      <div className="op-line">
        <span className={'tag ' + (o.zone === 'Supply' ? 'good' : '')}>{actionTypes[o.actionType]}</span>
        {o.parentId && <span className="tag violet">Follow-up</span>}
      </div>
      <strong>{o.title}</strong>
      <p className="op-detail">
        {o.scope} · {o.issue}
      </p>
      {o.status === 'closed' && o.lesson ? (
        <p className="text-block">{o.lesson}</p>
      ) : o.declineReason ? (
        <p className="op-help">
          <b>{declineReasons[o.declineReason]}</b>
          <br />
          {o.decisionNote}
        </p>
      ) : o.status === 'ended' ? (
        <p className="op-detail">{o.endReason}</p>
      ) : (
        <div className="order-range">
          <small>Sales Δ · 7-day forecast</small>
          <b>
            {money(o.forecastSalesLow)} to {money(o.forecastSalesHigh)}
          </b>
          <small>Cost Δ {money(o.forecastCostDelta)}</small>
        </div>
      )}
      {(o.status === 'accepted' || o.status === 'declined') && (
        <span className={'tag ' + (today >= reviewDay(o)! ? 'warn' : 'cold')}>
          {today >= reviewDay(o)! ? 'Review due' : 'Review ' + dateLabel(reviewDay(o)!)}
        </span>
      )}
      {o.status === 'closed' && o.actualSalesDelta != null && (
        <span className="tag good">
          Actual {money(o.actualSalesDelta)} · {isInForecastRange(o) ? 'In range' : 'Outside range'}
        </span>
      )}
      {o.history.length > 0 && (
        <p className="op-detail">
          {healthName[o.history[0].health]} · {o.history[0].note}
        </p>
      )}
      <div className="op-head op-divider">
        <span className="op-detail">
          <MessageCircle size={13} /> {o.posts.length} · Group {o.groupNo}
        </span>
        <span className="op-link">
          {column === 'open' ? 'Decide' : 'Details'} <ChevronRight size={13} />
        </span>
      </div>
    </button>
  );
}
