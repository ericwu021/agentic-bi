import { buildBrandBoardMetricsFromFilteredRows, type Store } from '@/lib/operations/field';
import { useState } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  Check,
  ChevronRight,
  Download,
  Lock,
  MapPin,
  Sparkles,
} from 'lucide-react';
import { shift } from '@/lib/catalog';
import { dateLabel, only, pct } from '@/lib/operations/common';
import {
  computeDsrPlanStatus,
  followUp,
  planLabels,
  kpis,
  scopedStores,
  suggestPlan,
  type FieldFilter,
  type ExecutionPlan,
  type Sections,
} from '@/lib/operations/field';
import { Dialog, Filter, downloadText, type AreaModel } from './Operations';
type Model = AreaModel<'replenish'>;
function BrandScope({ stores }: { stores: Store[] }) {
  const metrics = buildBrandBoardMetricsFromFilteredRows(stores);
  return (
    <details>
      <summary className="op-link">
        <ChevronRight size={14} /> Quarterly brand metrics
      </summary>
      <div className="op-scroll">
        <table>
          <thead>
            <tr>
              <th>Brand / item</th>
              <th>Listed stores</th>
              <th>Listing rate</th>
              <th>Stockout rate</th>
            </tr>
          </thead>
          <tbody>
            {metrics.map((r) => (
              <tr key={r.product}>
                <td>
                  {r.product}
                  <small>{r.brand}</small>
                </td>
                <td>
                  {r.listed} / {r.total}
                </td>
                <td>{pct(r.listingRate)}</td>
                <td>{pct(r.stockoutRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small>
        Quarter listing counts stores with at least one listing. Stockouts use all eligible store-days.
      </small>
    </details>
  );
}
export function PlanBadge({ plan, today }: { plan: ExecutionPlan; today: string }) {
  const state = computeDsrPlanStatus(plan, today);
  return (
    <span className={'tag ' + (state === 'ended' ? 'cold' : state === 'pending_review' ? 'warn' : '')}>
      {planLabels[state]}
    </span>
  );
}
export const scopeLabel = (f: FieldFilter) =>
  [
    f.rep || 'All representatives',
    f.region || 'All regions',
    f.brand || 'All brands',
    f.account || 'All accounts',
    f.tag || 'All store types',
    f.listing === 'all' ? 'All listing states' : f.listing === 'cold' ? 'Unlisted' : f.listing,
    f.todayOut ? 'Current stockouts' : '',
  ]
    .filter(Boolean)
    .join(' · ');
const names: Record<keyof Omit<Sections, 'name'>, string> = {
  listingTarget: 'Listing rate target',
  listingStrategy: 'Listing strategy',
  stockoutTarget: 'Stockout rate target',
  stockoutStrategy: 'Stockout strategy',
};
const blank: Sections = {
  name: '',
  listingTarget: '',
  listingStrategy: '',
  stockoutTarget: '',
  stockoutStrategy: '',
};
const keys = Object.keys(names) as (keyof typeof names)[];
export function NewPlan({
  model,
  filters,
  close,
  onSaved,
  basedOn,
}: {
  model: Model;
  filters: FieldFilter;
  close: () => void;
  onSaved: (id: string) => void;
  basedOn?: ExecutionPlan;
}) {
  const { data, today } = model.view!;
  const [rep, setRep] = useState(() => {
    const matches = only(scopedStores(data, filters).map((s) => s.rep));
    return (
      filters.rep || (matches.includes(model.actor) ? model.actor : matches.length === 1 ? matches[0] : '')
    );
  });
  const [form, set] = useState<Sections>({
    ...blank,
    ...(basedOn ? { name: 'Follow-up · ' + basedOn.name } : {}),
  });
  const [auto, setAuto] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [message, warn] = useState('');
  const scope = { ...filters, rep };
  const available = only(scopedStores(data, { ...scope, rep: '' }).map((s) => s.rep));
  const stores = scopedStores(data, scope);
  const p = kpis(stores);
  function suggest(replace = false) {
    if (!rep || !stores.length) {
      warn('Choose a field representative with matching stores.');
      return;
    }
    if (!replace && keys.some((k) => form[k].trim())) {
      setConfirm(true);
      return;
    }
    const draft = suggestPlan(stores, scope);
    set({ ...draft, name: form.name || draft.name });
    setAuto(true);
    warn('');
    setConfirm(false);
  }
  return (
    <Dialog
      title={basedOn ? 'Follow-up execution plan' : 'New execution plan'}
      close={close}
      model={model}
      wide
    >
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!rep || !stores.length) {
            warn('Choose a representative with at least one matching store.');
            return;
          }
          if (Object.values(form).some((t) => !t.trim())) {
            warn('Enter a plan name and both targets and strategies.');
            return;
          }
          const updated = await model.send({ type: 'create', filters: scope, form, basedOn: basedOn?.id });
          if (updated) onSaved(updated.state.plans[0].id);
        }}
      >
        <div className="op-filters">
          <label className="op-field" style={{ flex: '2 1 240px' }}>
            Plan name
            <input
              autoFocus
              required
              maxLength={160}
              placeholder="Name this week's plan"
              value={form.name}
              onChange={(e) => set({ ...form, name: e.target.value })}
            />
          </label>
          <Filter
            name="Field representative"
            items={available}
            value={rep}
            empty="Select a representative"
            locked={!!filters.rep}
            change={(v) => {
              setRep(v);
              if (auto) set({ ...blank, name: form.name });
              setAuto(false);
              warn('');
            }}
          />
        </div>
        <div className="scope-receipt">
          <div className="op-head">
            <strong>
              <Lock size={13} /> Store scope at entry
            </strong>
            <small>Snapshot · {dateLabel(data.asOf, true)}</small>
          </div>
          <p className="op-detail">{scopeLabel(scope)}</p>
          <div className="scope-kpis">
            <span>
              Matched stores<b>{p.stores}</b>
            </span>
            <span>
              Listed today<b>{pct(p.listing)}</b>
            </span>
            <span>
              Listed / eligible
              <b>
                {p.listed} / {p.eligible}
              </b>
            </span>
            <span>
              Quarter stockouts<b>{pct(p.stockout)}</b>
            </span>
          </div>
          <BrandScope stores={stores} />
          <details>
            <summary className="op-link">
              <ChevronRight size={14} />
              View stores
            </summary>
            <p className="op-detail">{stores.map((s) => s.name).join(' · ') || 'No matching stores'}</p>
          </details>
        </div>
        <div className="op-head">
          <div className="op-detail">
            <CalendarCheck size={15} /> Created {dateLabel(today, true)} · Review on{' '}
            <strong>{dateLabel(shift(today, 7), true)}</strong> (+7 days)
          </div>
          <button className="op-btn" type="button" onClick={() => suggest()}>
            <Sparkles size={15} />
            Suggest targets & actions
          </button>
        </div>
        {confirm && (
          <div className="op-help op-head">
            Replace the four target and strategy fields?
            <div className="op-line">
              <button type="button" className="op-link" onClick={() => setConfirm(false)}>
                Keep edits
              </button>
              <button type="button" className="op-btn" onClick={() => suggest(true)}>
                Replace fields
              </button>
            </div>
          </div>
        )}
        {auto && (
          <p className="op-detail">
            Proposed from the selected store data. Edit the goals and actions before saving.
          </p>
        )}
        <div className="op-grid">
          {(['listing', 'stockout'] as const).map((area) => (
            <div className="stack dense" key={area}>
              {keys
                .filter((k) => k.startsWith(area))
                .map((k) => (
                  <label key={k} className="op-field">
                    <span>
                      {names[k]} <span className="bad-text">*</span>
                    </span>
                    {k.endsWith('Target') ? (
                      <input
                        required
                        maxLength={160}
                        placeholder={
                          area === 'listing' ? 'e.g. Reach 98% listing' : 'e.g. Keep stockouts below 3%'
                        }
                        value={form[k]}
                        onChange={(e) => set({ ...form, [k]: e.target.value })}
                      />
                    ) : (
                      <textarea
                        required
                        maxLength={8000}
                        rows={4}
                        value={form[k]}
                        placeholder="Which stores, what action and when?"
                        onChange={(e) => set({ ...form, [k]: e.target.value })}
                      />
                    )}
                  </label>
                ))}
            </div>
          ))}
        </div>
        {message && (
          <div className="op-alert" role="alert">
            {message}
          </div>
        )}
        <div className="modal-footer">
          <small style={{ marginRight: 'auto' }}>Recorded by {model.actor}</small>
          <button type="button" className="op-btn" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={model.busy || !stores.length}>
            <Check size={15} /> Save execution plan
          </button>
        </div>
      </form>
    </Dialog>
  );
}
export function PlanDetail({
  model,
  plan,
  close,
  showStores,
  follow,
}: {
  model: Model;
  plan: ExecutionPlan;
  close: () => void;
  showStores: () => void;
  follow: () => void;
}) {
  const { today, data } = model.view!;
  const [progress, setProgress] = useState('');
  const [review, setReview] = useState(plan.review);
  const [confirm, setConfirm] = useState(false);
  const [suggest, setSuggest] = useState(false);
  const [notice, notify] = useState('');
  const k = kpis(plan.stores);
  const previous = plan.basedOn ? model.view!.state.plans.find((x) => x.id === plan.basedOn) : null;
  const exportPlan = () =>
    downloadText(
      'execution-plan-' + plan.day + '.txt',
      [
        plan.name,
        scopeLabel(plan.filters),
        'Entry ' + plan.day + ' · Review ' + plan.reviewDay,
        'Snapshot ' + plan.asOf,
        plan.stores.map((s) => s.name).join(', '),
        'Listing ' + pct(k.listing) + ' · Stockouts ' + pct(k.stockout),
        ...keys.map((key) => names[key] + '\n' + plan[key]),
        ...plan.progress.map((p) => p.at + ' · ' + p.author + '\n' + p.body),
        'Review\n' + plan.review,
        plan.archivedAt ? 'Ended ' + plan.archivedAt : planLabels[computeDsrPlanStatus(plan, today)],
      ].join('\n\n'),
    );
  return (
    <Dialog title="Execution plan" close={close} model={model} wide>
      <div className="stack">
        <div className="op-head">
          <div className="op-title">
            <h2>{plan.name}</h2>
            <span className="op-detail">
              {plan.createdBy} · {dateLabel(plan.day, true)} · Review {dateLabel(plan.reviewDay, true)}
            </span>
            {previous && <small>Follow-up to {previous.name}</small>}
          </div>
          <PlanBadge plan={plan} today={today} />
          <button className="icon" title="Download plan" aria-label="Download plan" onClick={exportPlan}>
            <Download size={17} />
          </button>
        </div>
        <div className="scope-receipt">
          <span className="op-detail">Recorded scope · {dateLabel(plan.asOf, true)}</span>
          <h3>{scopeLabel(plan.filters)}</h3>
          <div className="op-head">
            <p className="op-detail">
              {k.stores} stores · Listing {pct(k.listing)} · Quarter stockouts {pct(k.stockout)}
            </p>
            <button className="op-link" onClick={showStores}>
              <MapPin size={14} /> Open store list <ArrowRight size={14} />
            </button>
          </div>
          <BrandScope stores={plan.stores} />
        </div>
        <div className="op-grid">
          {['listing', 'stockout'].map((side) => (
            <div className="stack dense" key={side}>
              {keys
                .filter((k) => k.startsWith(side))
                .map((key) => (
                  <div key={key}>
                    <strong>{names[key]}</strong>
                    <p className="text-block">{plan[key]}</p>
                  </div>
                ))}
            </div>
          ))}
        </div>
        <div className="op-head op-divider">
          <h3>Progress · {plan.progress.length}</h3>
          <button className="op-link" onClick={() => setSuggest(!suggest)}>
            <Sparkles size={14} />
            {suggest ? 'Hide suggestions' : 'Suggest next steps'}
          </button>
        </div>
        {suggest && <div className="op-help">{followUp(plan, scopedStores(data, plan.filters))}</div>}
        {plan.progress.map((p, i) => (
          <div className="timeline-item" key={i}>
            <small>
              {dateLabel(p.at, true)} · {p.author}
            </small>
            <p className="text-block">{p.body}</p>
          </div>
        ))}
        {!plan.archivedAt && (
          <form
            className="op-line"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await model.send({ type: 'progress', id: plan.id, body: progress })) {
                setProgress('');
                notify('Progress saved.');
              }
            }}
          >
            <input
              aria-label="Progress update"
              className="op-input"
              style={{ flex: '1 1 230px' }}
              placeholder="Record a visit, delivery or constraint"
              value={progress}
              required
              maxLength={8000}
              onChange={(e) => setProgress(e.target.value)}
            />
            <button className="op-btn" disabled={!progress.trim() || model.busy}>
              Add progress
            </button>
          </form>
        )}
        <div className="op-divider stack dense">
          <h3>Plan review</h3>
          {plan.reviewAt && (
            <small>
              {plan.reviewBy} · {dateLabel(plan.reviewAt, true)}
            </small>
          )}
          {plan.archivedAt ? (
            <p className="text-block">{plan.review}</p>
          ) : (
            <>
              <textarea
                aria-label="Plan review"
                maxLength={8000}
                value={review}
                placeholder="What changed? Record the results, exceptions and next action."
                onChange={(e) => {
                  setReview(e.target.value);
                  notify('');
                  setConfirm(false);
                }}
              />
              <div className="op-head">
                <small>
                  {!plan.review
                    ? 'Save a review to enable ending the plan.'
                    : review !== plan.review
                      ? 'Save your changes before ending.'
                      : 'Review saved'}
                </small>
                <button
                  className="op-btn"
                  disabled={!review.trim() || model.busy || review === plan.review}
                  onClick={async () => {
                    const v = await model.send({ type: 'review', id: plan.id, body: review });
                    if (v) {
                      setReview(review.trim());
                      notify('Review saved.');
                    }
                  }}
                >
                  Save review
                </button>
              </div>
            </>
          )}
          {notice && (
            <span className="good-text" role="status">
              {notice}
            </span>
          )}
        </div>
        {confirm && (
          <div className="op-help op-head">
            Ended plans cannot be changed.
            <div className="op-line">
              <button className="op-link" onClick={() => setConfirm(false)}>
                Cancel
              </button>
              <button
                className="op-btn danger"
                disabled={model.busy}
                onClick={async () => {
                  if (await model.send({ type: 'end', id: plan.id })) {
                    setConfirm(false);
                    notify('Plan ended.');
                  }
                }}
              >
                Confirm end
              </button>
            </div>
          </div>
        )}
        <div className="modal-footer">
          {!plan.archivedAt ? (
            <button
              className="op-btn"
              style={{ marginRight: 'auto' }}
              onClick={() => setConfirm(true)}
              disabled={!plan.review || review !== plan.review || model.busy}
            >
              End plan
            </button>
          ) : (
            <small style={{ marginRight: 'auto' }}>
              <Lock size={13} /> Ended {dateLabel(plan.archivedAt, true)}
            </small>
          )}
          <button className="op-btn" onClick={follow}>
            New follow-up
          </button>
          <button className="primary" onClick={close}>
            Done
          </button>
        </div>
      </div>
    </Dialog>
  );
}
