export const reportIds = [
  'business',
  'delivery',
  'stores',
  'trace',
  'omni',
  'replenish',
  'social',
] as const;
export type ReportId = (typeof reportIds)[number];
export const dimensions = ['region', 'category', 'channel', 'location', 'product'] as const;
export type Dimension = (typeof dimensions)[number];
export type Unit = 'usd' | 'count' | 'rate' | 'price';
type Metric = { label: string; unit: Unit; formula: string; lower?: boolean };
export const metrics = {
  revenue: { label: 'Revenue', unit: 'usd', formula: 'Total sales value in USD.' },
  orders: {
    label: 'Orders',
    unit: 'count',
    formula: 'Total orders attributed to one product and one channel each.',
  },
  units: { label: 'Units sold', unit: 'count', formula: 'Sum of units sold.' },
  ticket: { label: 'Avg. order value', unit: 'price', formula: 'Revenue divided by orders.' },
  spend: { label: 'Ad spend', unit: 'usd', formula: 'Total advertising cost for the selected channel.' },
  costRatio: {
    label: 'Cost ratio',
    unit: 'rate',
    formula: 'Advertising spend divided by revenue.',
    lower: true,
  },
  conversion: { label: 'Conversion', unit: 'rate', formula: 'Orders divided by visits.' },
  headroom: {
    label: 'Open capacity',
    unit: 'count',
    formula: 'Order capacity minus fulfilled orders. This gives an upper bound.',
  },
  utilization: {
    label: 'Utilization',
    unit: 'rate',
    formula: 'Orders divided by estimated order capacity.',
  },
  visits: { label: 'Visits', unit: 'count', formula: 'Total product visits across locations.' },
  shipped: { label: 'Shipped', unit: 'count', formula: 'Units dispatched in each shipment cohort.' },
  received: {
    label: 'Received',
    unit: 'count',
    formula: 'Units confirmed as received from those shipments.',
  },
  traced: { label: 'Scanned', unit: 'count', formula: 'Units with a confirmed scan in those shipments.' },
  traceRate: { label: 'Trace rate', unit: 'rate', formula: 'Scanned units divided by shipped units.' },
  share: {
    label: 'Market share',
    unit: 'rate',
    formula: 'Revenue divided by category market revenue across disjoint segments.',
  },
  market: {
    label: 'Market size',
    unit: 'usd',
    formula: 'Market revenue for the selected segments, including own revenue.',
  },
  price: { label: 'Unit price', unit: 'price', formula: 'Revenue divided by units sold.' },
  availability: {
    label: 'Availability',
    unit: 'rate',
    formula: 'In-stock observations divided by listed observations.',
  },
  gaps: {
    label: 'Stockouts',
    unit: 'count',
    formula: 'Listed observations with no stock. Each product, location and channel counts once per day.',
    lower: true,
  },
  coverage: {
    label: 'Listing rate',
    unit: 'rate',
    formula: 'Listed observations divided by all eligible observations.',
  },
  unlisted: {
    label: 'Listing gaps',
    unit: 'count',
    formula: 'Number of eligible observations without a listing.',
    lower: true,
  },
  sentiment: {
    label: 'Positive share',
    unit: 'rate',
    formula: 'Positive mentions divided by all mentions, including neutral feedback.',
  },
  mentions: { label: 'Mentions', unit: 'count', formula: 'Total positive, neutral and negative mentions.' },
  positive: { label: 'Positive', unit: 'count', formula: 'Count of positive mentions.' },
  negative: { label: 'Negative', unit: 'count', formula: 'Count of negative mentions.', lower: true },
} as const satisfies Record<string, Metric>;
export type MetricId = keyof typeof metrics;
export const groups = ['places', 'products', 'channels'] as const;
export type Group = (typeof groups)[number];
export const groupDimensions = {
  places: ['region', 'location'],
  products: ['category', 'product'],
  channels: ['channel'],
} as const;
type Report = {
  name: string;
  description: string;
  keys: readonly MetricId[];
  group: Group;
  question: string;
  fields: readonly string[];
};
export const reports: Record<ReportId, Report> = {
  business: {
    name: 'Overview',
    description: 'Revenue, volume and order economics',
    keys: ['revenue', 'orders', 'units', 'ticket'],
    group: 'products',
    question: 'What drove the change in revenue?',
    fields: [],
  },
  delivery: {
    name: 'O2O',
    description: 'Keyword trends, investment, cost ratios and smart work orders',
    keys: ['revenue', 'spend', 'costRatio', 'conversion'],
    group: 'products',
    question: 'Which category has the highest cost ratio?',
    fields: ['spend', 'visits'],
  },
  stores: {
    name: 'Store potential',
    description: 'Order capacity and utilization across locations',
    keys: ['headroom', 'utilization', 'visits', 'conversion'],
    group: 'places',
    question: 'Which location has the most open capacity?',
    fields: ['capacity', 'visits'],
  },
  trace: {
    name: 'Product flow',
    description: 'Shipment cohorts from dispatch to confirmed scan',
    keys: ['shipped', 'received', 'traced', 'traceRate'],
    group: 'places',
    question: 'Where is the trace rate lowest by region?',
    fields: ['shipped', 'received', 'traced'],
  },
  omni: {
    name: 'Market insights',
    description: 'Share and growth across channels',
    keys: ['share', 'market', 'revenue', 'price'],
    group: 'channels',
    question: 'Which channel leads in market share?',
    fields: ['market'],
  },
  replenish: {
    name: 'Replenishment',
    description: 'Listing coverage and product availability',
    keys: ['availability', 'gaps', 'coverage', 'unlisted'],
    group: 'places',
    question: 'Which locations should we restock first?',
    fields: ['listed', 'in_stock'],
  },
  social: {
    name: 'Social listening',
    description: 'Customer feedback and sentiment mix',
    keys: ['sentiment', 'mentions', 'positive', 'negative'],
    group: 'products',
    question: 'Which product has the most negative mentions?',
    fields: ['positive', 'negative', 'neutral'],
  },
};
export const workspacePages = ['q', 'notebook', 'mcp', 'access'] as const;
export type Page = ReportId | (typeof workspacePages)[number];
export const labels: Record<Dimension, string> = {
  region: 'Region',
  location: 'Location',
  product: 'Product',
  category: 'Category',
  channel: 'Channel',
};
export const isReport = (s: string): s is ReportId => (reportIds as readonly string[]).includes(s);
const workspaceNames: Record<(typeof workspacePages)[number], string> = {
  q: 'Project Mgt',
  notebook: 'Notebook',
  mcp: 'MCP tools',
  access: 'Data & access',
};
export const pageName = (page: Page) => (isReport(page) ? reports[page].name : workspaceNames[page]);

