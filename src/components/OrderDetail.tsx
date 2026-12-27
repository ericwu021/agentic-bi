import { useEffect, useState } from 'react';
import { ArrowUpRight, Check, Clock3, CornerDownRight, MessageSquare, Send, X } from 'lucide-react';
import { dateLabel, money, pct, type DocFile } from '@/lib/operations/common';
import {
  actionTypes,
  boardColumnOf,
  declineReasons,
  isInForecastRange,
  measureEnd,
  orderColumns,
  reviewDay,
  type DeclineReason,
  type Order,
  type OrderCommand,
  type Patrol,
} from '@/lib/operations/orders';
import { ActorSelect, Avatar, Dialog, Filter, TextFile, type AreaModel } from './Operations';
import { preview } from './edition';

type Pane = 'decline' | 'accept' | 'end' | 'patrol' | 'measure' | 'retrospect' | 'follow' | '';
const cash = (n: number) => (n > 0 ? '+' : '') + money(n);
const verbs = {
  accept: 'Accept order',
  decline: 'Confirm decline',
  end: 'Confirm early end',
  patrol: 'Save check',
  measure: 'Save review',
  retrospect: 'Save hindsight',
  follow: 'Propose follow-up',
};
export const healthName = { on_track: 'On track', watch: 'Watch', alert: 'At risk' };
export const executionName = { confirmed: 'Confirmed', unknown: 'Unknown', not_seen: 'Not observed' };
const hindsightName = {
  si_right: 'Recommendation was right',
  team_right: 'Team was right',
  unclear: 'Inconclusive',
};
export function OrderDetail({
  model,
  order: o,
  close,
  show,
  step,
  canPlan,
}: {
  step: (direction: number) => void;
  canPlan: boolean;
  model: AreaModel<'delivery'>;
  order: Order;
  close: () => void;
  show: (id: string) => void;
}) {
  const { today, state } = model.view!;
  const [pane, setPane] = useState<Pane>('');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState<DeclineReason | ''>('');
  const [title, setTitle] = useState('');
  const [health, setHealth] = useState<Patrol['health']>('on_track');
  const [execution, setExecution] = useState<Patrol['execution']>('unknown');
  const [executed, setExecuted] = useState<'yes' | 'no' | 'unclear'>('yes');
  const [hindsight, setHindsight] = useState<keyof typeof hindsightName>('unclear');
  const [replace, setReplace] = useState(false);
  const [sales, setSales] = useState(''),
    [cost, setCost] = useState('');
  const [reply, setReply] = useState(''),
    [file, setFile] = useState<DocFile>();
  const [parent, setParent] = useState('');
  const [message, notify] = useState('');
  const status = boardColumnOf(o)!;
  const ready = Boolean(o.measureStart && today >= reviewDay(o)!);
  const choose = (k: Pane) => {
    model.clear();
    setPane(k);
    setNote('');
    notify('');
  };
  useEffect(() => {
    const navigate = (event: KeyboardEvent) => {
      if (
        pane ||
        note ||
        reply ||
        file ||
        parent ||
        model.busy ||
        event.isComposing ||
        event.repeat ||
        event.metaKey ||
        event.altKey ||
        event.ctrlKey ||
        (event.target instanceof HTMLElement &&
          event.target.matches('input,textarea,select,[contenteditable]'))
      )
        return;
      const key = event.key.toLowerCase();
      if (key === 'j' || key === 'k') step(key === 'j' ? 1 : -1);
      if (o.status === 'proposed' && (key === 'a' || key === 'd'))
        choose(key === 'a' ? 'accept' : 'decline');
    };
    addEventListener('keydown', navigate, true);
    return () => removeEventListener('keydown', navigate, true);
  });
  const submit = async (a: OrderCommand) => {
    const result = await model.send(a);
    if (!result) return;
    choose('');
    setReason('');
    setTitle('');
    setReplace(false);
    if (a.type === 'follow') {
      show(result.state.orders[0].id);
      return;
    }
    notify(a.type === 'undo' ? 'Returned to the decision queue.' : 'Saved to this work order.');
  };
  const parentOrder = state.orders.find((k) => k.id === o.parentId);
  const children = state.orders.filter((other) => other.parentId === o.id);
  const hasForecast = o.status === 'closed' && !o.declineReason;
  const noteLabel =
    pane === 'decline'
      ? 'Why decline?'
      : pane === 'end'
        ? 'Reason for ending'
        : pane === 'accept'
          ? 'Decision note (optional)'
          : pane === 'patrol'
            ? 'Progress check'
            : pane === 'follow'
              ? 'Why this follow-up?'
              : 'Lesson for future orders';
  const changeable =
    o.decidedBy === model.actor &&
    ['accepted', 'declined'].includes(o.status) &&
    !o.history.length &&
    !o.replacesParent &&
    !children.some((x) => x.replacesParent);
  const linkedSupply = () => {
    const q = new URLSearchParams({ brand: o.brand, territory: o.stores[0]?.region ?? '' });
    if (preview) q.set('view', 'replenish');
    return (preview ? '' : '/replenish') + '?' + q;
  };
  return (
    <Dialog title="Smart work order" model={model} close={close} wide>
      <div className="stack">
        <div className="op-head">
          <div className="op-line">
            <span
              className={
                'tag ' + { open: '', running: 'good', declined: 'cold', reviewed: 'violet' }[status]
              }
            >
              {orderColumns[status]}
            </span>
            <span className="op-detail">
              {o.brand} · {o.scope} · {actionTypes[o.actionType]}
            </span>
          </div>
          <ActorSelect {...model} />
        </div>
        <h2 className="order-heading">{o.title}</h2>
        {parentOrder && (
          <button className="op-link" onClick={() => show(parentOrder.id)}>
            Follow-up to {parentOrder.title}
          </button>
        )}
        <div className="op-grid">
          <div className="stack dense">
            <h3>Why this action?</h3>
            <p className="text-block">{o.why}</p>
            <small>
              Evidence through {dateLabel(o.sourceDate, true)} · {o.product}
            </small>
            {o.priorLesson && (
              <p className="op-help">
                <strong>Prior feedback</strong>
                <br />
                {o.priorLesson}
              </p>
            )}
          </div>
          <div className="scope-receipt">
            <div className="op-head">
              <h3>{o.windowDays}-day forecast</h3>
              <small>Scenario · {pct(o.confidence, 0)} confidence</small>
            </div>
            <div className="op-head">
              <span>Sales change</span>
              <strong>
                {cash(o.forecastSalesLow)} to {cash(o.forecastSalesHigh)}
              </strong>
            </div>
            <div className="op-head">
              <span>Midpoint</span>
              <strong>{cash(o.forecastSalesMid)}</strong>
            </div>
            <div className="op-head">
              <span>Cost change</span>
              <strong>{cash(o.forecastCostDelta)}</strong>
            </div>
            <small>Illustrative estimate. Verify against actual sales and spend.</small>
          </div>
        </div>
        {o.stores.length > 0 && (
          <section className="panel">
            <div className="op-head">
              <h3>Priority stores</h3>
              {canPlan && (
                <a className="op-link" href={linkedSupply()}>
                  Open replenishment <ArrowUpRight size={14} />
                </a>
              )}
            </div>
            <div className="op-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Store</th>
                    <th>Daily units</th>
                    <th>Inventory</th>
                    <th>Days of cover</th>
                    <th>Signal</th>
                  </tr>
                </thead>
                <tbody>
                  {o.stores.map((s) => (
                    <tr key={s.name}>
                      <td>{s.name}</td>
                      <td>{s.units.toFixed(1)}</td>
                      <td>{s.stock}</td>
                      <td>{s.cover?.toFixed(1) ?? '—'}</td>
                      <td>{s.problem}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {o.measureStart && (
          <div className="op-help">
            <div className="op-head">
              <strong>
                {o.declineReason ? 'Declined · ' + declineReasons[o.declineReason] : 'Accepted'} by{' '}
                {o.decidedBy}
              </strong>
              {changeable && (
                <button
                  className="op-link"
                  disabled={model.busy}
                  onClick={() => void submit({ type: 'undo', id: o.id })}
                >
                  Change decision
                </button>
              )}
            </div>
            {o.decisionNote && <p className="text-block">{o.decisionNote}</p>}
            <p>
              <Clock3 size={13} /> {dateLabel(o.measureStart)} – {dateLabel(measureEnd(o)!, true)} · Review{' '}
              {dateLabel(reviewDay(o)!, true)} with a three-day reporting lag
            </p>
          </div>
        )}
        {o.endReason && (
          <p className="op-help">
            <strong>Ended early</strong> · {o.endReason}
          </p>
        )}
        {o.history.map((h, i) => (
          <div className="timeline-item" key={i}>
            <span className="op-detail">
              {h.actor} · {dateLabel(h.at)} · {executionName[h.execution]} · {healthName[h.health]}
            </span>
            <p>{h.note}</p>
          </div>
        ))}
        {message && (
          <p className="good-text" role="status">
            {message}
          </p>
        )}
        {o.lesson && (
          <div className="scope-receipt">
            <h3>Review & learning</h3>
            {hasForecast && (
              <div className="op-head">
                <span>Execution · {o.executed}</span>
                <span>
                  Actual sales Δ <b>{cash(o.actualSalesDelta!)}</b>
                </span>
                <span>
                  Cost Δ <b>{cash(o.actualCostDelta!)}</b>
                </span>
                <span className="tag">{isInForecastRange(o) ? 'Within forecast' : 'Outside forecast'}</span>
              </div>
            )}
            {o.hindsight && <strong>{hindsightName[o.hindsight]}</strong>}
            <p className="text-block">{o.lesson}</p>
          </div>
        )}
        {!pane && (
          <div className="op-line">
            {o.status === 'proposed' && (
              <>
                <button className="primary" onClick={() => choose('accept')}>
                  <Check size={15} />
                  Accept
                </button>
                <button className="op-btn danger" onClick={() => choose('decline')}>
                  <X size={14} />
                  Decline
                </button>
                <small>Records a decision only. No external changes.</small>
                <small className="order-keys">
                  A · Accept &nbsp; D · Decline &nbsp; J / K · Next / previous
                </small>
              </>
            )}
            {o.status === 'accepted' && (
              <>
                <button className="op-btn" onClick={() => choose('patrol')}>
                  Record progress
                </button>
                <button className="primary" disabled={!ready} onClick={() => choose('measure')}>
                  Review results
                </button>
                <button className="op-btn danger" onClick={() => choose('end')}>
                  End early
                </button>
              </>
            )}
            {o.status === 'declined' && (
              <button className="primary" disabled={!ready} onClick={() => choose('retrospect')}>
                Review in hindsight
              </button>
            )}
            {['accepted', 'closed', 'ended'].includes(o.status) && (
              <button className="op-btn" onClick={() => choose('follow')}>
                Create follow-up
              </button>
            )}
          </div>
        )}
        {!!pane && (
          <form
            className="panel panel-pad stack dense"
            onSubmit={async (e) => {
              e.preventDefault();
              const id = o.id;
              if (pane === 'accept') await submit({ type: 'accept', id, note });
              else if (pane === 'decline' && reason) await submit({ type: 'decline', id, note, reason });
              else if (pane === 'end') await submit({ type: 'end', id, reason: note });
              else if (pane === 'patrol') await submit({ type: 'patrol', id, execution, health, note });
              else if (pane === 'measure')
                await submit({
                  type: 'measure',
                  id,
                  sales: Number(sales),
                  cost: Number(cost),
                  executed,
                  lesson: note,
                });
              else if (pane === 'retrospect')
                await submit({ type: 'retrospect', id, hindsight, lesson: note });
              else if (pane === 'follow')
                await submit({ type: 'follow', id, title, reason: note, replace });
            }}
          >
            {pane === 'decline' && (
              <Filter
                name="Decline reason"
                value={reason}
                items={Object.entries(declineReasons)}
                empty="Select a reason"
                change={(s) => setReason(s as DeclineReason)}
              />
            )}
            {pane === 'follow' && (
              <>
                <label className="op-field">
                  Follow-up action
                  <input
                    required
                    maxLength={160}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </label>
                {o.status === 'accepted' && (
                  <label className="op-check">
                    <input
                      type="checkbox"
                      checked={replace}
                      onChange={(e) => setReplace(e.target.checked)}
                    />
                    End this order when the follow-up is accepted
                  </label>
                )}
              </>
            )}
            {pane === 'patrol' && (
              <div className="op-line">
                <Filter
                  name="Execution"
                  value={execution}
                  items={Object.entries(executionName)}
                  change={(s) => setExecution(s as Patrol['execution'])}
                />
                <Filter
                  name="Health"
                  value={health}
                  items={Object.entries(healthName)}
                  change={(s) => setHealth(s as Patrol['health'])}
                />
              </div>
            )}
            {pane === 'retrospect' && (
              <Filter
                name="Hindsight"
                value={hindsight}
                items={Object.entries(hindsightName)}
                change={(s) => setHindsight(s as keyof typeof hindsightName)}
              />
            )}
            {pane === 'measure' && (
              <div className="op-filters">
                <Filter
                  name="Executed?"
                  items={['yes', 'no', 'unclear']}
                  value={executed}
                  change={(s) => setExecuted(s as 'yes' | 'no' | 'unclear')}
                />
                <label className="op-field">
                  Actual sales change ($)
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={sales}
                    onChange={(e) => setSales(e.target.value)}
                  />
                </label>
                <label className="op-field">
                  Actual cost change ($)
                  <input
                    type="number"
                    step="0.01"
                    value={cost}
                    required
                    onChange={(e) => setCost(e.target.value)}
                  />
                </label>
              </div>
            )}
            <label className="op-field">
              {noteLabel}
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={2000}
                required={pane !== 'accept'}
              />
            </label>
            <div className="float-end">
              <button className="op-btn" type="button" onClick={() => choose('')}>
                Cancel
              </button>
              <button
                className="primary"
                disabled={
                  model.busy || (pane === 'decline' && !reason) || (pane !== 'accept' && !note.trim())
                }
              >
                {verbs[pane]}
              </button>
            </div>
          </form>
        )}
        {children.map((o) => (
          <button className="op-link" key={o.id} onClick={() => show(o.id)}>
            <CornerDownRight size={15} />
            {o.title}
          </button>
        ))}
        <div className="op-divider">
          <h3>
            <MessageSquare size={15} /> Discussion · {o.posts.length}
          </h3>
        </div>
        {o.posts.map((m) => (
          <div className="op-post" key={m.id}>
            <Avatar name={m.author} />
            <div>
              <strong>{m.author}</strong> <small>{dateLabel(m.at, true)}</small>
              {m.parent && (
                <p className="op-detail">Reply to {o.posts.find((r) => r.id === m.parent)?.author}</p>
              )}
              <p className="text-block">{m.body}</p>
              {m.file && (
                <details className="op-disclosure">
                  <summary>{m.file.name}</summary>
                  <pre>{m.file.text}</pre>
                </details>
              )}
              <button className="op-link" onClick={() => setParent(m.id)}>
                Reply
              </button>
            </div>
          </div>
        ))}
        <form
          className="stack dense"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await model.send({
                type: 'comment',
                id: o.id,
                post: { body: reply, parent: parent || undefined, file },
              })
            ) {
              setReply('');
              setFile(undefined);
              setParent('');
            }
          }}
        >
          {parent && (
            <button type="button" className="op-link" onClick={() => setParent('')}>
              Reply to {o.posts.find((m) => m.id === parent)?.author} · Cancel
            </button>
          )}
          <textarea
            placeholder="Discuss the action or ask @SI for the evidence"
            aria-label="Order discussion"
            required
            value={reply}
            maxLength={8000}
            onChange={(e) => setReply(e.target.value)}
          />
          <div className="op-line">
            <TextFile file={file} onFile={setFile} />
            <button type="button" className="op-link" onClick={() => setReply('@SI ' + reply)}>
              @SI
            </button>
            <button className="primary push" disabled={model.busy || !reply.trim()}>
              <Send size={14} />
              Post
            </button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}
