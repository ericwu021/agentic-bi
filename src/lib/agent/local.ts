import {
  change,
  format,
  formatChange,
  metrics,
  reports,
  prettyDate,
  type Dimension,
  type MetricId,
  type Scope,
} from '../catalog';
import type { Bridge } from '../tools/adHocMcpBridge';
import type { Evidence, summarize, breakdown, explainGrowth } from '../tools/registry';
import type { rankStores } from '../data/replenish';
import { Problem } from '../problem';

const aliases: Record<MetricId, RegExp> = {
  revenue: /\b(revenue|sales|growth|turnover)\b/i,
  orders: /\borders?\b/i,
  units: /\bunits?\b|volume/i,
  ticket: /order value|aov|basket/i,
  spend: /spend|ad cost/i,
  costRatio: /cost ratio|ad efficiency/i,
  conversion: /conversion/i,
  headroom: /open capacity|headroom|potential/i,
  utilization: /utili[sz]ation/i,
  visits: /visits?|traffic/i,
  shipped: /ship(ped|ment)/i,
  received: /recei(ved|pt)/i,
  traced: /scans?|scanned/i,
  traceRate: /trace rate|traceability/i,
  share: /market share/i,
  market: /market size|total market/i,
  price: /unit price|price per unit/i,
  availability: /availability|in.stock/i,
  gaps: /stock.?out/i,
  coverage: /listing rate|coverage/i,
  unlisted: /listing gaps?|unlisted/i,
  sentiment: /positive share|sentiment/i,
  mentions: /mentions?|feedback/i,
  positive: /positive/i,
  negative: /negative/i,
};
function detectMetric(q: string, scope: Scope) {
  const keys = reports[scope.report].keys;
  const priority: MetricId[] = [
    'ticket',
    'sentiment',
    'negative',
    'positive',
    'costRatio',
    'traceRate',
    'share',
    'price',
    'unlisted',
    'conversion',
  ];
  const matches = [...priority, ...keys].find((k) => keys.includes(k) && aliases[k].test(q));
  return matches;
}
function dimension(q: string): Dimension | undefined {
  if (/categor(y|ies)/i.test(q)) return 'category';
  if (/location|store/i.test(q)) return 'location';
  if (/region|area/i.test(q)) return 'region';
  if (/product|item|sku/i.test(q)) return 'product';
  if (/channel/i.test(q)) return 'channel';
}
const signedMoney = (n: number) => (n < 0 ? '−' : n > 0 ? '+' : '') + format('revenue', Math.abs(n));
export type Step = (label: string) => void;
export type LocalAnswer = {
  answer: string;
  interpretation?: string;
  generated?: boolean;
  modelUnavailable?: boolean;
  evidence: Evidence[];
  status: 'answered' | 'clarify';
};
export async function localAnalysis(
  bridge: Bridge,
  scope: Scope,
  question: string,
  step: Step = () => {},
): Promise<LocalAnswer> {
  const { report } = scope;
  const evidence: Evidence[] = [];
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    step(name);
    const e = await bridge.call(name, args);
    evidence.push(e);
    return e.output;
  };
  const m = reports[report];
  const clarify = (answer: string): LocalAnswer => ({ answer, evidence: [], status: 'clarify' });
  const found = detectMetric(question, scope);
  const dim = dimension(question);
  const restock =
    report === 'replenish' && /replenish|priority|prioriti[sz]e|restock|refill/i.test(question);
  const overview = /\b(overall|summary|summari[sz]e|overview|performance|key metrics|what changed)\b/i.test(
    question,
  );
  if (
    !found &&
    !restock &&
    !overview &&
    !/(top|highest|lowest|which|best|worst|rank|trend|compare).*(region|location|category|product|channel|day|store)/i.test(
      question,
    )
  ) {
    return clarify(
      `I can compare ${m.keys.map((k) => metrics[k].label.toLowerCase()).join(', ')} in this view. Try “${m.question}”`,
    );
  }
  const id = found ?? m.keys[0];
  const summary = (await call('summarize_' + report)) as ReturnType<typeof summarize>;
  const value = summary.current[id];
  if (value == null)
    return {
      status: 'clarify',
      answer:
        'No current value is available. Check the period and filters, or try a metric with a nonzero denominator.',
      evidence,
    };
  const delta = change(id, summary);
  const head = `${metrics[id].label} ${delta === null ? 'was ' + format(id, value) + '. A relative comparison is unavailable.' : delta === 0 ? 'held at ' + format(id, value) + '.' : (delta > 0 ? 'rose ' : 'fell ') + formatChange(id, Math.abs(delta)).replace('+', '') + ' to ' + format(id, value) + ' versus the previous ' + scope.days + ' days.'}`;
  const result = (body: string): LocalAnswer => ({ answer: body, evidence, status: 'answered' });
  if (restock) {
    const { locations } = (await call('prioritize_locations', { limit: 3 })) as {
      locations: Awaited<ReturnType<typeof rankStores>>;
    };
    return result(
      locations.length
        ? `Review ${locations[0].location} first. The priority score reflects observed listing and stock gaps.\n\n` +
            locations.map((r, i) => `${i + 1}. ${r.location} — ${r.reason}.`).join('\n')
        : 'No listing or stock gaps were recorded for this selection.',
    );
  }
  const trend = /trend|daily|by day|which (date|day)|peak|lowest day|highest day/i.test(question);
  const lowest = /low(est|er)?|bottom|least|smallest|fewest/i.test(question);
  if (trend) {
    const { days } = (await call('trend_' + report, { metric: id })) as {
      days: Array<{ date: string; current: number | null }>;
    };
    const best = days
      .filter((day) => day.current != null)
      .sort((a, b) => (lowest ? 1 : -1) * (a.current! - b.current!))[0];
    if (!best) return result(head);
    return result(
      `${head}\n\nThe ${lowest ? 'lowest' : 'highest'} daily value was ${format(id, best.current)} on ${prettyDate(best.date)}. The evidence includes each day and its comparison date.`,
    );
  }
  if (
    report === 'business' &&
    id === 'revenue' &&
    !dim &&
    /dr[io]ve|driven|drove|change|growth|why|explain|contribut|break down/i.test(question)
  ) {
    try {
      const split = (await call('explain_growth')) as ReturnType<typeof explainGrowth>;
      const contributor = split.contributions[0];
      const pct = contributor?.netShare;
      const direction = split.change >= 0 ? 'increase' : 'decline';
      const attribution =
        contributor && split.change !== 0
          ? `${contributor.name} had the largest impact (${signedMoney(contributor.delta)}), ${pct != null && pct < 0 ? 'offsetting ' : 'accounting for '}${(Math.abs(pct ?? 0) * 100).toFixed(1)}% of the net ${direction}.`
          : 'There was no net change across categories.';
      return result(
        `${head}\n\n${attribution}\n\nVolume contributed ${signedMoney(split.volumeContribution)}. Price and mix contributed ${signedMoney(split.priceContribution)}.`,
      );
    } catch (e) {
      if (e instanceof Problem && e.status === 422) return result(head + ' ' + e.message);
      throw e;
    }
  }
  if (dim || /leads?|most|top|highest|lowest|largest|rank/i.test(question)) {
    const by = dim ?? 'category';
    const sort = lowest
      ? 'lowest'
      : /growth|grew|gained|change|increase/i.test(question)
        ? 'change'
        : 'highest';
    const data = (await call('rank_' + report, { metric: id, by, sort, limit: 3 })) as ReturnType<
      typeof breakdown
    >;
    const top = data.segments[0];
    if (!top) return result(head + ' There are no comparable groups in this selection.');
    const display = (n: number | null) =>
      sort === 'change' && n != null
        ? metrics[id].unit === 'rate'
          ? formatChange(id, n * 100)
          : (n > 0 ? '+' : '') + format(id, n)
        : format(id, n);
    const wording =
      id === 'negative' || id === 'positive' ? id + ' mentions' : metrics[id].label.toLowerCase();
    const criterion =
      sort === 'change'
        ? 'largest change in'
        : id === 'negative' ||
            id === 'positive' ||
            id === 'mentions' ||
            id === 'units' ||
            id === 'orders' ||
            id === 'visits'
          ? sort === 'lowest'
            ? 'fewest'
            : 'most'
          : sort;
    return result(
      `${top.name} had the ${criterion} ${wording}.` +
        '\n\n' +
        data.segments
          .map((r, i) => `${i + 1}. ${r.name}  ·  ${display(sort === 'change' ? r.difference : r.current)}`)
          .join('\n'),
    );
  }
  return result(
    overview && !found
      ? m.keys
          .map(
            (k) =>
              `${metrics[k].label}  ${format(k, summary.current[k])}  (${formatChange(k, change(k, summary))})`,
          )
          .join('\n')
      : head + '\n\n' + metrics[id].formula,
  );
}