export const pageTitle = (page: Page) => pageName(page) + ' · Agentic BI';

export function reportIdFromPath(pathname: string | undefined): Page | null {
  const path = (pathname ?? '').split('/').filter(Boolean);
  if (path.length !== 1) return null;
  let slug = path[0];
  try {
    slug = decodeURIComponent(slug).toLowerCase();
  } catch {
    return null;
  }
  if (slug === 'o2o') return 'delivery';
  if (slug === 'replenishment') return 'replenish';
  return isReport(slug) || workspacePages.some((p) => p === slug) ? (slug as Page) : null;
}
export type Filters = Partial<Record<Dimension, string>>;
export type Scope = { report: ReportId; days: 7 | 14 | 28; filters: Filters };
export type Values = Partial<Record<MetricId, number | null>>;
export type Pair = { current: Values; previous: Values };
export type Segment = Pair & { key: string; parent?: string };
export type WindowInfo = { from: string; to: string; previousFrom: string; previousTo: string };
export type Board = Pair & {
  scope: Scope;
  window: WindowInfo;
  source: string;
  version: string;
  count: number;
  previousCount: number;
  series: Array<Pair & { day: string; prior: string }>;
  breakdown: Record<Dimension, Segment[]>;
};
export type Workspace = {
  reports: ReportId[];
  mcpReports: ReportId[];
  httpEnabled: boolean;
  model: boolean;
  source: string;
  version: string;
  asOf: string;
  options: Record<Dimension, string[]>;
  days: Array<7 | 14 | 28>;
};
export function format(id: MetricId, n: number | null | undefined, short = false): string {
  if (n == null || !Number.isFinite(n)) return '—';
  const unit = metrics[id].unit;
  if (unit === 'rate') return (n * 100).toFixed(1) + '%';
  const money = unit === 'price' || unit === 'usd';
  return new Intl.NumberFormat('en-US', {
    ...(money ? { style: 'currency', currency: 'USD' } : {}),
    notation: short && Math.abs(n) >= 1000 ? 'compact' : 'standard',
    minimumFractionDigits: unit === 'price' ? 2 : 0,
    maximumFractionDigits: unit === 'price' ? 2 : short ? 1 : 0,
  }).format(n);
}
export function change(id: MetricId, pair: Pair) {
  const cur = pair.current[id],
    prev = pair.previous[id];
  if (cur == null || prev == null) return null;
  if (metrics[id].unit === 'rate') return (cur - prev) * 100;
  return prev === 0 ? null : ((cur - prev) / Math.abs(prev)) * 100;
}
export function formatChange(id: MetricId, n: number | null) {
  if (n == null) return '—';
  const a = Math.abs(n).toFixed(1);
  return (Number(a) === 0 ? '' : n > 0 ? '+' : '−') + a + (metrics[id].unit === 'rate' ? ' pp' : '%');
}
export function shift(day: string, offset: number) {
  return new Date(Date.parse(day + 'T00:00:00Z') + 86400000 * offset).toISOString().slice(0, 10);
}
export function prettyDate(day: string, year = false) {
  return new Date(day + 'T00:00:00Z').toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    ...(year ? { year: 'numeric' } : {}),
  });
}
