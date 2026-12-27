/** Show the selected branch, keep ancestors open and allow direct switching between sibling leaves. */
export interface DrillPathItem<L extends string> {
  level: L;
  key: string;
}

export interface DrillSlice<R> {
  rows: R[];
  loading: boolean;
  error: string | null;
}

export interface DrillVisibleRow<R, L extends string> {
  row: R | null;
  level: L;

  key: string;

  path: Array<DrillPathItem<L>>;

  nodeKey: string;
  depth: number;

  expandable: boolean;

  forced: boolean;
  selected: boolean;

  expanded: boolean;

  note: string | null;

  topRank: number | null;
}

export const DRILL_LOADING_NOTE = 'Loading…';

export const drillNodeKey = <L extends string>(path: Array<DrillPathItem<L>>) =>
  path.map((p) => `${p.level}:${encodeURIComponent(p.key)}`).join('/');

export const drillCollapsedKey = (nodeKey: string) => `${nodeKey}#collapsed`;

export function buildDrillRows<R, L extends string>(opts: {
  levels: readonly L[];

  topRows: R[];
  topLevel: L;

  topLoading?: boolean;

  topError?: string | null;

  focus: Array<DrillPathItem<L>> | null;
  expanded: Set<string>;
  keyOf: (row: R) => string;

  sort: (rows: R[]) => R[];

  childrenOf: (level: L, path: Array<DrillPathItem<L>>) => DrillSlice<R>;
}): Array<DrillVisibleRow<R, L>> {
  const { levels, focus, expanded, keyOf, sort, childrenOf } = opts;
  const out: Array<DrillVisibleRow<R, L>> = [];
  const next = (l: L): L | null => {
    const i = levels.indexOf(l);
    return i >= 0 && i + 1 < levels.length ? levels[i + 1] : null;
  };
  const note = (path: Array<DrillPathItem<L>>, level: L, depth: number, s: { error: string | null }) => {
    out.push({
      row: null,
      level,
      key: '',
      path,
      nodeKey: `${drillNodeKey(path)}#note`,
      depth,
      expandable: false,
      forced: false,
      selected: false,
      expanded: false,
      note: s.error ? `Could not load rows. ${s.error}` : DRILL_LOADING_NOTE,
      topRank: null,
    });
  };
  const walk = (rows: R[], level: L, parent: Array<DrillPathItem<L>>, depth: number) => {
    const child = next(level);
    sort(rows).forEach((row, i) => {
      const key = keyOf(row);
      const path = [...parent, { level, key }];
      const nodeKey = drillNodeKey(path);
      const isOpen = !!child && expanded.has(nodeKey);
      out.push({
        row,
        level,
        key,
        path,
        nodeKey,
        depth,
        expandable: !!child,
        forced: false,
        selected: false,
        expanded: isOpen,
        note: null,
        topRank: depth === 0 ? i : null,
      });
      if (!child || !isOpen) return;
      const s = childrenOf(child, path);
      if (s.rows.length) walk(s.rows, child, path, depth + 1);
      else if (s.loading || s.error) note(path, child, depth + 1, s);
    });
  };

  if (!focus || !focus.length) {
    if (opts.topLoading) note([], opts.topLevel, 0, { error: opts.topError ?? null });
    else walk(opts.topRows, opts.topLevel, [], 0);
    return out;
  }

  for (let depth = 0; depth < focus.length; depth += 1) {
    const { level, key } = focus[depth];
    const parent = focus.slice(0, depth);
    const path = focus.slice(0, depth + 1);
    const nodeKey = drillNodeKey(path);
    const s = childrenOf(level, parent);
    const row = s.rows.find((r) => keyOf(r) === key) ?? null;
    if (!row) {
      if (s.loading || s.error) note(parent, level, depth, s);
      return out;
    }
    const isFocus = depth === focus.length - 1;
    const hasKids = !!next(level);
    if (isFocus && !hasKids) {
      sort(s.rows).forEach((sib) => {
        const sibKey = keyOf(sib);
        const sibPath = [...parent, { level, key: sibKey }];
        out.push({
          row: sib,
          level,
          key: sibKey,
          path: sibPath,
          nodeKey: drillNodeKey(sibPath),
          depth,
          expandable: false,
          forced: false,
          selected: sibKey === key,
          expanded: false,
          note: null,
          topRank: null,
        });
      });
      return out;
    }
    const open = hasKids && (!isFocus || !expanded.has(drillCollapsedKey(nodeKey)));
    out.push({
      row,
      level,
      key,
      path,
      nodeKey,
      depth,
      expandable: hasKids && isFocus,
      forced: hasKids && !isFocus,
      selected: isFocus,
      expanded: open,
      note: null,
      topRank: null,
    });
    if (isFocus && open) {
      if (opts.topLoading) note(path, opts.topLevel, depth + 1, { error: opts.topError ?? null });
      else walk(opts.topRows, opts.topLevel, path, depth + 1);
    }
  }
  return out;
}
