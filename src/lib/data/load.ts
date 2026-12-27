import { readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import Papa from 'papaparse';
import { dimensions, reportIds, reports, shift, type Dimension, type ReportId } from '../catalog';
import { isMoney } from '../analysis/money';
import { Problem } from '../problem';
import { sample, required, extras, type Field, type Fact } from './sample';

function invalid(message: string): never {
  throw new Problem(422, message);
}
export function parseCsv(text: string): Fact[] {
  const rows = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), {
    delimiter: ',',
    skipEmptyLines: 'greedy',
  });
  if (rows.errors.length) invalid('Check CSV quoting and delimiters.');
  const [names, ...data] = rows.data;
  if (!names || !data.length || data.length > 100000) invalid('Supply between 1 and 100,000 rows.');
  const known = new Set<string>([...required, ...extras]);
  if (names.some((n) => !known.has(n)) || new Set(names).size !== names.length)
    invalid('Use unique column names from the data contract.');
  for (const name of required) if (!names.includes(name)) invalid(`Missing column ${name}.`);
  const keys = new Set<string>();
  return data.map((row, i) => {
    const line = i + 2;
    if (row.length !== names.length) invalid(`Wrong number of fields in record ${line}.`);
    const fact = {} as Fact;
    names.forEach((k, n) => {
      const value = row[n].trim();
      if (k === 'day') {
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
          !Number.isFinite(Date.parse(value)) ||
          shift(value, 0) !== value
        )
          invalid(`Invalid day in record ${line}.`);
        fact.day = value;
      } else if (dimensions.some((d) => d === k)) {
        if (!value || value.length > 72 || /[\x00-\x1f\x7f]/.test(value) || /^[=@+\-]/.test(value))
          invalid(`Invalid ${k} in record ${line}.`);
        fact[k as Dimension] = value;
      } else {
        const money = isMoney(k);
        if (!(money ? /^\d{1,9}(\.\d{1,2})?$/ : /^\d{1,9}$/).test(value))
          invalid(`Invalid ${k} in record ${line}.`);
        fact[k as Exclude<Field, Dimension | 'day'>] = Number(value);
      }
    });
    const key = JSON.stringify([fact.day, ...dimensions.map((d) => fact[d])]);
    if (keys.has(key)) invalid(`Duplicate day and dimension combination in record ${line}.`);
    keys.add(key);
    if (
      fact.units < fact.orders ||
      (!fact.units && fact.revenue !== 0) ||
      (!fact.orders && fact.units !== 0) ||
      (fact.capacity != null && fact.capacity < fact.orders) ||
      (fact.visits != null && fact.visits < fact.orders) ||
      (fact.market != null && fact.market < fact.revenue) ||
      (fact.shipped != null && fact.received != null && fact.received > fact.shipped) ||
      (fact.traced != null && fact.received != null && fact.traced > fact.received) ||
      (fact.listed ?? 0) > 1 ||
      (fact.in_stock ?? 0) > (fact.listed ?? 1)
    )
      invalid(`Inconsistent measures in record ${line}.`);
    return fact;
  });
}
export function describe(rows: Fact[], source: string) {
  if (!rows.length) invalid('The dataset is empty.');
  const dates = Array.from(new Set(rows.map((row) => String(row.day)))).sort();
  if (dates.length < 14 || dates.some((day, i) => i > 0 && shift(dates[i - 1], 1) !== day))
    invalid('Supply at least 14 consecutive days without gaps.');
  const asOf = dates.at(-1)!;
  const options = Object.fromEntries(
    dimensions.map((d) => [d, [...new Set(rows.map((r) => String(r[d])))].sort()]),
  ) as Record<Dimension, string[]>;
  for (const d of dimensions) if (options[d].length > 500) invalid(`Use 500 or fewer values for ${d}.`);
  for (const [child, parent] of [
    ['product', 'category'],
    ['location', 'region'],
  ] as const) {
    const parents = new Map<string, string>();
    for (const row of rows) {
      const key = String(row[child]),
        value = String(row[parent]);
      if (parents.has(key) && parents.get(key) !== value)
        invalid(`Each ${child} must belong to one ${parent}.`);
      parents.set(key, value);
    }
  }
  const fields = Object.keys(rows[0]) as Field[];
  const available = reportIds.filter(
    (r) =>
      reports[r].fields.every((f) => fields.includes(f as Field)) &&
      (r !== 'delivery' || options.channel.includes('Delivery')),
  );
  const days = ([7, 14, 28] as const).filter((n) => dates.length >= 2 * n);
  const version = createHash('sha256').update(JSON.stringify(rows)).digest('hex').slice(0, 12);
  return { fields, asOf, source, available, options, days, version };
}
export type DataInfo = ReturnType<typeof describe>;
export async function load() {
  const file = process.env.BI_DATA_FILE?.trim();
  if (!file) {
    const rows = sample();
    return { rows, ...describe(rows, 'Synthetic data') };
  }
  try {
    const s = await stat(file);
    if (!s.isFile() || s.size > 20 * 1024 * 1024) invalid('Supply a CSV file of at most 20 MiB.');
    const rows = parseCsv(await readFile(file, 'utf8'));
    return { rows, ...describe(rows, 'Local CSV') };
  } catch (e) {
    if (e instanceof Problem) throw e;
    return invalid('The configured CSV could not be read. Check BI_DATA_FILE and restart.');
  }
}
export function selectedReports(setting: string | undefined, allowed: readonly ReportId[]): ReportId[] {
  if (!setting?.trim()) return [...allowed];
  const selected = setting.split(',').map((x) => x.trim());
  if (selected.some((id) => !reportIds.some((valid) => id === valid)))
    throw new Problem(503, 'Unknown report in the server policy.');
  return allowed.filter((r) => selected.includes(r));
}
