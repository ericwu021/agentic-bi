import { useState } from 'react';
import { ArrowRight, ChevronRight, NotebookPen, Plus, Search, StickyNote } from 'lucide-react';
import { roster, dateLabel, only, money, pct } from '@/lib/operations/common';
import {
  allStores,
  computeDsrPlanStatus,
  kpis,
  planLabels,
  priorities,
  scopedStores,
  type ExecutionPlan,
  type FieldFilter,
  type Store,
} from '@/lib/operations/field';
import {
  ActorSelect,
  Alert,
  Avatar,
  Dialog,
  Filter,
  Opening,
  Pages,
  Refresh,
  SortHead,
  Stats,
  sortRows,
  useArea,
  type ChangeTab,
} from './Operations';
import { NewPlan, PlanBadge, PlanDetail, scopeLabel } from './ExecutionPlan';

export default function Replenishment({ tab, onTab }: { tab: string; onTab: ChangeTab }) {
  const model = useArea('replenish');
  const [filters, setFilters] = useState<FieldFilter>(() => ({
    ...allStores,
    ...(typeof location !== 'undefined'
      ? {
          region: new URLSearchParams(location.search).get('territory') ?? '',
          brand: new URLSearchParams(location.search).get('brand') ?? '',
          account: new URLSearchParams(location.search).get('account') ?? '',
          tag: new URLSearchParams(location.search).get('tag') ?? '',
        }
      : {}),
  }));
  const [search, setSearch] = useState('');
  const [withNotes, setWithNotes] = useState(false);
  const [writing, setWriting] = useState(
    () => tab === 'plans' && new URLSearchParams(location.search).get('entry') === '1',
  );
  const write = (value: boolean) => {
    setWriting(value);
    if (!value) {
      const url = new URL(location.href);
      if (url.searchParams.has('entry')) {
        url.searchParams.delete('entry');
        history.replaceState(null, '', url.toString());
      }
    }
  };
  const [basedOn, setParent] = useState<ExecutionPlan>();
  const [detail, open] = useState('');
  const [selected, select] = useState<Store>();
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('');
  const [mine, setMine] = useState('');
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<[string, boolean]>(['plans', true]);
  const [storeSort, setStoreSort] = useState<[string, boolean]>(['score', true]);
  const [allPlans, showAll] = useState(true);
  if (!model.view) return <Opening model={model} />;
  const { state, data, today } = model.view;
  const { plans, notes } = state;
  const f = filters;
  const field = scopedStores(data, f);
  const s = kpis(field);
  const rows = sortRows(
    priorities(field).map((r) => ({
      ...r,
      name: r.store.name,
      region: r.store.region,
      listing: r.p.listing,
      stockout: r.p.stockout,
    })),
    storeSort,
  ).filter(
    ({ store }) =>
      [store.name, store.account, store.region, store.rep]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()) &&
      (!withNotes || notes.some((n) => n.store === store.id)),
  );
  const set = (v: Partial<FieldFilter>) => {
    setFilters({ ...filters, ...v });
    setPage(0);
  };
  const browse = (values: FieldFilter) => {
    setFilters(values);
    setSearch('');
    setWithNotes(false);
    setPage(0);
    open('');
    if (tab !== 'field') onTab('field');
    if (values.rep)
      requestAnimationFrame(() =>
        document.getElementById('store-list')?.scrollIntoView({ block: 'start' }),
      );
  };
  const people = sortRows(
    only(data.stores.map((s) => s.rep)).map((rep) => {
      const territory = scopedStores(data, { ...allStores, rep });
      const quarter =
        today.slice(0, 4) +
        '-' +
        String(1 + 3 * Math.floor((Number(today.slice(5, 7)) - 1) / 3)).padStart(2, '0') +
        '-01';
      const current = plans.filter((r) => r.filters.rep === rep && r.day >= quarter);
      return {
        rep,
        region: only(territory.map((r) => r.region)).join(', '),
        ...kpis(territory),
        plans: current.length,
        due: current.filter((r) => computeDsrPlanStatus(r, today) === 'pending_review').length,
      };
    }),
    sort,
  );
  const selectedPlan = plans.find((p) => p.id === detail);
  const list = plans.filter(
    (p) =>
      (!status || computeDsrPlanStatus(p, today) === status) &&
      (!mine ||
        (mine === 'created'
          ? p.createdBy === model.actor
          : p.filters.rep === model.actor || p.progress.some((t) => t.author === model.actor))) &&
      (allPlans ||
        ((!f.rep || f.rep === p.filters.rep) &&
          (!f.brand || p.filters.brand === f.brand) &&
          (!f.region || p.stores.some((s) => s.region === f.region)))),
  );
  const newPlan = (parent?: ExecutionPlan) => {
    model.clear();
    setParent(parent);
    open('');
    write(true);
  };
  function columns(headings: string[][], stores = false) {
    return headings.map(([field, label]) => (
      <SortHead
        field={field}
        key={field}
        label={label}
        sort={stores ? storeSort : sort}
        onSort={stores ? setStoreSort : setSort}
      />
    ));
  }
  const planList = (full: boolean) => (
    <section className="panel">
      <div className="op-head">
        <h2>
          Execution plans <small>· {full ? list.length : plans.length}</small>
        </h2>
        {full ? (
          <div className="op-line">
            <select
              aria-label="Plan status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All statuses</option>
              {Object.entries(planLabels).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
            <select
              aria-label="Plan participation"
              value={mine}
              onChange={(e) => {
                setMine(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All plans</option>
              <option value="created">Created by me</option>
              <option value="participant">I participate in</option>
            </select>
            {Object.entries(filters).some(([k, v]) => v !== allStores[k as keyof FieldFilter]) && (
              <label className="op-check">
                <input
                  type="checkbox"
                  checked={!allPlans}
                  onChange={(e) => {
                    showAll(!e.target.checked);
                    setPage(0);
                  }}
                />
                Use store filters
              </label>
            )}
          </div>
        ) : (
          <button
            className="op-link"
            onClick={() => {
              setPage(0);
              showAll(true);
              onTab('plans');
            }}
          >
            View timeline <ArrowRight size={14} />
          </button>
        )}
      </div>
      {full ? (
        <>
          {list.slice(page * 10, page * 10 + 10).map((plan) => (
            <button key={plan.id} onClick={() => open(plan.id)} className="plan-row">
              <div className="plan-day">
                {dateLabel(plan.day)}
                <small>{plan.day.slice(0, 4)}</small>
              </div>
              <div className="op-title">
                <strong>{plan.name}</strong>
                <span className="op-detail">
                  {plan.filters.rep} · {plan.filters.brand || 'All brands'} · {plan.stores.length} stores ·{' '}
                  {plan.progress.length} updates
                </span>
                <span className="op-detail">
                  Created by {plan.createdBy} · Review {dateLabel(plan.reviewDay, true)}
                </span>
              </div>
              <PlanBadge plan={plan} today={today} />
              <ChevronRight size={15} />
            </button>
          ))}
          {!list.length && (
            <div className="op-empty">
              No matching plans.{' '}
              <button
                className="op-link"
                onClick={() => {
                  setMine('');
                  setStatus('');
                  showAll(true);
                }}
              >
                Clear filters
              </button>
            </div>
          )}
          <Pages length={list.length} page={page} change={setPage} />
        </>
      ) : (
        <div className="plan-strip">
          {[...plans]
            .sort(
              (a, b) =>
                Number(computeDsrPlanStatus(b, today) === 'pending_review') -
                Number(computeDsrPlanStatus(a, today) === 'pending_review'),
            )
            .slice(0, 6)
            .map((plan) => (
              <button key={plan.id} onClick={() => open(plan.id)}>
                <div className="op-head">
                  <PlanBadge plan={plan} today={today} />
                  <small>Review {dateLabel(plan.reviewDay)}</small>
                </div>
                <strong>{plan.name}</strong>
                <small>
                  {plan.filters.rep} · {plan.stores.length} stores
                </small>
              </button>
            ))}
          {!plans.length && <p className="op-empty">Save a plan to start a timeline.</p>}
        </div>
      )}
    </section>
  );
  return (
    <div className="ops stack">
      <div className="op-head">
        <div className="op-line">
          <ActorSelect
            {...model}
            people={[
              ...roster,
              ...people
                .filter((p) => p.rep !== 'Unassigned' && !roster.some((r) => r.name === p.rep))
                .map((p) => ({ name: p.rep, role: 'Field sales' })),
            ]}
          />
          <Refresh model={model} />
        </div>
        <div className="op-line">
          <small>Through {dateLabel(data.asOf, true)}</small>
          <button className="primary" onClick={() => newPlan()}>
            <Plus size={16} /> New execution plan
          </button>
        </div>
      </div>
      <Alert model={model} />
      {tab === 'plans' ? (
        <>
          <Stats
            items={[
              ['All plans', plans.length, 'In this workspace'],
              ...Object.entries(planLabels).map(
                ([key, label]) =>
                  [label, plans.filter((p) => computeDsrPlanStatus(p, today) === key).length] as [
                    string,
                    number,
                  ],
              ),
            ]}
          />
          {planList(true)}
        </>
      ) : (
        <>
          <section className="panel">
            <header className="op-head">
              <div className="op-title">
                <h2>Field team overview</h2>
                <span className="op-detail">
                  Choose a representative to focus the store list and record a plan.
                </span>
              </div>
              {f.rep && (
                <button className="op-link" onClick={() => browse(allStores)}>
                  All representatives
                </button>
              )}
            </header>
            <div className="op-scroll">
              <table className="team-table">
                <thead>
                  <tr>
                    {columns([
                      ['rep', 'Representative'],
                      ['region', 'Region'],
                      ['stores', 'Stores'],
                      ['plans', 'Quarter plans'],
                      ['due', 'Review due'],
                      ['listing', 'Listing rate'],
                      ['stockout', 'Stockout rate'],
                    ])}
                    <th>Open</th>
                  </tr>
                </thead>
                <tbody>
                  {people.map((r) => (
                    <tr key={r.rep} className={f.rep === r.rep ? 'is-selected' : ''}>
                      <td>
                        <button className="op-link" onClick={() => browse({ ...allStores, rep: r.rep })}>
                          <Avatar name={r.rep} />
                          {r.rep}
                        </button>
                      </td>
                      <td>{r.region}</td>
                      <td>{r.stores}</td>
                      <td>
                        <button
                          className="op-link"
                          aria-label={'Plans for ' + r.rep}
                          onClick={() => {
                            setFilters({ ...allStores, rep: r.rep });
                            showAll(false);
                            setStatus('');
                            setMine('');
                            setPage(0);
                            onTab('plans');
                          }}
                        >
                          {r.plans}
                        </button>
                      </td>
                      <td>{r.due ? <span className="tag warn">{r.due} due</span> : '—'}</td>
                      <td>{pct(r.listing)}</td>
                      <td className={r.stockout && r.stockout > 0.05 ? 'bad-text' : ''}>
                        {pct(r.stockout)}
                      </td>
                      <td>
                        <button
                          className="op-btn"
                          onClick={() => browse({ ...allStores, rep: r.rep })}
                          aria-label={'View stores for ' + r.rep}
                        >
                          Stores <ChevronRight size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          {planList(false)}
          <section className="panel" id="store-list" style={{ scrollMarginTop: 12 }}>
            <header className="op-head">
              <h2>
                Store list <small>· {s.stores} in scope</small>
              </h2>
              <div className="op-line">
                <button className="op-link" onClick={() => browse(allStores)}>
                  Clear filters
                </button>
                <button className="op-btn" disabled={!field.length} onClick={() => newPlan()}>
                  <NotebookPen size={14} />
                  Write execution plan
                </button>
              </div>
            </header>
            <div className="panel-pad stack" style={{ paddingTop: 0 }}>
              <div className="op-filters store-filters">
                <Filter
                  name="Representative"
                  value={f.rep}
                  items={people.map((p) => p.rep)}
                  empty="All representatives"
                  change={(rep) => set({ rep, region: '' })}
                />
                <Filter
                  name="Brand group"
                  value={f.brand}
                  items={only(data.stores.flatMap((s) => s.lines.map((l) => l.brand)))}
                  change={(brand) => set({ brand })}
                  empty="All brands"
                />
                <Filter
                  name="Region"
                  value={f.region}
                  items={only(data.stores.map((s) => s.region))}
                  change={(region) => set({ region })}
                  empty="All regions"
                />
                <Filter
                  name="Account"
                  value={f.account}
                  items={only(data.stores.map((s) => s.account))}
                  change={(account) => set({ account })}
                  empty="All accounts"
                />
                <Filter
                  name="Store tag"
                  value={f.tag}
                  items={only(data.stores.map((s) => s.tag))}
                  change={(tag) => set({ tag })}
                  empty="All types"
                />
                <Filter
                  name="Listing state"
                  value={f.listing}
                  items={Object.entries({
                    all: 'All listings',
                    cold: 'Unlisted',
                    partial: 'Partial',
                    complete: 'Complete',
                  })}
                  change={(listing) => set({ listing: listing as FieldFilter['listing'] })}
                />
              </div>
              <div className="op-head">
                <label className="op-check">
                  <input
                    type="checkbox"
                    checked={f.todayOut}
                    onChange={(e) => set({ todayOut: e.target.checked })}
                  />
                  Current stockouts
                </label>
                <p className="op-detail">
                  Listing <strong>{pct(s.listing)}</strong> · Quarter stockouts{' '}
                  <strong>{pct(s.stockout)}</strong> · {s.todayOut} out of stock · {s.missed} unlisted
                </p>
              </div>
              <div className="op-head op-divider">
                <div className="op-line">
                  <Search size={15} />
                  <input
                    type="search"
                    aria-label="Search stores"
                    placeholder="Store or account"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(0);
                    }}
                  />
                  <label className="op-check">
                    <input
                      type="checkbox"
                      checked={withNotes}
                      onChange={(e) => {
                        setWithNotes(e.target.checked);
                        setPage(0);
                      }}
                    />
                    With notes
                  </label>
                </div>
                <small>Search and note filters only affect the list.</small>
              </div>
            </div>
            <div className="op-scroll">
              <table>
                <thead>
                  <tr>
                    {columns(
                      [
                        ['name', 'Store'],
                        ['region', 'Region'],
                        ['listing', 'Listing'],
                        ['stockout', 'Stockouts'],
                        ['score', 'Priority'],
                      ],
                      true,
                    )}
                    <th className="cell-left">Next action</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(page * 10, page * 10 + 10).map(({ store, p, score, action }) => (
                    <tr key={store.id}>
                      <td>
                        <button className="op-link" onClick={() => select(store)}>
                          {store.name}
                        </button>
                        <small>
                          {store.account} · {store.tag}
                        </small>
                      </td>
                      <td>
                        {store.region}
                        <small>{store.rep}</small>
                      </td>
                      <td>
                        {pct(p.listing)}
                        <small>
                          {p.listed} of {p.eligible}
                        </small>
                      </td>
                      <td>
                        {pct(p.stockout)}
                        <small>{p.todayOut} now</small>
                      </td>
                      <td>{score.toFixed(1)}</td>
                      <td className="wrap">{action}</td>
                      <td>
                        <button
                          className="op-btn"
                          onClick={() => select(store)}
                          aria-label={'Notes for ' + store.name}
                        >
                          <StickyNote size={13} />
                          {notes.filter((n) => n.store === store.id).length}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!rows.length && (
              <div className="op-empty">
                No matching stores.{' '}
                <button className="op-link" onClick={() => browse(allStores)}>
                  Reset store list
                </button>
              </div>
            )}
            <Pages length={rows.length} page={page} change={setPage} />
            <div className="table-note">
              Listing counts products visible on {dateLabel(data.asOf)}. Stockouts use eligible store-item
              days from {dateLabel(data.from)} to {dateLabel(data.asOf, true)}.{' '}
              {data.sample ? 'Delivery channel.' : ''}
            </div>
          </section>
        </>
      )}
      {writing && (
        <NewPlan
          model={model}
          filters={basedOn?.filters ?? filters}
          basedOn={basedOn}
          close={() => {
            write(false);
            model.clear();
          }}
          onSaved={(id) => {
            write(false);
            setStatus('');
            setMine('');
            setPage(0);
            showAll(true);
            onTab('plans');
            open(id);
          }}
        />
      )}
      {selectedPlan && (
        <PlanDetail
          key={selectedPlan.id}
          plan={selectedPlan}
          model={model}
          close={() => {
            open('');
            model.clear();
          }}
          showStores={() => browse(selectedPlan.filters)}
          follow={() => newPlan(selectedPlan)}
        />
      )}
      {selected && (
        <Dialog
          title={selected.name}
          close={() => {
            select(undefined);
            setNote('');
            model.clear();
          }}
          model={model}
        >
          <div className="stack">
            <p className="op-detail">
              {selected.rep} · {selected.region} · {selected.account} · {selected.tag}
            </p>
            <div className="op-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Status</th>
                    <th>Stockout rate</th>
                    <th>Sales</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.lines.map((l) => (
                    <tr key={l.product}>
                      <td>{l.product}</td>
                      <td>
                        <span className={'tag ' + (l.inStock ? 'good' : l.listed ? 'bad' : 'warn')}>
                          {l.inStock ? 'In stock' : l.listed ? 'Out of stock' : 'Unlisted'}
                        </span>
                      </td>
                      <td>{pct(l.quarterDays ? l.outDays / l.quarterDays : null)}</td>
                      <td>{money(l.sales)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3>Store notes</h3>
            <form
              className="stack dense"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await model.send({ type: 'note', store: selected.id, body: note })) setNote('');
              }}
            >
              <textarea
                aria-label="Store note"
                placeholder="Record a visit or delivery update"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                required
                maxLength={8000}
              />
              <div className="float-end">
                <button className="primary" disabled={model.busy || !note.trim()}>
                  Add store note
                </button>
              </div>
            </form>
            {notes
              .filter((n) => n.store === selected.id)
              .map((n) => (
                <div key={n.id} className="timeline-item">
                  <small>
                    {n.author} · {dateLabel(n.at, true)}
                  </small>
                  <p className="text-block">{n.body}</p>
                </div>
              ))}
          </div>
        </Dialog>
      )}
    </div>
  );
}
