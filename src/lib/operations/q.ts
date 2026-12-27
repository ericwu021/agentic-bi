import { z } from 'zod';
import { shift } from '../catalog';
import {
  type Clock,
  type Post,
  type Actor,
  commentForm,
  shortText,
  reference,
  paragraph,
  addReply,
  lookup,
  only,
  requireThat,
  daySchema,
} from './common';

export const choices = { agree: 'Agree', agree_note: 'Agree with a note', oppose: 'Disagree' };
export type Choice = keyof typeof choices;
export type Ballot = { name: string; choice?: Choice; note?: string; at?: string };
export type Vote = {
  from: string;
  to: string;
  opened: string;
  revision: number;
  voters: Ballot[];
  result?: 'passed' | 'returned';
  settled?: string;
  auto: boolean;
};
export type Revision = {
  no: number;
  title: string;
  body: string;
  by: string;
  at: string;
  source: 'pin' | 'upload' | 'revision' | 'restore' | 'report' | 'summary' | 'clear';
  post?: string;
  filename?: string;
  restoredFrom?: number;
};
export type NodeStatus = 'todo' | 'active' | 'voting' | 'passed';
export type FlowNode = {
  id: string;
  parentId: string | null;
  title: string;
  goal: string;
  lead: string;
  members: string[];
  blocked: string;
  due: string;
  parked: boolean;
  status: NodeStatus;
  posts: Post[];
  versions: Revision[];
  votes: Vote[];
  resolution?: {
    by: string;
    at: string;
    reason: string;
    revision?: number;
    evidence?: { post: string; by: string; body: string };
  };
  updated: string;
};
export type Project = {
  id: string;
  name: string;
  goal: string;
  lead: string;
  members: string[];
  status: 'draft' | 'published';
  nodes: FlowNode[];
  created: string;
  createdBy: string;
};
export type QState = { projects: Project[]; people: Actor[]; seen: Record<string, string[]> };
export const statusName: Record<NodeStatus, string> = {
  todo: 'Not started',
  active: 'In progress',
  voting: 'Voting',
  passed: 'Passed',
};

export function ancestors(p: Project, node: FlowNode) {
  const chain: FlowNode[] = [];
  let n = node;
  while (n.parentId && chain.length < 3) {
    n = lookup(p.nodes, n.parentId);
    chain.unshift(n);
  }
  return chain;
}
export const inParkingLot = (p: Project, n: FlowNode) => n.parked || ancestors(p, n).some((a) => a.parked);
export const childrenOf = (p: Project, n: FlowNode) => p.nodes.filter((i) => i.parentId === n.id);
export const mainNodes = (p: Project) => p.nodes.filter((n) => !n.parentId && !n.parked);
export const currentMainNode = (p: Project) => mainNodes(p).find((n) => n.status !== 'passed');
export const official = (n: FlowNode) => {
  const v = n.versions.at(-1);
  return v?.source === 'clear' ? undefined : v;
};
export const latestVote = (n: FlowNode) => n.votes.at(-1);
export const nodeVoters = (n: FlowNode) => only([n.lead, ...n.members]);
export function lockedByNextStage(p: Project, n: FlowNode) {
  const stages = mainNodes(p),
    root = ancestors(p, n)[0] ?? n;
  const index = stages.indexOf(root);
  return (
    index !== -1 && root.status === 'passed' && stages.slice(index + 1).some((s) => s.status !== 'todo')
  );
}
export const coreLocked = (p: Project, n: FlowNode) =>
  n.status === 'voting' || n.status === 'passed' || lockedByNextStage(p, n);
