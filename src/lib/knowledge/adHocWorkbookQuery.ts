export interface WorkbookSheet {
  name: string;
  columns: number;
  rows: Array<{ rowNo: number; cells: string[] }>;
}
/** Count matching rows over a complete sheet independently of the result page. */
export interface WorkbookQuery {
  sheet?: string | null;
  startRow?: number | null;
  rowCount?: number | null;
  rowFilter?: string | null;
  countKeywords?: string[] | null;

  matchColumns?: string[] | null;

  maxChars: number;
}

const DEFAULT_ROWS = 200;
const MAX_ROWS = 2_000;

function parseFilter(q: string): string[][] {
  return q
    .split(/\s+/)
    .map((g) =>
      g
        .split('|')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    )
    .filter((g) => g.length);
}

function matches(text: string, groups: string[][]): boolean {
  return groups.every((g) => g.some((t) => text.includes(t)));
}

const rowText = (cells: string[]) => cells.join(' | ');

function letterIndex(ref: string): number {
  let n = 0;
  for (const ch of ref.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function pickColumns(s: WorkbookSheet, wanted: string[] | null): number[] | null {
  if (!wanted?.length) return null;
  const header = s.rows[0]?.cells ?? [];
  const idx = new Set<number>();
  for (const w of wanted) {
    const t = w.trim();
    if (!t) continue;
    const exact = header.findIndex((h) => h.toLowerCase() === t.toLowerCase());
    if (exact !== -1) {
      idx.add(exact);
      continue;
    }
    if (/^[A-Za-z]{1,2}$/.test(t) && letterIndex(t) < header.length) {
      idx.add(letterIndex(t));
      continue;
    }
    header.forEach((h, i) => {
      if (h && h.toLowerCase().includes(t.toLowerCase())) idx.add(i);
    });
  }
  return Array.from(idx).sort((a, b) => a - b);
}

function matchText(cells: string[], cols: number[] | null): string {
  return (cols ? cols.map((i) => cells[i] ?? '') : cells).join(' | ').toLowerCase();
}

function columnLabel(s: WorkbookSheet, cols: number[] | null): string {
  if (!cols) return 'all columns';
  const header = s.rows[0]?.cells ?? [];
  return cols.length ? cols.map((i) => header[i] || `column ${i + 1}`).join(', ') : 'no matching columns';
}
const pct = (n: number, d: number) => (d ? `${((n / d) * 100).toFixed(1)}%` : '—');

function headerOf(s: WorkbookSheet): string | null {
  return s.rows[0] ? rowText(s.rows[0].cells) : null;
}

export function queryWorkbook(sheets: WorkbookSheet[], q: WorkbookQuery): Record<string, unknown> {
  const overview = sheets.map((s) => ({
    sheet: s.name,
    rowCount: s.rows.length,
    columnCount: s.columns,
    header: headerOf(s),
  }));
  const sheetQ = q.sheet?.trim().toLowerCase() || null;
  const picked = sheetQ
    ? sheets.filter((s) => s.name.toLowerCase() === sheetQ).length
      ? sheets.filter((s) => s.name.toLowerCase() === sheetQ)
      : sheets.filter((s) => s.name.toLowerCase().includes(sheetQ))
    : sheets;
  if (!picked.length) return { error: 'Sheet not found', sheets: overview };

  const out: Record<string, unknown> = { sheets: overview };

  const colsOf = new Map(picked.map((s) => [s, pickColumns(s, q.matchColumns ?? null)] as const));

  const keywords = (q.countKeywords ?? [])
    .map((k) => String(k).trim())
    .filter(Boolean)
    .slice(0, 40);
  if (keywords.length) {
    let nearlyAll = false;
    out.keywordCounts = picked.map((s) => {
      const cols = colsOf.get(s) ?? null;
      if (cols && !cols.length) return { sheet: s.name, error: 'No matching columns', header: headerOf(s) };
      const body = s.rows.slice(1).map((r) => matchText(r.cells, cols));
      return {
        sheet: s.name,
        columns: columnLabel(s, cols),
        bodyRows: body.length,
        counts: keywords.map((k) => {
          const groups = parseFilter(k);
          const n = body.filter((t) => matches(t, groups)).length;
          if (!cols && body.length >= 50 && n / body.length >= 0.9) nearlyAll = true;
          return { keyword: k, hits: n, share: pct(n, body.length) };
        }),
      };
    });
    out.counting =
      'Each row counts once per query. Pipes indicate alternatives and spaces require both terms.';
    if (nearlyAll) {
      out.warning =
        'One keyword matched almost every row. A repeated product name may skew the count. ' +
        'Limit matchColumns to the feedback field to check.';
    }
  }

  const filter = q.rowFilter?.trim() ? parseFilter(q.rowFilter) : null;
  const wantRows =
    Boolean(filter) || q.startRow != null || q.rowCount != null || (!keywords.length && Boolean(sheetQ));
  if (!wantRows) {
    if (!keywords.length) {
      out.hint = 'Choose a sheet, use rowFilter for matching records or countKeywords for a full count.';
    }
    return out;
  }

  const startRow = Math.max(1, Math.floor(Number(q.startRow) || 1));
  const rowCount = Math.min(MAX_ROWS, Math.max(1, Math.floor(Number(q.rowCount) || DEFAULT_ROWS)));
  let budget = Math.max(2_000, q.maxChars - JSON.stringify(out).length - 500);
  const parts: Array<Record<string, unknown>> = [];
  picked.forEach((s, idx) => {
    let sheetBudget = Math.floor(budget / (picked.length - idx));
    const header = headerOf(s);
    const cols = colsOf.get(s) ?? null;
    const candidates = s.rows.filter(
      (r) =>
        r.rowNo >= startRow &&
        (!filter || (r.rowNo !== s.rows[0]?.rowNo && matches(matchText(r.cells, cols), filter))),
    );
    const lines: string[] = [];
    for (const r of candidates) {
      if (lines.length >= rowCount) break;
      const line = `${r.rowNo}: ${rowText(r.cells)}`;
      if (line.length + 1 > sheetBudget && lines.length) break;
      lines.push(line.length > sheetBudget ? line.slice(0, Math.max(0, sheetBudget - 1)) + '…' : line);
      sheetBudget -= line.length + 1;
      budget -= line.length + 1;
    }
    const next = candidates[lines.length];
    parts.push({
      sheet: s.name,
      header: header,
      ...(filter ? { filter: q.rowFilter, columns: columnLabel(s, cols), hits: candidates.length } : {}),
      returnedRows: lines.length,
      ...(next ? { remaining: candidates.length - lines.length, nextRow: next.rowNo } : {}),
      rows: lines.join('\n'),
    });
  });
  out.data = parts;
  out.rowGuide =
    'The number before each row is its one-based source row number. Columns are separated by a pipe.';
  return out;
}
