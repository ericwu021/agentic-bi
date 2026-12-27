import { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, X } from 'lucide-react';
import {
  metrics,
  labels,
  reports,
  groupDimensions,
  groups,
  format,
  type Board,
  type Group,
  type Dimension,
  type MetricId,
  type Segment,
  type Filters,
} from '@/lib/catalog';
import { buildDrillRows, drillCollapsedKey, type DrillPathItem } from '@/lib/analysis/productDrillTree';
import { Delta } from './Trend';
export default function Breakdown({
  board,
  metric,
  filter,
}: {
  board: Board;
  metric: MetricId;
  filter: (next: Filters) => void;
}) {
  const report = reports[board.scope.report];
  const [group, setGroup] = useState<Group>(report.group);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [sortKey, setSort] = useState<MetricId | null>(null);
  const [asc, setAsc] = useState(false);
  const focus = board.scope.filters;
  const order = sortKey ?? metric;
  const levels: readonly Dimension[] = groupDimensions[group];
  const more = report.keys.filter((k) => k !== metric);
  const base = levels[0];
  const rows = buildDrillRows<Segment, Dimension>({
    levels,
    topRows: board.breakdown[base],
    topLevel: base,
    expanded,
    focus: null,
    keyOf: (r) => r.key,
    sort: (items) =>
      [...items].sort((a, b) => {
        const n = a.current[order],
          m = b.current[order];
        if (n == null || m == null) return n == null && m == null ? 0 : n == null ? 1 : -1;
        return (n - m) * (asc ? 1 : -1) || a.key.localeCompare(b.key, 'en');
      }),
    childrenOf: (level, path) => ({
      rows: board.breakdown[level].filter((r) => !path.length || r.parent === path.at(-1)?.key),
      loading: false,
      error: null,
    }),
  });
  function toggle(key: string, selected: boolean) {
    const set = new Set(expanded),
      id = selected ? drillCollapsedKey(key) : key;
    if (set.has(id)) set.delete(id);
    else set.add(id);
    setExpanded(set);
  }
  function choose(path: DrillPathItem<Dimension>[]) {
    const last = path.at(-1)!;
    const next = { ...focus };
    const clear = next[last.level] === last.key;
    for (const level of levels) delete next[level];
    for (const part of clear ? path.slice(0, -1) : path) next[part.level] = part.key;
    filter(next);
  }
  function header(id: MetricId) {
    return (
      <th key={id} aria-sort={order === id ? (asc ? 'ascending' : 'descending') : 'none'}>
        <button
          title={metrics[id].formula}
          onClick={() => {
            setAsc(order === id ? !asc : false);
            setSort(id);
          }}
        >
          {metrics[id].label}
          {id === order && (asc ? <ArrowUp size={13} /> : <ArrowDown size={13} />)}
        </button>
      </th>
    );
  }
  return (
    <section className="panel breakdown">
      <div className="panel-top">
        <h2>Breakdown</h2>
        <label className="select small">
          {labels[base]}
          <ChevronDown size={14} />
          <select
            aria-label="Group by"
            value={group}
            onChange={(e) => {
              setGroup(e.target.value as Group);
              setExpanded(new Set());
            }}
          >
            {groups.map((g) => (
              <option key={g} value={g}>
                {labels[groupDimensions[g][0]]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>{labels[base]}</th>
              {header(metric)}
              <th>Change</th>
              {more.map(header)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              if (!r.row) return null;
              const isPicked = focus[r.level] === r.key;
              return (
                <tr key={r.nodeKey} className={r.depth ? 'child' : ''}>
                  <td>
                    <div className="tree-name" style={{ paddingLeft: r.depth * 20 }}>
                      {r.expandable && (
                        <button
                          className="icon"
                          onClick={() => toggle(r.nodeKey, r.selected)}
                          aria-label={(r.expanded ? 'Collapse ' : 'Expand ') + r.key}
                          aria-expanded={r.expanded}
                        >
                          {r.expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                        </button>
                      )}
                      <button className="row-link" aria-pressed={isPicked} onClick={() => choose(r.path)}>
                        {r.key}
                        {isPicked && <X size={13} />}
                      </button>
                    </div>
                  </td>
                  <td>
                    <strong>{format(metric, r.row.current[metric])}</strong>
                  </td>
                  <td>
                    <Delta metric={metric} pair={r.row} />
                  </td>
                  {more.map((k) => (
                    <td key={k}>{format(k, r.row!.current[k])}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th>Total</th>
              <td>{format(metric, board.current[metric])}</td>
              <td>
                <Delta metric={metric} pair={board} />
              </td>
              {more.map((k) => (
                <td key={k}>{format(k, board.current[k])}</td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
