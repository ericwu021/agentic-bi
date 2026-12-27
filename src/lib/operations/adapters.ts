import type { DetailId } from './reportViews';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import Papa from 'papaparse';
import { z } from 'zod';
import { Problem } from '../problem';
import { cents } from '../analysis/money';
import type { OpenSnapshot } from '../data/duckSnapshotStore';
import type { Fact } from '../data/sample';
import type { ReportId } from '../catalog';
import { channels, type Ad } from './o2o';
import { requireThat } from './common';
import type { Area, Inputs } from './engine';

const label = z
  .string()
  .trim()
  .min(1)
  .max(72)
  .regex(/^(?![=@+\-])[^\x00-\x1f\x7f]+$/);
const cash = z
  .string()
  .regex(/^\d{1,9}(\.\d{1,2})?$/)
  .transform(Number);
const count = z
  .string()
  .regex(/^\d{1,9}$/)
  .transform(Number);
const store = z.strictObject({ location: label, rep: label, account: label, tag: label });
const campaign = z.strictObject({
  day: z.iso.date(),
  product: label,
  channel: z.enum(channels),
  name: label,
  spend: cash,
  attributed: cash,
  impressions: count,
  clicks: count,
  popularity: count,
});
const stock = z.strictObject({ day: z.iso.date(), location: label, product: label, on_hand: count });
export interface Supplements {
  stores?: Map<string, z.output<typeof store>>;
  campaigns?: Map<string, Ad[]>;
  inventory?: Map<string, number>;
}
function parse<T>(text: string, format: z.ZodType<T>, label: string) {
  const { data, errors } = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), {
    delimiter: ',',
    skipEmptyLines: 'greedy',
  });
  const [fields, ...records] = data;
  requireThat(
    !errors.length &&
      fields &&
      new Set(fields).size === fields.length &&
      records.length >= 1 &&
      records.length <= 100000,
    'Check ' + label + ' CSV headers, size and delimiters.',
  );
  return records.map((row, i) => {
    const entry = format.safeParse(Object.fromEntries(fields.map((k, n) => [k, row[n]?.trim()])));
    requireThat(
      row.length === fields.length && entry.success,
      'Check ' + label + ' CSV record ' + (i + 2) + '.',
    );
    return entry.data;
  });
}
export function readStores(text: string, rows: Fact[]) {
  const stores: NonNullable<Supplements['stores']> = new Map();
  const allowed = new Set(rows.map((r) => r.location));
  for (const r of parse(text, store, 'store')) {
    requireThat(
      !stores.has(r.location) && allowed.has(r.location),
      'The store file needs one record per location.',
    );
    stores.set(r.location, r);
  }
  requireThat(stores.size === allowed.size, 'The store file is missing locations.');
  return stores;
}
/** Keep a spend ledger in cents at the delivery sales grain. */
export function readCampaigns(text: string, rows: Fact[]) {
  const ledger = new Map<string, number>(),
    seen = new Set<string>();
  const campaigns: NonNullable<Supplements['campaigns']> = new Map();
  for (const r of rows)
    if (r.channel === 'Delivery') {
      const key = JSON.stringify([r.day, r.product]);
      ledger.set(key, (ledger.get(key) ?? 0) + cents(r.spend ?? 0));
    }
  for (const { day, product, ...r } of parse(text, campaign, 'campaign')) {
    const key = JSON.stringify([day, product]),
      id = JSON.stringify([key, r.channel, r.name]);
    requireThat(
      !seen.has(id) && ledger.has(key),
      'Match each campaign record to one day and product without duplicate ads.',
    );
    requireThat(r.clicks <= r.impressions, 'Campaign clicks cannot exceed impressions.');
    seen.add(id);
    const bucket = campaigns.get(key) ?? [];
    bucket.push(r);
    campaigns.set(key, bucket);
    ledger.set(key, ledger.get(key)! - cents(r.spend));
  }
  requireThat(
    [...ledger.values()].every((v) => v === 0),
    'Campaign spend must match Delivery spend for each day and product.',
  );
  return campaigns;
}
export function readStock(text: string, rows: Fact[], asOf: string) {
  const result: NonNullable<Supplements['inventory']> = new Map();
  const latest = new Map(
    rows
      .filter((r) => r.day === asOf && r.channel === 'Delivery')
      .map((r) => [JSON.stringify([r.location, r.product]), r]),
  );
  for (const r of parse(text, stock, 'inventory')) {
    const key = JSON.stringify([r.location, r.product]),
      item = latest.get(key);
    requireThat(
      item && r.day === asOf && !result.has(key),
      'Use one inventory snapshot per store and product on the latest Delivery date.',
    );
    requireThat(
      item.in_stock === undefined || !!item.in_stock === r.on_hand > 0,
      'Inventory conflicts with the in-stock flag.',
    );
    result.set(key, r.on_hand);
  }
  return result;
}
async function csv(file: string) {
  try {
    const metadata = await stat(file);
    requireThat(
      metadata.isFile() && metadata.size <= 20 * 1024 * 1024,
      'Each supplemental CSV must be at most 20 MiB.',
    );
    return await readFile(file, 'utf8');
  } catch (e) {
    if (e instanceof Problem) throw e;
    throw new Problem(422, 'Check the configured supplemental CSV path.');
  }
}
type Snapshot = Pick<OpenSnapshot, 'facts' | 'version' | 'source' | 'asOf'>;
const cache = new WeakMap<Snapshot, Map<string, Promise<Inputs>>>();
/** All files in a snapshot stay fixed until the snapshot is refreshed. */
export async function workflowInputs(
  s: Snapshot,
  reports: ReportId[],
  area: Area | DetailId,
): Promise<Inputs> {
  const base = {
    reports,
    version: s.version,
    asOf: s.asOf,
    rows: s.facts,
    sample: s.source === 'Synthetic data',
  };
  if (base.sample) return base;
  const settings = {
    stores:
      area === 'replenish' || area === 'stores' || area === 'trace'
        ? process.env.BI_STORE_FILE?.trim()
        : undefined,
    campaigns: area === 'delivery' ? process.env.BI_CAMPAIGN_FILE?.trim() : undefined,
    inventory:
      area === 'delivery' || (area === 'trace' && reports.includes('delivery'))
        ? process.env.BI_INVENTORY_FILE?.trim()
        : undefined,
  };
  const workspace = process.env.BI_WORKSPACE_ID?.trim();
  requireThat(
    !workspace || /^[a-zA-Z0-9_-]{1,64}$/.test(workspace),
    'Use 1–64 letters, digits, underscores or hyphens for BI_WORKSPACE_ID.',
  );
  const k = JSON.stringify([area, reports, settings, workspace]);
  let cached = cache.get(s);
  if (!cached) {
    cached = new Map();
    cache.set(s, cached);
  }
  const old = cached.get(k);
  if (old) return old;
  const pending = (async () => {
    const extra: Supplements = {};
    const fingerprint = createHash('sha256').update(s.version);
    const read = async (file: string) => {
      const text = await csv(file);
      fingerprint.update('\n').update(text);
      return text;
    };
    if (settings.stores) extra.stores = readStores(await read(settings.stores), s.facts);
    if (settings.campaigns) extra.campaigns = readCampaigns(await read(settings.campaigns), s.facts);
    if (settings.inventory) extra.inventory = readStock(await read(settings.inventory), s.facts, s.asOf);
    return {
      ...base,
      extra,
      workspace,
      version: Object.keys(extra).length ? fingerprint.digest('hex').slice(0, 12) : s.version,
    };
  })();
  cached.set(k, pending);
  try {
    return await pending;
  } catch (error) {
    cached.delete(k);
    throw error;
  }
}