export function isWorkday(day: string) {
  const w = new Date(day + 'T00:00:00Z').getUTCDay();
  return w >= 1 && w <= 5;
}
export function voteWindow(start: string) {
  let d = start;
  while (!isWorkday(d)) d = shift(d, 1);
  const from = d;
  do {
    d = shift(d, 1);
  } while (!isWorkday(d));
  return { from, to: d };
}
export function autoVoteWindow(due: string, today: string) {
  if (!due || today <= due) return null;
  const w = voteWindow(shift(due, 1));
  if (today < w.from) return null;
  return w.to >= today ? w : voteWindow(today);
}
export function tallyVotes(voters: Ballot[]) {
  const agree = voters.filter((v) => v.choice === 'agree' || v.choice === 'agree_note').length;
  const oppose = voters.filter((v) => v.choice === 'oppose').length;
  const total = voters.length;
  return {
    agree,
    oppose,
    pending: total - agree - oppose,
    total,
    majority: total > 0 && agree * 2 > total,
  };
}
export function voteBlock(p: Project, n: FlowNode) {
  if (p.status !== 'published') return 'Publish the project before opening a vote.';
  if (!n.parentId || inParkingLot(p, n)) return 'Only active work items and their branches take votes.';
  if (coreLocked(p, n)) return 'This decision is locked.';
  if (!nodeVoters(n).length) return 'Assign a lead or members before voting.';
  if (!official(n)) return 'Pin a discussion or add an output before voting.';
  return '';
}
function notice(n: FlowNode, body: string, c: Clock) {
  n.posts.push({ id: c.uid(), author: 'Q', at: c.at, body });
  n.updated = c.at;
}
function openVote(p: Project, n: FlowNode, c: Clock, automatic = false) {
  const block = voteBlock(p, n);
  requireThat(!block, block);
  const period = automatic ? autoVoteWindow(n.due, c.today) : voteWindow(c.today);
  requireThat(period, 'No vote is due.');
  const voters = nodeVoters(n).map((name) => ({ name }));
  const revision = official(n)!.no;
  n.votes.push({ ...period, opened: c.at, revision, voters, auto: automatic });
  n.status = 'voting';
  notice(
    n,
    `Vote opened on v${revision}. Closes ${period.to} at the end of the day (UTC+8). ${voters.map((v) => '@' + v.name).join(' ')}`,
    c,
  );
}
function passItem(p: Project, n: FlowNode, c: Clock) {
  n.status = 'passed';
  n.blocked = '';
  n.updated = c.at;
  const stage = ancestors(p, n)[0];
  if (!stage || n.parentId !== stage.id) return;
  const work = childrenOf(p, stage).filter((x) => !x.parked);
  if (work.length && work.every((x) => x.status === 'passed')) {
    stage.status = 'passed';
    stage.blocked = '';
    stage.updated = c.at;
    notice(stage, 'All active work items have passed.', c);
  }
}
export const itemNo = (p: Project, n: FlowNode) => p.nodes.indexOf(n) + 1;
export function canEditOutput(p: Project, n: FlowNode, actor: string) {
  return (
    canManage(p, actor, n) || p.members.includes(actor) || ancestors(p, n).some((k) => k.lead === actor)
  );
}
export const outputLocked = (p: Project, n: FlowNode) =>
  n.status === 'voting' || (n.status === 'passed' && !n.resolution) || lockedByNextStage(p, n);
