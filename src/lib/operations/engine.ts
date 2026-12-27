import type { Supplements } from './adapters';
import { z } from 'zod';
import type { ReportId } from '../catalog';
import type { Fact } from '../data/sample';
import { allow } from '../access';
import { Problem } from '../problem';
import { clock, requireThat, roster, shortText } from './common';
import { type FieldState, type FieldData, fieldData, seedField, applyPlan, planCommand } from './field';
import { type MarketData, marketData } from './o2o';
import { type OrderState, applyOrder, refreshOrders, seedOrders, orderCommand } from './orders';
import { type QState, applyQ, advanceVotes, qCommand } from './q';
import { seedQ } from './qSeed';

export const areaSchema = z.enum(['q', 'delivery', 'replenish']);
export type Area = z.infer<typeof areaSchema>;
export type Data = { q: null; delivery: MarketData; replenish: FieldData };
export type Saved = { q: QState; delivery: OrderState; replenish: FieldState };
export type Commands = {
  q: z.infer<typeof qCommand>;
  delivery: z.infer<typeof orderCommand>;
  replenish: z.infer<typeof planCommand>;
};
export type RecordSet<A extends Area> = { rev: number; state: Saved[A] };
export type View<A extends Area> = RecordSet<A> & {
  today: string;
  data: Data[A];
  area: A;
  version: string;
};
export type Inputs = {
  extra?: Supplements;
  workspace?: string;
  rows: Fact[];
  sample: boolean;
  asOf: string;
  reports: ReportId[];
  version: string;
};
const envelope = z.strictObject({
  rev: z.number().int().nonnegative(),
  version: z.string().min(1).max(128),
  actor: shortText,
  command: z.unknown(),
});
export function areaFrom(url: URL, enabled: ReportId[]): Area {
  const a = areaSchema.safeParse(url.searchParams.get('area'));
  if (!a.success) throw new Problem(400, 'Unknown workspace.');
  if (a.data !== 'q') allow(enabled, a.data);
  else requireThat(enabled.length > 0, 'Access unavailable.', 403);
  return a.data;
}
export function recordKey(area: Area, input: Inputs) {
  return [
    'v2.2',
    area,
    input.workspace ? 'workspace.' + input.workspace : input.version,
    [...input.reports].sort().join('.'),
  ].join('-');
}
export function prepare(area: Area, input: Inputs): Data[Area] {
  if (area === 'q') return null;
  allow(input.reports, area);
  return area === 'delivery'
    ? marketData(input.rows, input.asOf, input.sample, input.extra)
    : fieldData(input.rows, input.asOf, input.sample, input.extra);
}
export function transition(
  area: Area,
  data: Data[Area],
  { sample, version }: Pick<Inputs, 'sample' | 'version'>,
  stored: RecordSet<Area> | undefined,
  body?: unknown,
  now = new Date(),
) {
  const parsed = body === undefined ? undefined : envelope.safeParse(body);
  if (parsed && !parsed.success) throw new Problem(400, 'Invalid action. Reload and try again.');
  const action = parsed?.data;
  if (action)
    requireThat(
      action.version === version,
      'The underlying data or access scope changed. Reload before saving.',
      409,
    );
  const c = clock(action?.actor ?? roster[0].name, now);
  const state = stored
    ? structuredClone(stored.state)
    : area === 'delivery'
      ? seedOrders(data as MarketData, c)
      : area === 'replenish'
        ? seedField(data as FieldData, c)
        : seedQ(sample, c);
  const rev = stored?.rev ?? 0;
  let changed = !stored;
  if (area === 'delivery' && refreshOrders(state as OrderState, data as MarketData, c)) changed = true;
  if (area === 'q' && advanceVotes(state as QState, c)) changed = true;
  if (action) {
    requireThat(
      rev === action.rev,
      'Someone changed this workspace. Reload the latest version before saving.',
      409,
    );
    requireThat(
      area === 'q' ||
        (area === 'replenish' &&
          (data as FieldData).stores.some((x) => x.rep === action.actor && x.rep !== 'Unassigned')) ||
        roster.some((x) => x.name === action.actor),
      'Choose an available member.',
    );
    try {
      if (area === 'q') {
        applyQ(state as QState, qCommand.parse(action.command), c);
        advanceVotes(state as QState, c);
      } else if (area === 'delivery')
        applyOrder(state as OrderState, orderCommand.parse(action.command), c, data as MarketData);
      else applyPlan(state as FieldState, planCommand.parse(action.command), c, data as FieldData);
    } catch (e) {
      if (e instanceof z.ZodError) throw new Problem(400, 'Check the required fields and values.');
      throw e;
    }
    changed = true;
  }
  const record = { state, rev: rev + Number(changed) };
  return { record, changed, view: { ...record, today: c.today, area, data, version } };
}
