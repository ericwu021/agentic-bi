import { shift } from '../catalog';
import { type Clock, roster, stamped } from './common';
import { type QState, type Project, type FlowNode, createNode, advanceVotes } from './q';

/** Synthetic projects include competing views, open decisions and a searchable outcome. */
export function seedQ(sample: boolean, c: Clock): QState {
  const state: QState = { people: roster.map((p) => ({ ...p })), seen: {}, projects: [] };
  if (!sample) return state;
  const [alex, maya, jordan, noor, robin] = roster.map((r) => r.name);
  const at = (n: number) => stamped(c.today, n);
  function project(id: string, name: string, goal: string, lead: string): Project {
    const p: Project = {
      id,
      name,
      goal,
      lead,
      members: [alex, maya, jordan, noor, robin],
      status: 'published',
      created: at(-32),
      createdBy: lead,
      nodes: [],
    };
    state.projects.push(p);
    return p;
  }
  const item = (
    p: Project,
    id: string,
    name: string,
    goal: string,
    parent: FlowNode | null,
    lead: string,
    members: string[],
    days: number,
  ) => {
    const n = createNode(
      p,
      id,
      name,
      goal,
      parent?.id ?? null,
      lead,
      members,
      shift(c.today, days),
      at(-8),
    );
    return n;
  };
  function pin(n: FlowNode, author: string, body: string, days: number) {
    const id = c.uid();
    n.posts.push({ id, author, body, at: at(days) });
    n.versions.push({
      no: n.versions.length + 1,
      title: n.title,
      source: 'pin',
      at: at(days),
      by: author,
      body,
      post: id,
    });
    n.status = 'active';
    n.updated = at(days);
  }
  const pilot = project(
    'availability',
    'Weekend availability pilot',
    'Keep advertised products available through the weekend without increasing the total media budget.',
    alex,
  );
  const define = item(
    pilot,
    'define',
    'Define the opportunity',
    'Agree on which locations and products to include.',
    null,
    robin,
    [alex, maya],
    -16,
  );
  const base = item(
    pilot,
    'baseline',
    'Baseline & scope',
    'Compare the same stores across two delivery windows.',
    define,
    robin,
    [maya],
    -16,
  );
  pin(
    base,
    robin,
    'Use East Point and East Park for the first test. Freeze the eligible product list before changing bids. Count availability only for listed items.',
    -19,
  );
  base.status = 'passed';
  base.votes.push({
    from: shift(c.today, -18),
    to: shift(c.today, -17),
    opened: at(-18),
    revision: 1,
    voters: [
      { name: robin, choice: 'agree', at: at(-18) },
      { name: maya, choice: 'agree_note', note: 'Field leads confirmed the store list.', at: at(-17) },
    ],
    result: 'passed',
    settled: at(-17),
    auto: false,
  });
  define.status = 'passed';
  const design = item(
    pilot,
    'pilot',
    'Design the pilot',
    'Coordinate channel, inventory and finance decisions.',
    null,
    alex,
    [noor, jordan, maya],
    7,
  );
  const plan = item(
    pilot,
    'stock',
    'Store readiness',
    'Agree on a replenishment rule before the next search campaign.',
    design,
    maya,
    [alex, jordan],
    3,
  );
  pin(
    plan,
    jordan,
    'Check listed products at the two pilot stores every Thursday and request a top-up when cover is below seven days.',
    -8,
  );
  plan.posts.push({
    id: 'discussion',
    at: at(-6),
    author: noor,
    body: 'How will we keep the test inside the current media budget? A store can be listed and still run out on Friday.',
  });
  plan.posts.push({
    id: c.uid(),
    parent: 'discussion',
    at: at(-5),
    author: alex,
    body: 'Hold spend flat. Track the share of listed items available at the same hour each day. I will compare the previous seven days.',
  });
  pin(
    plan,
    maya,
    'For the two pilot stores, check Daypack and Weekender inventory every Thursday. Refill to 14 days of cover when below seven. Hold media spend flat until the stock count is confirmed.',
    -3,
  );
  plan.posts.push({
    id: c.uid(),
    author: jordan,
    at: at(-1),
    body: '@Alex Rivera The field team can confirm both stores by noon on Thursday. Can we use this as the go-live check?',
    file: {
      name: 'pilot-checks.csv',
      text: 'store,owner,day\nEast Point,Supply,Thursday\nEast Park,Field sales,Thursday',
    },
  });
  plan.updated = at(-1);
  const branch = item(
    pilot,
    'handoff',
    'Delivery handoff',
    'Confirm delivery receipts with the store leads.',
    plan,
    jordan,
    [maya],
    2,
  );
  branch.status = 'active';
  branch.blocked = 'Awaiting the receiving window from East Park.';
  const budget = item(
    pilot,
    'budget',
    'Media guardrails',
    'Set a weekly investment limit and agree on a rollback rule.',
    design,
    noor,
    [alex],
    4,
  );
  pin(
    budget,
    noor,
    'Freeze the weekly budget. Pause bid increases if the blended cost ratio rises for two consecutive days.',
    -2,
  );
  const customer = item(
    pilot,
    'voice',
    'Customer follow-up',
    'Compare negative comments before and after the pilot.',
    design,
    robin,
    [maya],
    8,
  );
  customer.parked = true;
  const review = item(
    pilot,
    'results',
    'Review & rollout',
    'Decide whether to extend the pilot to the next region.',
    null,
    alex,
    [noor],
    17,
  );
  item(
    pilot,
    'readout',
    'Pilot readout',
    'Publish results and a recommendation.',
    review,
    robin,
    [alex, noor],
    16,
  );
  const term = project(
    'search',
    'Search investment review',
    'Identify search terms that generate enough demand to justify their cost.',
    noor,
  );
  const study = item(
    term,
    'signals',
    'Compare demand',
    'Compare paid and organic demand.',
    null,
    noor,
    [alex, robin],
    8,
  );
  const cost = item(
    term,
    'efficiency',
    'Keyword efficiency',
    'Agree on the denominator for the search review.',
    study,
    alex,
    [noor, robin],
    6,
  );
  pin(
    cost,
    robin,
    'For search terms, divide spend by attributed sales. For the channel, divide all investment by O2O sales. Keep these measures separate in the weekly review.',
    -2,
  );
  cost.posts.push({
    id: c.uid(),
    author: alex,
    at: at(-1),
    body: '@Noor Patel Please verify the budget with the recommendations team.',
  });
  const test = item(
    term,
    'test',
    'Test the revised bids',
    'Publish a decision after seven days.',
    null,
    alex,
    [noor],
    14,
  );
  item(
    term,
    'holdout',
    'Holdout design',
    'Choose a comparable set of search terms.',
    test,
    robin,
    [alex],
    12,
  );
  advanceVotes(state, c);
  return state;
}