export function canMoveTo(p: Project, n: FlowNode, target: FlowNode) {
  if (
    !n.parentId ||
    target === n ||
    target.id === n.parentId ||
    coreLocked(p, n) ||
    coreLocked(p, target) ||
    inParkingLot(p, target)
  )
    return false;
  const branch = childrenOf(p, n);
  const parents = ancestors(p, target);
  return (
    !parents.includes(n) &&
    !branch.some((x) => coreLocked(p, x)) &&
    !ancestors(p, n).some((x) => coreLocked(p, x)) &&
    parents.length + (branch.length ? 1 : 0) < 2
  );
}
/** Voting is evaluated on reads and writes. No background messages leave the workspace. */
export function advanceVotes(state: QState, c: Clock) {
  let changed = false;
  for (const p of state.projects) {
    if (p.status !== 'published') continue;
    for (const n of p.nodes) {
      const previous = latestVote(n);
      if (n.status === 'voting' && previous && !previous.result) {
        const t = tallyVotes(previous.voters);
        if (c.today > previous.to || (t.majority && t.pending === 0)) {
          previous.result = t.majority ? 'passed' : 'returned';
          previous.settled = c.at;
          n.status = t.majority ? 'passed' : 'active';
          if (t.majority) passItem(p, n, c);
          notice(
            n,
            `Version ${previous.revision} ${t.majority ? 'passed' : 'returned to discussion'} with ${t.agree} of ${t.total} votes in favor.`,
            c,
          );
          changed = true;
        }
      } else if (!voteBlock(p, n) && !previous && autoVoteWindow(n.due, c.today)) {
        openVote(p, n, c, true);
        changed = true;
      }
    }
    for (const stage of mainNodes(p)) {
      if (stage.status === 'todo' && childrenOf(p, stage).some((x) => !x.parked && x.status !== 'todo')) {
        stage.status = 'active';
        changed = true;
      }
    }
    const active = currentMainNode(p);
    if (active && active.status === 'todo' && mainNodes(p).some((x) => x.status === 'passed')) {
      active.status = 'active';
      changed = true;
    }
  }
  return changed;
}

