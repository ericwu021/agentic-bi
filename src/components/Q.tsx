import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  Circle,
  CircleDot,
  ClipboardList,
  GitBranch,
  Inbox,
  MessageSquare,
  Pencil,
  Pin,
  Plus,
  Users,
  Vote,
} from 'lucide-react';
import { dateLabel } from '@/lib/operations/common';
import {
  ancestors,
  canManage,
  childrenOf,
  coreLocked,
  currentMainNode,
  inParkingLot,
  itemNo,
  mainNodes,
  mentions,
  nodeVoters,
  official,
  statusName,
  type FlowNode,
  type Project,
} from '@/lib/operations/q';
import { ActorSelect, Alert, Avatar, Opening, Refresh, useArea, type ChangeTab } from './Operations';
import { ItemForm, ProjectForm, memberRole, type QModel, type PickItem } from './ProjectForms';
import { QDiscussion } from './QDiscussion';
import { QLibrary, QInbox, type Locate, type Section } from './QLibrary';
import { QOutput, QVote } from './QOutput';
type Position = { project: string; node: string; pane: Section; anchor?: string };
function readPosition(): Position {
  const search = new URLSearchParams(location.search);
  const pane = search.get('section');
  return {
    project: search.get('project') ?? '',
    node: search.get('item') ?? '',
    pane: pane === 'vote' || pane === 'output' ? pane : 'discussion',
    anchor: search.get('source') ?? undefined,
  };
}
function firstNode(p: Project) {
  const stage = currentMainNode(p) ?? mainNodes(p)[0];
  if (!stage) return p.nodes[0];
  return childrenOf(p, stage).find((n) => !n.parked && n.status !== 'passed') ?? stage;
}
type Mode = { kind: 'new' | 'team' } | { kind: 'item'; item?: FlowNode; parent?: FlowNode };
type Shared = { p: Project; n: FlowNode; model: QModel; pick: PickItem; edit: (mode: Mode) => void };
function ProjectMap({ p, n, model, pick, edit }: Shared) {
  const stages = mainNodes(p);
  const selected = ancestors(p, n)[0] ?? n;
  const active = currentMainNode(p);
  const manager = canManage(p, model.actor);
  const complete = stages.filter((s) => s.status === 'passed').length;
  const people = p.members.map((name) => ({ name, role: memberRole(model, name) }));
  return (
    <section className="panel q-map">
      <div className="op-head">
        <div className="op-title">
          <div className="op-line">
            <h2>{p.name}</h2>
            <span className="project-lead">Lead · {p.lead}</span>
            <span className={'tag ' + (p.status === 'draft' ? 'cold' : active ? '' : 'good')}>
              {p.status === 'draft' ? 'Draft' : complete + ' / ' + stages.length + ' stages passed'}
            </span>
          </div>
          <p className="op-detail">{p.goal}</p>
        </div>
        <div className="op-line">
          <details className="team-list">
            <summary className="op-btn">
              <Users size={14} />
              {p.members.length} members
              <ChevronDown size={13} />
            </summary>
            <div className="team-popover">
              {people.map(({ name, role }) => (
                <div className="op-line" key={name}>
                  <Avatar name={name} />
                  <div>
                    {name}
                    {name === p.lead && ' · Lead'}
                    <small>{role}</small>
                  </div>
                </div>
              ))}
            </div>
          </details>
          {manager && (
            <button className="op-btn" onClick={() => edit({ kind: 'team' })}>
              <Pencil size={14} />
              Edit team
            </button>
          )}
          {manager && p.status === 'draft' && (
            <button
              className="primary"
              disabled={model.busy}
              onClick={() => void model.send({ type: 'publish', project: p.id })}
            >
              Publish project
            </button>
          )}
        </div>
      </div>
      <div className="stage-path" role="group" aria-label="Project progress">
        {stages.map((s, i) => {
          const work = childrenOf(p, s).filter((x) => !x.parked);
          return (
            <button
              key={s.id}
              aria-pressed={s === selected}
              className={'stage-node ' + s.status}
              onClick={() => pick(p.id, s.id)}
            >
              <span className="stage-index">
                {s.status === 'passed' ? <Check size={16} /> : String(i + 1).padStart(2, '0')}
              </span>
              <div>
                <strong>{s.title}</strong>
                <small>
                  {s === active ? 'Current stage' : statusName[s.status]} ·{' '}
                  {work.filter((x) => x.status === 'passed').length}/{work.length}{' '}
                  {work.length === 1 ? 'item' : 'items'}
                </small>
              </div>
            </button>
          );
        })}
        {manager && (
          <button
            className="icon"
            aria-label="Add stage"
            title="Add stage"
            onClick={() => edit({ kind: 'item' })}
          >
            <Plus size={18} />
          </button>
        )}
      </div>
    </section>
  );
}
function Status({ node }: { node: FlowNode }) {
  if (node.status === 'passed') return <Check className="good-text" size={15} />;
  if (node.status === 'voting') return <Vote className="blue" size={15} />;
  if (node.blocked) return <AlertCircle size={15} className="bad-text" />;
  return node.status === 'active' ? (
    <CircleDot className="blue" size={15} />
  ) : (
    <Circle size={14} color="#96a5bb" />
  );
}
function WorkList({ p, n, model, pick, edit }: Shared) {
  const stage = ancestors(p, n)[0] ?? n;
  const parked = p.nodes.filter((x) => x.parked);
  const count = childrenOf(p, stage).filter((x) => !x.parked).length;
  const canAdd =
    !coreLocked(p, stage) && (p.members.includes(model.actor) || canManage(p, model.actor, stage));
  function row(item: FlowNode, level = 0, lot = false): React.ReactNode {
    return (
      <div key={item.id} className={level ? 'q-tree nested' : 'q-tree'}>
        <button aria-pressed={n === item} onClick={() => pick(p.id, item.id)}>
          <span>
            <Status node={item} />
          </span>
          <div>
            <strong>{item.title}</strong>
            <small>
              #{itemNo(p, item)} · {item.lead || 'Unassigned'}
              {item.due ? ' · ' + dateLabel(item.due) : ''}
            </small>
            <div className="op-line">
              {item.blocked && <span className="tag warn">Blocked</span>}
              {item.status === 'voting' && <span className="tag violet">Voting</span>}
              {item.posts.length > 0 && (
                <small>
                  <MessageSquare size={11} /> {item.posts.filter((m) => !m.deleted).length}
                </small>
              )}
              {official(item) && (
                <small>
                  <Pin size={11} /> v{official(item)!.no}
                </small>
              )}
            </div>
          </div>
        </button>
        {childrenOf(p, item)
          .filter((x) => !x.parked && (lot || !inParkingLot(p, x)))
          .map((k) => row(k, level + 1, lot))}
      </div>
    );
  }
  return (
    <section className="panel q-list">
      <div className="op-head">
        <div className="op-line">
          <ClipboardList size={16} />
          <h2>Work items</h2>
          <span className="lane-count">{count}</span>
        </div>
        {canAdd && (
          <button className="op-link" onClick={() => edit({ kind: 'item', parent: stage })}>
            <Plus size={14} />
            Add item
          </button>
        )}
      </div>
      <div className="q-list-body">
        {!stage.parked && (
          <button className="stage-label" aria-pressed={stage === n} onClick={() => pick(p.id, stage.id)}>
            {stage.title}
            <ArrowRight size={13} />
          </button>
        )}
        {!stage.parked &&
          childrenOf(p, stage)
            .filter((i) => !i.parked)
            .map((k) => row(k))}
        {!count && canAdd && (
          <p className="op-detail panel-pad">Add an item and assign a lead to start work.</p>
        )}
      </div>
      <details
        className="op-disclosure parking-lot"
        key={inParkingLot(p, n) ? n.id : 'regular'}
        open={inParkingLot(p, n) || undefined}
      >
        <summary>
          <ChevronDown size={14} />
          Parking lot · {parked.length}
        </summary>
        <div className="q-list-body">
          {parked.map((i) => row(i, 0, true))}
          {!parked.length && (
            <p className="op-detail">Park items here to exclude them from progress and voting.</p>
          )}
        </div>
      </details>
    </section>
  );
}
function ItemDetail({
  model,
  p,
  n,
  edit,
  location: pos,
  locate,
}: Shared & { location: Position; locate: Locate }) {
  const { pane, anchor } = pos;
  const manager = canManage(p, model.actor, n);
  const locked = coreLocked(p, n);
  const chain = ancestors(p, n);
  const names = nodeVoters(n);
  const parked = inParkingLot(p, n);
  const section = (key: Section, focus?: string) => locate(p.id, n.id, key, focus);
  return (
    <article className="panel q-detail" id="work-item">
      <div className="stack dense panel-pad">
        <div className="op-head">
          <div className="op-line">
            <h2>{n.title}</h2>
            <small>#{itemNo(p, n)}</small>
            <span
              className={
                'tag ' +
                (parked
                  ? 'cold'
                  : n.status === 'passed'
                    ? 'good'
                    : n.status === 'voting'
                      ? 'violet'
                      : n.blocked
                        ? 'warn'
                        : '')
              }
            >
              {parked ? 'Parked' : n.blocked ? 'Blocked' : statusName[n.status]}
            </span>
          </div>
          <div className="op-line">
            {!locked && manager && (
              <button className="op-link" onClick={() => edit({ kind: 'item', item: n })}>
                <Pencil size={13} />
                {n.parentId ? 'Edit item' : 'Edit stage'}
              </button>
            )}
            {!locked && chain.length === 1 && (manager || p.members.includes(model.actor)) && (
              <button className="op-btn" onClick={() => edit({ kind: 'item', parent: n })}>
                <GitBranch size={14} />
                Add branch
              </button>
            )}
            {manager &&
              !locked &&
              (chain.length > 0 || mainNodes(p).length > 1 || n.parked) &&
              !chain.some((a) => a.parked) && (
                <button
                  className="op-btn"
                  disabled={model.busy}
                  onClick={() => void model.send({ type: 'park', project: p.id, node: n.id })}
                >
                  {n.parked ? 'Return to project' : 'Park item'}
                </button>
              )}
          </div>
        </div>
        <p>{n.goal}</p>
        <div className="q-owners op-line">
          {names.map((name) => (
            <span className="op-line" key={name} title={name + ' · ' + memberRole(model, name)}>
              <Avatar name={name} />
              <span>
                {name}
                {name === n.lead ? ' · Lead' : ''}
                <small>{memberRole(model, name)}</small>
              </span>
            </span>
          ))}
          <span
            className={
              'push ' +
              (n.due && n.due < model.view!.today && n.status !== 'passed' ? 'bad-text' : 'op-detail')
            }
          >
            {n.due ? 'Due ' + dateLabel(n.due, true) : 'No due date'}
          </span>
        </div>
        {n.blocked && (
          <p className="op-help">
            <strong>Blocker</strong> · {n.blocked}
          </p>
        )}
        {parked && (
          <p className="op-help">
            This item is parked. Return it to the project to include it in progress and voting.
          </p>
        )}
      </div>
      <div className="work-tabs item-tabs" role="navigation" aria-label="Work item views">
        {(
          [
            ['discussion', 'Discussion', MessageSquare],
            ['output', 'Core output', Pin],
            ['vote', 'Vote', Vote],
          ] as const
        ).map(([key, title, Icon]) => (
          <button key={key} aria-current={pane === key ? 'page' : undefined} onClick={() => section(key)}>
            <Icon size={14} />
            {title}
            {key === 'output' && official(n) && <span className="lane-count">v{official(n)!.no}</span>}
          </button>
        ))}
      </div>
      <div className="panel-pad">
        {pane === 'discussion' && (
          <QDiscussion
            {...{ p, n, model }}
            key={n.id + model.actor + anchor}
            focus={anchor}
            openOutput={() => section('output')}
          />
        )}
        {pane === 'output' && (
          <QOutput
            {...{ p, n, model }}
            key={n.id + model.actor + anchor}
            focus={anchor}
            discuss={(post) => section('discussion', post)}
            vote={() => section('vote')}
          />
        )}
        {pane === 'vote' && (
          <QVote {...{ p, n, model }} key={n.id + model.actor} output={() => section('output')} />
        )}
      </div>
    </article>
  );
}
export default function Q({ tab, onTab }: { tab: string; onTab: ChangeTab }) {
  const model = useArea('q');
  const [selection, setSelection] = useState<Position>(readPosition);
  const [mode, edit] = useState<Mode>();
  useEffect(() => {
    const changed = () => {
      setSelection(readPosition());
      edit(undefined);
    };
    addEventListener('popstate', changed);
    return () => removeEventListener('popstate', changed);
  }, []);
  if (!model.view) return <Opening model={model} />;
  const { actor } = model;
  const { state } = model.view;
  const projects = state.projects.filter((p) => p.status === 'published' || canManage(p, actor));
  const p = projects.find((x) => x.id === selection.project) ?? projects[0];
  const n = p && (p.nodes.find((x) => x.id === selection.node) ?? firstNode(p));
  const unread = mentions(state, actor);
  const close = () => {
    edit(undefined);
    model.clear();
  };
  const locate: Locate = (project, node, pane, anchor) => {
    model.clear();
    if (tab !== 'projects') onTab('projects');
    const url = new URL(location.href);
    url.searchParams.set('project', project);
    if (node) url.searchParams.set('item', node);
    else url.searchParams.delete('item');
    url.searchParams.set('section', pane);
    if (anchor) url.searchParams.set('source', anchor);
    else url.searchParams.delete('source');
    window.history.replaceState(null, '', url.toString());
    setSelection({ project, node, pane, anchor });
    if (tab !== 'projects' || (node && node !== n?.id && matchMedia('(max-width:850px)').matches))
      requestAnimationFrame(() => document.getElementById('work-item')?.scrollIntoView({ block: 'start' }));
  };
  const pick: PickItem = (project, node) => locate(project, node ?? '', 'discussion');
  const shared = { p, n, model, pick, edit };
  return (
    <div className="ops stack">
      <div className="op-head">
        {tab === 'projects' ? (
          <div className="op-line project-chooser">
            {p && (
              <select aria-label="Choose project" value={p.id} onChange={(e) => pick(e.target.value)}>
                {projects.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                    {x.status === 'draft' ? ' · Draft' : ''}
                  </option>
                ))}
              </select>
            )}
            <button className="primary" onClick={() => edit({ kind: 'new' })}>
              <Plus size={15} />
              New project
            </button>
          </div>
        ) : (
          <h2>{tab === 'knowledge' ? 'Project knowledge' : 'Team inbox'}</h2>
        )}
        <div className="op-line">
          {tab !== 'inbox' && (
            <button className="op-link" onClick={() => onTab('inbox')}>
              <Inbox size={15} />
              {unread.length} unread
            </button>
          )}
          <Refresh model={model} />
          <ActorSelect {...model} people={state.people} />
        </div>
      </div>
      <Alert model={model} />
      {tab === 'projects' &&
        (!p || !n ? (
          <div className="op-empty panel">
            <h2>Start a project</h2>
            <p>Choose a lead, add the team and outline your stages.</p>
          </div>
        ) : (
          <>
            <ProjectMap {...shared} />
            <div className="q-work">
              <WorkList {...shared} />
              <ItemDetail {...shared} location={selection} locate={locate} />
            </div>
          </>
        ))}
      {tab === 'knowledge' && <QLibrary key={actor} model={model} locate={locate} />}
      {tab === 'inbox' && <QInbox model={model} locate={locate} />}
      <p className="op-detail">
        Member switching simulates project roles in this workspace. Mentions and decisions stay here. @SI
        uses a local discussion summary.
      </p>
      {mode &&
        (mode.kind === 'item' ? (
          <ItemForm model={model} p={p} item={mode.item} parent={mode.parent} close={close} pick={pick} />
        ) : (
          <ProjectForm
            model={model}
            project={mode.kind === 'team' ? p : undefined}
            close={close}
            pick={pick}
          />
        ))}
    </div>
  );
}
