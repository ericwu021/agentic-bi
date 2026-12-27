import { useState, type ReactNode } from 'react';
import { ArrowUpRight, Check, X } from 'lucide-react';
import { money, num, only, pct } from '@/lib/operations/common';
import type { ProductFilter } from '@/lib/operations/reportViews';
import { Filter, Pages, SortHead, sortRows } from './Operations';

export function ProductFilters({
  data,
  scope,
  onChange,
}: {
  data: { brand: string; product: string }[];
  scope: ProductFilter;
  onChange: (s: ProductFilter) => void;
}) {
  return (
    <>
      <Filter
        name="Brand"
        items={only(data.map((x) => x.brand))}
        empty="All brands"
        value={scope.brand}
        change={(brand) => onChange({ brand, product: '' })}
      />
      <Filter
        name="Product"
        items={only(data.filter((x) => !scope.brand || x.brand === scope.brand).map((x) => x.product))}
        empty="All products"
        value={scope.product}
        change={(product) => onChange({ ...scope, product })}
      />
    </>
  );
}
type Cell = 'count' | 'rate' | 'cash' | 'amount' | 'points' | 'price' | 'value';
export type Column = [string, string, Cell?];
export const cell = (n: number | null, style: Cell = 'count') =>
  n == null
    ? '—'
    : style === 'rate'
      ? pct(n)
      : style === 'cash'
        ? money(n)
        : style === 'amount'
          ? money(n, 2)
          : style === 'price'
            ? money(n, 1)
            : style === 'points'
              ? (n > 0 ? '+' : '') + n.toFixed(2) + ' pp'
              : style === 'value'
                ? n.toFixed(1)
                : num(n);
export function ReportTable<T extends { label: string }>({
  title,
  first,
  rows,
  columns,
  selected,
  pick,
  help,
  sortBy,
  tools,
  limit = 10,
  empty = 'No matching observations.',
  small = false,
}: {
  title: string;
  first: string;
  rows: T[];
  columns: Column[];
  selected?: string;
  pick?: (key: string, r: T) => void;
  help?: ReactNode;
  sortBy?: string;
  tools?: ReactNode;
  limit?: number;
  empty?: string;
  small?: boolean;
}) {
  const [sort, order] = useState<[string, boolean]>([sortBy ?? columns[0][0], true]),
    [page, go] = useState(0);
  const current = Math.min(page, Math.max(0, Math.ceil(rows.length / limit) - 1));
  const ranked = sortRows(rows, sort);
  const head = (field: string, label: string) => (
    <SortHead
      key={field}
      label={label}
      field={field}
      sort={sort}
      onSort={(s) => {
        go(0);
        order(s);
      }}
    />
  );
  return (
    <section className="panel facet">
      <div className="op-head">
        <div className="op-title">
          <h2>{title}</h2>
          {help && <p className="op-detail">{help}</p>}
        </div>
        {tools}
      </div>
      {ranked.length ? (
        <>
          <div className="op-scroll">
            <table aria-label={title}>
              <thead>
                <tr>
                  {head('label', first)}
                  {columns.map(([key, title]) => head(key, title))}
                </tr>
              </thead>
              <tbody>
                {ranked.slice(current * limit, current * limit + limit).map((row) => {
                  const active = selected === row.label;
                  return (
                    <tr key={row.label} className={active ? 'is-selected' : ''}>
                      <td>
                        {pick ? (
                          <button
                            aria-pressed={active}
                            className="op-link"
                            onClick={() => pick(active ? '' : row.label, row)}
                          >
                            {row.label}
                            {active ? <X size={13} /> : <ArrowUpRight size={12} />}
                          </button>
                        ) : (
                          row.label
                        )}
                        {small && Number(row['n' as keyof T]) < 100 && (
                          <span className="tag warn">Low sample</span>
                        )}
                      </td>
                      {columns.map(([key, , style]) => (
                        <td key={key}>{cell(row[key as keyof T] as number | null, style)}</td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pages length={ranked.length} page={current} size={limit} change={go} />
        </>
      ) : (
        <p className="op-empty">{empty}</p>
      )}
    </section>
  );
}
export function Bars({
  items,
  select,
  selected,
  percent = false,
}: {
  items: { label: string; amount: number; caption: string }[];
  select: (label: string) => void;
  selected?: string;
  percent?: boolean;
}) {
  const max = Math.max(...items.map((x) => Math.abs(x.amount)), 0.00001);
  return (
    <div className="facet-bars">
      {items.map(({ label, amount, caption }) => (
        <button
          key={label}
          aria-pressed={label === selected}
          onClick={() => select(label === selected ? '' : label)}
        >
          <span>
            {label} {label === selected && <Check size={13} />}
          </span>
          <div className="bar-value">
            <div className="mix-bar">
              <span
                style={{
                  width: pct(Math.abs(amount) / max),
                  background: amount < 0 ? '#ce674a' : undefined,
                }}
              />
            </div>
            <small>{caption}</small>
          </div>
          <b>{percent ? pct(amount) : money(amount, 2)}</b>
        </button>
      ))}
    </div>
  );
}
