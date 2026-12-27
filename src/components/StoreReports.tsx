import { useState } from 'react';
import { ArrowRight, MapPin } from 'lucide-react';
import { dateLabel, group, monthLabel, only, money, num, pct, ratio } from '@/lib/operations/common';
import {
  allItems,
  allTerritories,
  productMatch,
  productivity,
  territoryMatch,
  traceTotals,
  type StoreView,
  type Territory,
  type TraceView,
} from '@/lib/operations/reportViews';
import { Filter, Stats } from './Operations';
import { Bars, ProductFilters, ReportTable, type Column } from './ReportTables';
import { preview } from './edition';
const fields: Column[] = [
  ['stores', 'Stores'],
  ['perStore', 'Sales / store / day', 'amount'],
  ['daily', 'Daily sales', 'amount'],
  ['listed', 'Listed'],
  ['listing', 'Listing rate', 'rate'],
  ['stockout', 'Stockout rate', 'rate'],
];
function Active({
  territory,
  reset,
  change,
}: {
  territory: Territory;
  reset: () => void;
  change: (s: Territory) => void;
}) {
  return (
    <div className="op-line">
      <MapPin size={15} className="blue" />
      {!Object.values(territory).some(Boolean) && <span className="op-detail">All territories</span>}
      {Object.entries(territory).map(
        ([id, label]) =>
          label && (
            <button className="op-btn" key={id} onClick={() => change({ ...territory, [id]: '' })}>
              {label} ×
            </button>
          ),
      )}
      <button className="op-link" onClick={reset}>
        Clear filters
      </button>
    </div>
  );
}
export function StorePotential({ data, field }: { data: StoreView; field: boolean }) {
  const [scope, select] = useState(allItems);
  const [territory, change] = useState(allTerritories);
  const [line, setLine] = useState('');
  const input = data.stores.flatMap((s) => s.lines);
  const stores = data.stores.filter((s) => territoryMatch(s, territory));
  const current = productivity(stores, scope, data);
  const by = (dim: keyof Territory) =>
    group(
      data.stores.filter((s) => territoryMatch(s, territory, dim)),
      (s) => s[dim],
    ).map(([label, rs]) => ({ label, ...productivity(rs, scope, data) }));
  const tags = by('tag');
  const total = (s: typeof scope) => productivity(stores, s, data);
  const target = (key: keyof Territory) => (label: string) => {
    change({ ...territory, [key]: label });
    setLine('');
  };
  const products = group(
    input.filter((r) => productMatch(r, scope)),
    (r) => r.product,
  ).map(([label, rs]) => ({ label, brand: rs[0].brand, ...total({ brand: rs[0].brand, product: label }) }));
  const list = stores.map((s) => ({ label: s.name, ...productivity([s], scope, data) }));
  const reset = () => {
    select(allItems);
    change(allTerritories);
    setLine('');
  };
  const columns = data.rates ? fields : fields.slice(0, 3);
  const params = new URLSearchParams({
    territory: territory.region,
    account: territory.account,
    tag: territory.tag,
    brand: scope.brand || products.find((p) => p.label === scope.product)?.brand || '',
    ...(preview ? { view: 'replenish' } : {}),
  });
  return (
    <>
      <div className="op-head">
        <div className="op-filters">
          <ProductFilters data={input} scope={scope} onChange={select} />
          <Filter
            name="Store tag"
            items={tags.map((t) => t.label)}
            value={territory.tag}
            empty="All tags"
            change={target('tag')}
          />
        </div>
        <Active {...{ territory, reset, change }} />
      </div>
      <Stats
        items={[
          ['Eligible stores', num(current.stores), 'Fixed for product filters'],
          ['Sales / store / day', money(current.perStore, 2), data.days + ' observed days'],
          ['Listing rate', pct(current.listing), 'Stores with a listing'],
          [
            'Stockout rate',
            pct(current.stockout),
            !data.rates
              ? 'No availability data'
              : scope.product
                ? 'Out-of-stock store days'
                : 'Choose a single product',
          ],
        ]}
      />
      <div className="facet-pair store-tags">
        <section className="panel facet">
          <div className="op-head">
            <div className="op-title">
              <h2>Sales per store per day</h2>
              <span className="op-detail">Choose a tag to inspect its assortment.</span>
            </div>
          </div>
          <Bars
            selected={territory.tag}
            select={target('tag')}
            items={tags.map((x) => ({
              label: x.label,
              amount: x.perStore ?? 0,
              caption: x.stores + ' stores',
            }))}
          />
        </section>
        <ReportTable
          title="Productivity by store tag"
          first="Tag"
          rows={tags}
          columns={columns}
          sortBy="perStore"
          selected={territory.tag}
          pick={target('tag')}
          help="Product filters keep the same store count within each territory."
        />
      </div>
      <ReportTable
        title="Brands & products"
        first="Product"
        rows={products}
        columns={columns.slice(1)}
        sortBy="perStore"
        help="Select a product to compare stockout rates across regions and accounts."
        selected={scope.product}
        pick={(product, r) => select({ brand: product ? r.brand : scope.brand, product })}
      />
      <div className="facet-pair">
        <ReportTable
          title="Region detail"
          first="Region"
          rows={by('region')}
          columns={columns.filter((c) => !['daily', 'listed'].includes(c[0]))}
          selected={territory.region}
          pick={target('region')}
        />
        <ReportTable
          title="Account detail"
          first="Account"
          rows={by('account')}
          columns={columns.filter((c) => !['daily', 'listed'].includes(c[0]))}
          selected={territory.account}
          pick={target('account')}
        />
      </div>
      <ReportTable
        title="Stores in scope"
        first="Store"
        rows={list}
        columns={columns.slice(1)}
        selected={line}
        pick={setLine}
        tools={
          field ? (
            <a className="op-link" href={(preview ? '' : '/replenish') + '?' + params}>
              Plan replenishment <ArrowRight size={13} />
            </a>
          ) : null
        }
      />
      {line && (
        <ReportTable
          title={line + ' · Assortment'}
          first="Product"
          rows={products.map((p) => ({
            label: p.label,
            ...productivity(
              stores.filter((s) => s.name === line),
              { brand: p.brand, product: p.label },
              data,
            ),
          }))}
          columns={columns.slice(1)}
        />
      )}
      <p className="op-detail">
        {data.sample ? 'Synthetic Delivery sales' : 'Local sales'} · {dateLabel(data.from, true)} –{' '}
        {dateLabel(data.asOf, true)}. Daily productivity uses sales across observed days. Store counts
        include all eligible stores in the selected territory.
      </p>
    </>
  );
}
const traceFields: Column[] = [
  ['shipped', 'Dispatched'],
  ['received', 'Received'],
  ['scanned', 'Scanned'],
  ['traceRate', 'Scan rate', 'rate'],
  ['unreceived', 'In transit'],
  ['unscanned', 'Awaiting scan'],
];
const trade: Column[] = [
  ['received', 'Received'],
  ['receivers', 'Receiving stores'],
  ['units', 'Sold'],
  ['sellers', 'Selling stores'],
  ['revenue', 'Sell-through', 'cash'],
];
export function ProductFlow({ data }: { data: TraceView }) {
  const [scope, select] = useState(allItems);
  const [territory, change] = useState(allTerritories);
  const [month, setMonth] = useState('');
  const [store, setStore] = useState('');
  const [query, find] = useState('');
  const [channel, choose] = useState('');
  const [mode, view] = useState('ship');
  const link = (dim: keyof Territory) => (v: string) => {
    change({ ...territory, [dim]: v });
    setStore('');
  };
  const base = data.rows.filter(
    (r) => (!month || month === r.month) && (!channel || channel === r.channel) && productMatch(r, scope),
  );
  const filtered = base.filter((r) => territoryMatch(r, territory));
  const shown = filtered.filter((r) => !store || store === r.name);
  const summary = traceTotals(shown);
  const table = (items: typeof base, dim: 'region' | 'account' | 'tag' | 'name' | 'product') =>
    group(items, (r) => r[dim]).map(([label, rows]) => ({ label, ...traceTotals(rows) }));
  const tableFor = (dim: keyof Territory) =>
    table(
      base.filter((r) => territoryMatch(r, territory, dim)),
      dim,
    );
  const cols = mode === 'ship' ? traceFields : trade;
  const reset = () => {
    change(allTerritories);
    select(allItems);
    setStore('');
    setMonth('');
    choose('');
    find('');
  };
  const locationNames = new Set(shown.map((r) => r.name));
  const stock = data.stock.filter((r) => locationNames.has(r.name) && productMatch(r, scope));
  return (
    <>
      <div className="op-head">
        <div className="op-filters">
          <Filter
            name="Month"
            items={only(data.rows.map((r) => r.month)).map((m) => [m, monthLabel(m)])}
            value={month}
            empty="All months"
            change={setMonth}
          />
          <ProductFilters
            data={data.rows}
            scope={scope}
            onChange={(s) => {
              select(s);
              setStore('');
            }}
          />
          <Filter
            name="Channel"
            items={only(data.rows.map((r) => r.channel))}
            value={channel}
            empty="All channels"
            change={choose}
          />
        </div>
        <div className="op-subnav">
          <button aria-pressed={mode === 'ship'} onClick={() => view('ship')}>
            Dispatch & receipt
          </button>
          <button aria-pressed={mode === 'sales'} onClick={() => view('sales')}>
            Store sell-through
          </button>
        </div>
      </div>
      <div className="op-head">
        <Active
          territory={territory}
          reset={reset}
          change={(v) => {
            change(v);
            setStore('');
          }}
        />
        {store && (
          <button className="op-link" onClick={() => setStore('')}>
            {store} ×
          </button>
        )}
      </div>
      {mode === 'ship' ? (
        <Stats
          items={[
            ['Dispatched', num(summary.shipped), 'Shipment units'],
            ['Received', num(summary.received), num(summary.unreceived) + ' units in transit'],
            ['Scanned', num(summary.scanned), num(summary.unscanned) + ' received without scan'],
            ['Scan rate', pct(summary.traceRate), 'Scanned ÷ dispatched'],
          ]}
        />
      ) : (
        <Stats
          items={[
            ['Store receipts', num(summary.received), summary.receivers + ' receiving stores'],
            ['Units sold', num(summary.units), summary.sellers + ' selling stores'],
            ['Sell-through', money(summary.revenue), 'Sales in the selected period'],
            [
              'Sales per selling store',
              money(ratio(summary.revenue, summary.sellers)),
              'Distinct stores with sales',
            ],
          ]}
        />
      )}
      <ReportTable
        title="Product detail"
        first="Product"
        rows={table(shown, 'product')}
        columns={cols}
        selected={scope.product}
        pick={(product) => select({ ...scope, product })}
        help={
          mode === 'ship'
            ? 'Follow each shipment cohort from dispatch through receipt and scan.'
            : 'Receipts and sales are separate events in the period.'
        }
      />
      <div className="facet-pair">
        {(['region', 'account'] as const).map((dim) => (
          <ReportTable
            key={dim + mode}
            title={dim === 'region' ? 'Receiving regions' : 'Accounts'}
            first={dim === 'region' ? 'Region' : 'Account'}
            rows={tableFor(dim)}
            columns={mode === 'ship' ? cols.slice(0, 4) : cols}
            selected={territory[dim]}
            pick={link(dim)}
            help={
              dim === 'region'
                ? 'Select a region to narrow the account list.'
                : 'Select an account to narrow the region list.'
            }
          />
        ))}
      </div>
      <ReportTable
        title="Store list"
        first="Store"
        rows={table(filtered, 'name').filter((r) =>
          r.label.toLowerCase().includes(query.trim().toLowerCase()),
        )}
        columns={cols}
        selected={store}
        pick={setStore}
        tools={
          <input
            type="search"
            aria-label="Search flow stores"
            placeholder="Find a store"
            value={query}
            onChange={(e) => find(e.target.value)}
          />
        }
      />
      {data.stock.length > 0 && (
        <ReportTable
          title="Delivery stock & penetration"
          first="Store · product"
          rows={stock.map((r) => ({
            label: r.name + ' · ' + r.product,
            daily: r.daily,
            delivery: r.delivery,
            penetration: ratio(r.delivery, r.daily),
            stock: r.stock,
            units: r.units,
            cover: r.cover,
          }))}
          columns={[
            ['daily', 'Daily sales', 'amount'],
            ['delivery', 'Daily delivery sales', 'amount'],
            ['penetration', 'Delivery share', 'rate'],
            ['stock', 'On hand'],
            ['units', 'Daily units', 'value'],
            ['cover', 'Days of cover', 'value'],
          ]}
          help={
            'Latest stock as of ' +
            dateLabel(data.asOf, true) +
            ' · Uses up to 30 days of sales for selected stores and products. Month and channel filters apply to the movement tables.'
          }
        />
      )}
    </>
  );
}
