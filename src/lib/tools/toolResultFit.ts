/** Trim the largest detail array first. Preserve totals, complete rows and an explicit coverage note. */
export const TOOL_RESULT_MAX_CHARS = 55_000;

export const TRUNCATION_NOTE_KEY = 'truncation';

const DEFAULT_HINT = 'Use narrower filters or a shorter period for the remaining rows.';

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Seg = string | number;

function splitJson(text: string): { prefix: string; value: Json; indent: number } | null {
  const tryParse = (from: number) => {
    try {
      return JSON.parse(text.slice(from)) as Json;
    } catch {
      return undefined;
    }
  };
  let start = 0;
  let value = tryParse(0);
  if (value === undefined) {
    const head = text.slice(0, 600);
    const i = head.search(/[{[]/);
    if (i <= 0) return null;
    value = tryParse(i);
    if (value === undefined) return null;
    start = i;
  }
  if (value === null || typeof value !== 'object') return null;
  const body = text.slice(start, start + 2_000);
  const indent = /\n {2}\S/.test(body) ? 2 : /\n\t/.test(body) ? 1 : 0;
  return { prefix: text.slice(0, start), value, indent };
}

const stringify = (v: Json, indent: number) =>
  indent ? JSON.stringify(v, null, indent === 1 ? '\t' : indent) : JSON.stringify(v);

function largest(value: Json): { path: Seg[]; kind: 'array' | 'string'; size: number } | null {
  let best: { path: Seg[]; kind: 'array' | 'string'; size: number } | null = null;
  const walk = (v: Json, path: Seg[]): number => {
    if (v === null || typeof v !== 'object') {
      const n = typeof v === 'string' ? v.length + 2 : String(v).length;
      if (typeof v === 'string' && v.length > 2_000 && (!best || n > best.size))
        best = { path, kind: 'string', size: n };
      return n;
    }
    if (Array.isArray(v)) {
      let n = 2;
      v.forEach((x, i) => (n += walk(x, [...path, i]) + 1));
      if (v.length > 1 && (!best || n > best.size)) best = { path, kind: 'array', size: n };
      return n;
    }
    let n = 2;
    for (const [k, x] of Object.entries(v)) n += k.length + 4 + walk(x, [...path, k]);
    return n;
  };
  walk(value, []);
  return best;
}

function getAt(root: Json, path: Seg[]): Json {
  let cur: Json = root;
  for (const p of path) cur = (cur as Record<string | number, Json>)[p as never];
  return cur;
}

function setAt(root: Json, path: Seg[], v: Json): void {
  const parent = getAt(root, path.slice(0, -1)) as Record<string | number, Json>;
  parent[path[path.length - 1] as never] = v;
}

const label = (path: Seg[]) =>
  path.length ? path.map((p) => (typeof p === 'number' ? `item ${p + 1}` : p)).join(' › ') : 'result';

export function fitToolResult(text: string, opts: { max?: number; hint?: string } = {}): string {
  const max = opts.max ?? TOOL_RESULT_MAX_CHARS;
  if (!Number.isSafeInteger(max) || max < 1) throw new RangeError('Invalid result limit');
  if (text.length <= max) return text;
  const hint = opts.hint ?? DEFAULT_HINT;

  const parsed = splitJson(text);
  if (parsed) {
    const { prefix, indent } = parsed;
    let value: Json = parsed.value;
    const cut = new Map<string, { path: Seg[]; kind: 'array' | 'string'; total: number; kept: number }>();
    const render = () => {
      const notes = Array.from(cut.values()).map((c) =>
        c.kind === 'array'
          ? `${label(c.path)} shows the first ${c.kept} of ${c.total} items in the original order.`
          : `${label(c.path)} shows the first ${c.kept} of ${c.total} characters.`,
      );
      if (!notes.length) return prefix + stringify(value, indent);
      const note = [...notes, hint];
      const out: Json = Array.isArray(value)
        ? { result: value, [TRUNCATION_NOTE_KEY]: note }
        : { ...(value as Record<string, Json>), [TRUNCATION_NOTE_KEY]: note };
      return prefix + stringify(out, indent);
    };
    let out = render();
    for (let round = 0; round < 60 && out.length > max; round++) {
      const big = largest(value);
      if (!big) break;
      const key = JSON.stringify(big.path);
      const node = big.path.length ? getAt(value, big.path) : value;
      const over = out.length - max;
      if (big.kind === 'array' && Array.isArray(node)) {
        const prev = cut.get(key);
        const total = prev?.total ?? node.length;
        const apply = (keep: number) => {
          cut.set(key, { path: big.path, kind: 'array', total, kept: keep });
          if (big.path.length) setAt(value, big.path, node.slice(0, keep));
          else value = node.slice(0, keep);
          return render().length <= max;
        };
        let lo = 1;
        let hi = node.length - 1;
        if (!apply(lo)) {
          out = render();
          continue;
        }
        while (lo < hi) {
          const mid = Math.ceil((lo + hi) / 2);
          if (apply(mid)) lo = mid;
          else hi = mid - 1;
        }
        apply(lo);
      } else if (big.kind === 'string' && typeof node === 'string') {
        const keep = Math.max(500, node.length - over - 400);
        if (keep >= node.length) break;
        const prev = cut.get(key);
        cut.set(key, { path: big.path, kind: 'string', total: prev?.total ?? node.length, kept: keep });
        setAt(value, big.path, `${node.slice(0, keep)}…`);
      } else break;
      out = render();
    }
    if (out.length <= max) return out;
  }

  const note = '\n[Truncated from ' + text.length + ' characters. ' + hint + ']';
  if (parsed) {
    const summary = JSON.stringify({ [TRUNCATION_NOTE_KEY]: note.trim() });
    return summary.length <= max ? summary : max >= 4 ? 'null' : '0';
  }
  if (note.length >= max) return note.slice(0, max);
  const head = text.slice(0, max - note.length);
  const nl = head.lastIndexOf('\n');
  return (nl > head.length * 0.8 ? head.slice(0, nl) : head) + note;
}