const people = z.array(shortText).max(30);
const projectFields = { name: shortText, goal: paragraph, lead: shortText, members: people };
const due = z.union([z.literal(''), daySchema]);
const nodeFields = {
  title: shortText,
  goal: paragraph,
  lead: z.string().trim().max(100),
  members: people,
  blocked: z.string().trim().max(1000),
  due,
};
const atNode = { project: reference, node: reference };
export const qCommand = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('person'), name: shortText, role: shortText }),
  z.strictObject({
    type: z.literal('project'),
    ...projectFields,
    stages: z.array(shortText).min(1).max(12),
    draft: z.boolean(),
  }),
  z.strictObject({ type: z.literal('team'), project: reference, ...projectFields }),
  z.strictObject({ type: z.literal('publish'), project: reference }),
  z.strictObject({
    type: z.literal('add'),
    project: reference,
    parent: reference.nullable(),
    ...nodeFields,
    parked: z.boolean(),
  }),
  z.strictObject({ type: z.literal('edit'), ...atNode, ...nodeFields, parent: reference.optional() }),
  z.strictObject({
    type: z.literal('resolve'),
    ...atNode,
    reason: paragraph,
    evidence: reference.optional(),
  }),
  z.strictObject({ type: z.literal('park'), ...atNode }),
  z.strictObject({ type: z.literal('discuss'), ...atNode, post: commentForm }),
  z.strictObject({
    type: z.literal('modify'),
    ...atNode,
    post: reference,
    body: z.string().trim().max(8000),
  }),
  z.strictObject({ type: z.literal('pin'), ...atNode, post: reference }),
  z.strictObject({
    type: z.literal('write'),
    ...atNode,
    title: shortText,
    body: z.string().trim().min(1).max(40000),
    source: z.enum(['upload', 'revision', 'report', 'summary']),
    filename: shortText.optional(),
  }),
  z.strictObject({ type: z.literal('restore'), ...atNode, version: z.number().int().positive() }),
  z.strictObject({ type: z.literal('clear'), ...atNode }),
  z.strictObject({
    type: z.literal('vote'),
    ...atNode,
    choice: z.enum(['agree', 'agree_note', 'oppose']),
    note: z.string().trim().max(2000),
  }),
  z.strictObject({ type: z.literal('open'), ...atNode }),
  z.strictObject({ type: z.literal('read'), ...atNode }),
]);
export type QCommand = z.infer<typeof qCommand>;
export function brief(n: FlowNode) {
  const posts = n.posts.filter((x) => x.author !== 'Q' && x.author !== 'SI' && !x.deleted).slice(-5);
  const evidence = posts
    .map((m) => m.author + ' · ' + m.body.slice(0, 330) + (m.file ? ' [' + m.file.name + ']' : ''))
    .join('\n\n');
  return [
    n.goal,
    official(n) ? 'Current output · v' + official(n)!.no + '\n' + official(n)!.body.slice(0, 680) : '',
    evidence ? 'Discussion evidence\n' + evidence : 'No team comments yet.',
    n.blocked ? 'Blocker\n' + n.blocked : '',
    'Next step\n' +
      (n.lead || 'The team') +
      (n.status === 'passed'
        ? ' can share the approved output.'
        : n.status === 'voting'
          ? ' should check the open vote.'
          : ' should confirm the current proposal') +
      (n.due && n.status !== 'passed' ? ' by ' + n.due + '.' : '.'),
  ]
    .filter(Boolean)
    .join('\n\n');
}
export function createNode(
  project: Project,
  id: string,
  title: string,
  goal: string,
  parentId: string | null,
  lead: string,
  members: string[],
  due: string,
  at: string,
): FlowNode {
  const n: FlowNode = {
    id,
    parentId,
    title,
    goal,
    lead,
    members,
    due,
    blocked: '',
    parked: false,
    status: 'todo',
    posts: [],
    votes: [],
    versions: [],
    updated: at,
  };
  project.nodes.push(n);
  return n;
}
export function canManage(p: Project, actor: string, n?: FlowNode) {
  return actor === p.createdBy || actor === p.lead || actor === n?.lead;
}
export function applyQ(state: QState, a: QCommand, c: Clock) {
  const actors = state.people.map((p) => p.name);
  requireThat(actors.includes(c.actor), 'Choose a workspace member.');
  const check = (lead: string, members: string[]) =>
    requireThat(
      [...members, lead].every((name) => !name || actors.includes(name)),
      'Unknown team member.',
    );
  if (a.type === 'person') {
    requireThat(
      !['q', 'si', '__proto__', 'constructor', 'prototype', ...actors.map((x) => x.toLowerCase())].includes(
        a.name.toLowerCase(),
      ) && /^[\p{L}][\p{L}\p{M} .'-]{0,79}$/u.test(a.name),
      'Use a unique person name.',
    );
    state.people.push({ name: a.name, role: a.role });
    return;
  }
  if (a.type === 'project') {
    check(a.lead, a.members);
    const p: Project = {
      id: c.uid(),
      name: a.name,
      goal: a.goal,
      lead: a.lead,
      members: only([c.actor, a.lead, ...a.members]),
      created: c.at,
      createdBy: c.actor,
      nodes: [],
      status: a.draft ? 'draft' : 'published',
    };
    for (const title of a.stages) createNode(p, c.uid(), title, a.goal, null, a.lead, p.members, '', c.at);
    state.projects.unshift(p);
    return;
  }
  const p = lookup(state.projects, a.project);
  requireThat(
    p.status === 'published' || canManage(p, c.actor),
    'Only the project owner or lead can edit this draft.',
    403,
  );
  if (a.type === 'publish' || a.type === 'team') {
    requireThat(canManage(p, c.actor), 'Only the creator or project lead can do that.', 403);
    if (a.type === 'publish') {
      p.status = 'published';
      return;
    }
    check(a.lead, a.members);
    Object.assign(p, {
      name: a.name,
      goal: a.goal,
      lead: a.lead,
      members: only([...a.members, a.lead, p.createdBy]),
    });
    return;
  }
  if (a.type === 'add') {
    check(a.lead, a.members);
    const parent = a.parent ? lookup(p.nodes, a.parent) : null;
    requireThat(
      canManage(p, c.actor, parent ?? undefined) || p.members.includes(c.actor),
      'Join the project first.',
      403,
    );
    requireThat(!parent || ancestors(p, parent).length < 2, 'Use at most three levels.');
    requireThat(!parent || !coreLocked(p, parent), 'This stage is locked.');
    const n = createNode(p, c.uid(), a.title, a.goal, a.parent, a.lead, only(a.members), a.due, c.at);
    n.parked = a.parked;
    n.blocked = a.blocked;
    p.members = only([...p.members, a.lead, ...a.members]);
    return;
  }
  const n = lookup(p.nodes, a.node);
  if (a.type === 'read') {
    state.seen[c.actor] = only([
      ...(Object.hasOwn(state.seen, c.actor) ? state.seen[c.actor] : []),
      ...n.posts.map((m) => m.id),
    ]);
    return;
  }
  if (a.type === 'discuss') {
    addReply(n.posts, a.post, c, brief(n));
    n.updated = c.at;
    if (n.status === 'todo') n.status = 'active';
    return;
  }
  if (a.type === 'modify') {
    const post = lookup(n.posts, a.post);
    requireThat(post.author === c.actor && !post.deleted, 'You can only change your own messages.', 403);
    requireThat(!(coreLocked(p, n) && official(n)?.post === post.id), 'The pinned discussion is locked.');
    post.body = a.body;
    post.edited = c.at;
    if (!a.body) {
      post.deleted = true;
      delete post.file;
    }
    n.updated = c.at;
    return;
  }
  if (a.type === 'vote') {
    const v = latestVote(n);
    requireThat(n.status === 'voting' && v && !v.result && c.today <= v.to, 'This vote is closed.');
    const ballot = v.voters.find((b) => b.name === c.actor);
    requireThat(ballot, 'Only the members on the locked voter list can vote.', 403);
    requireThat(a.choice === 'agree' || a.note, 'Add a note to explain your vote.');
    Object.assign(ballot, { choice: a.choice, note: a.note, at: c.at });
    n.updated = c.at;
    return;
  }
  const output = ['pin', 'restore', 'clear', 'write'].includes(a.type);
  requireThat(
    output ? canEditOutput(p, n, c.actor) : canManage(p, c.actor, n),
    'A project or work item lead must make this change.',
    403,
  );
  if (a.type === 'open') {
    openVote(p, n, c);
    return;
  }
  requireThat(
    !(output ? outputLocked(p, n) : coreLocked(p, n)),
    'This output is locked for voting or has already passed.',
  );
  if (a.type === 'resolve') {
    requireThat(p.lead === c.actor, 'Only the project lead can record this decision.', 403);
    requireThat(
      p.status === 'published' && n.parentId && !inParkingLot(p, n),
      'Choose an active work item.',
    );
    const m = a.evidence ? lookup(n.posts, a.evidence) : undefined;
    requireThat(
      !m || (!m.deleted && m.author !== 'SI' && m.author !== 'Q'),
      'Cite an original team message.',
    );
    n.resolution = {
      by: c.actor,
      at: c.at,
      reason: a.reason,
      revision: official(n)?.no,
      evidence: m ? { post: m.id, by: m.author, body: m.body } : undefined,
    };
    passItem(p, n, c);
    notice(n, `Project lead decision · ${c.actor} approved this item. ${a.reason}`, c);
    return;
  }
  n.updated = c.at;
  if (a.type === 'park') {
    requireThat(n.parked || n.parentId || mainNodes(p).length > 1, 'Keep at least one main stage.');
    requireThat(!ancestors(p, n).some((k) => coreLocked(p, k)), 'The parent stage is locked.');
    requireThat(
      !p.nodes.some((k) => ancestors(p, k).includes(n) && coreLocked(p, k)),
      'A branch is locked for voting.',
    );
    n.parked = !n.parked;
    return;
  }
  if (a.type === 'edit') {
    check(a.lead, a.members);
    if (a.parent && a.parent !== n.parentId) {
      const target = lookup(p.nodes, a.parent);
      requireThat(canMoveTo(p, n, target), 'Choose an unlocked parent and keep at most three levels.');
      const old = lookup(p.nodes, n.parentId!);
      n.parentId = target.id;
      notice(n, c.actor + ' moved this item from ' + old.title + ' to ' + target.title + '.', c);
    }
    Object.assign(n, {
      title: a.title,
      goal: a.goal,
      lead: a.lead,
      members: only(a.members),
      due: a.due,
      blocked: a.blocked,
    });
    p.members = only([...p.members, n.lead, ...n.members]);
    return;
  }
  const base = { no: n.versions.length + 1, at: c.at, by: c.actor, title: n.title };
  if (a.type === 'pin') {
    const m = lookup(n.posts, a.post);
    requireThat(!m.deleted && m.author !== 'Q', 'Choose a team comment.');
    n.versions.push({
      ...base,
      body: m.body + (m.file ? '\n\n' + m.file.name + '\n' + m.file.text : ''),
      post: m.id,
      source: 'pin',
    });
  } else if (a.type === 'restore') {
    const old = n.versions.find((v) => v.no === a.version);
    requireThat(old && old.source !== 'clear', 'Choose an earlier version.');
    n.versions.push({ ...old, ...base, title: old.title, source: 'restore', restoredFrom: old.no });
  } else if (a.type === 'write') {
    n.versions.push({ ...base, title: a.title, source: a.source, body: a.body, filename: a.filename });
  } else if (a.type === 'clear') n.versions.push({ ...base, body: '', source: 'clear' });
  if (n.status === 'todo' && official(n)) n.status = 'active';
}
export function mentions(s: QState, actor: string) {
  const seen = new Set(Object.hasOwn(s.seen, actor) ? s.seen[actor] : []);
  return s.projects
    .filter((p) => p.status === 'published' || canManage(p, actor))
    .flatMap((p) =>
      p.nodes.flatMap((n) =>
        n.posts
          .filter(
            (m) =>
              !m.deleted &&
              m.author !== actor &&
              !seen.has(m.id) &&
              (m.body.toLowerCase().includes('@' + actor.toLowerCase()) ||
                n.posts.find((r) => r.id === m.parent)?.author === actor),
          )
          .map((m) => ({ p, n, m })),
      ),
    );
}
export type LibraryEntry = {
  project: string;
  node: string;
  title: string;
  projectTitle: string;
  body: string;
  source: string;
  at: string;
  by: string;
  past?: boolean;
  post?: string;
  version?: number;
};
export function knowledge(s: QState, query = '', actor?: string): LibraryEntry[] {
  const tokens = only(query.toLowerCase().split(/\s+/));
  const rows: LibraryEntry[] = [];
  for (const p of s.projects) {
    if (p.status === 'draft' && !canManage(p, actor ?? '')) continue;
    for (const n of p.nodes) {
      const base = { project: p.id, node: n.id, title: n.title, projectTitle: p.name };
      for (const v of n.versions.filter((v) => v.source !== 'clear'))
        rows.push({
          ...base,
          title: v.title,
          source: `Output v${v.no}`,
          body: v.body,
          at: v.at,
          by: v.by,
          past: v.no !== official(n)?.no,
          version: v.no,
        });
      for (const m of n.posts.filter((m) => !m.deleted && m.author !== 'Q'))
        rows.push({
          ...base,
          post: m.id,
          source: m.file ? 'Attachment · ' + m.file.name : m.parent ? 'Reply' : 'Discussion',
          body: [m.body, m.file?.text].filter(Boolean).join('\n\n'),
          at: m.at,
          by: m.author,
        });
      if (n.resolution) {
        const d = n.resolution;
        rows.push({
          ...base,
          source: 'Decision',
          by: d.by,
          at: d.at,
          body: [
            `Approved by ${d.by}${d.revision ? ' · v' + d.revision : ''}`,
            d.reason,
            d.evidence && d.evidence.by + ' · ' + d.evidence.body,
          ]
            .filter(Boolean)
            .join('\n\n'),
        });
      }
      for (const vote of n.votes.filter((v) => v.result)) {
        rows.push({
          ...base,
          source: 'Decision',
          by: n.lead,
          at: vote.settled!,
          body: `v${vote.revision} ${vote.result}. ${vote.voters.map((b) => b.name + ' · ' + (b.choice ? choices[b.choice] : 'No vote') + (b.note ? ' — ' + b.note : '')).join('\n')}`,
        });
      }
    }
  }
  return rows
    .filter((r) =>
      tokens.every((t) =>
        [r.title, r.projectTitle, r.body, r.by, r.source].join(' ').toLowerCase().includes(t),
      ),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
}
