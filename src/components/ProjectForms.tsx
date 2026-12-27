import { useState } from 'react';
import { pageName } from '@/lib/catalog';
import { Plus, Users, X } from 'lucide-react';
import { ancestors, canMoveTo, itemNo, type FlowNode, type Project } from '@/lib/operations/q';
import { only, type Actor } from '@/lib/operations/common';
import { Avatar, Dialog, Filter, type AreaModel } from './Operations';

export type QModel = AreaModel<'q'>;
export type ItemProps = { model: QModel; p: Project; n: FlowNode };
export type PickItem = (project: string, node?: string) => void;
export const projectAuthor = (name: string) => (name === 'Q' ? pageName('q') : name);
export const memberRole = (model: QModel, name: string) =>
  model.view!.state.people.find((x) => x.name === name)?.role ??
  (name === 'SI' ? 'Local assistant' : name === 'Q' ? 'Decision log' : 'Member');
export function MemberList({
  people,
  lead,
  members,
  change,
  fixed = [],
}: {
  people: Actor[];
  lead: string;
  members: string[];
  change: (names: string[]) => void;
  fixed?: string[];
}) {
  return (
    <div className="stack dense">
      <div className="op-head">
        <h3>Team members</h3>
        <small>{only([...members, lead, ...fixed]).length} selected</small>
      </div>
      <div className="member-grid">
        {people.map(({ name, role }) => {
          const locked = name === lead || fixed.includes(name);
          return (
            <label key={name} className="op-check">
              <input
                type="checkbox"
                checked={locked || members.includes(name)}
                disabled={locked}
                onChange={(e) =>
                  change(e.target.checked ? [...members, name] : members.filter((m) => m !== name))
                }
              />
              <Avatar name={name} />
              <span>
                {name}
                <small>{role}</small>
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
}
export function PersonForm({
  model,
  close,
  added,
}: {
  model: QModel;
  close: () => void;
  added?: (name: string) => void;
}) {
  const [name, setName] = useState(''),
    [role, setRole] = useState('');
  return (
    <Dialog title="Add workspace member" close={close} model={model}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await model.send({ type: 'person', name, role })) {
            added?.(name.trim());
            close();
          }
        }}
      >
        <p className="op-detail">
          Add a name and function to the local roster. Members can be assigned to work items and selected in
          the workspace. No invitation is sent.
        </p>
        <label className="op-field">
          Member name
          <input
            required
            maxLength={80}
            placeholder="Taylor Jones"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="op-field">
          Function
          <input
            required
            maxLength={80}
            placeholder="Operations"
            value={role}
            onChange={(e) => setRole(e.target.value)}
          />
        </label>
        <div className="modal-footer">
          <button type="button" className="op-btn" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={model.busy}>
            Add member
          </button>
        </div>
      </form>
    </Dialog>
  );
}
export function ProjectForm({
  model,
  project,
  close,
  pick,
}: {
  model: QModel;
  project?: Project;
  close: () => void;
  pick: PickItem;
}) {
  const { people } = model.view!.state;
  const [name, setName] = useState(project?.name ?? '');
  const [goal, setGoal] = useState(project?.goal ?? '');
  const [lead, setLead] = useState(project?.lead ?? model.actor);
  const [members, setMembers] = useState(project?.members ?? [model.actor]);
  const [stages, setStages] = useState('');
  const [add, setAdd] = useState(false);
  const [warning, warn] = useState('');
  const save = async (draft: boolean) => {
    const lines = stages
      .split('\n')
      .map((v) => v.trim())
      .filter(Boolean);
    if (!project && (!lines.length || lines.length > 12 || lines.some((l) => l.length > 160))) {
      warn('Enter 1 to 12 stages, one per line, each up to 160 characters.');
      return;
    }
    const fields = { name, goal, lead, members };
    const result = await model.send(
      project
        ? { type: 'team', project: project.id, ...fields }
        : { type: 'project', ...fields, stages: lines, draft },
    );
    if (!result) return;
    if (!project) pick(result.state.projects[0].id);
    close();
  };
  return (
    <Dialog title={project ? 'Project & team' : 'New project'} close={close} model={model}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void save((e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'draft');
        }}
      >
        <div className="op-grid">
          <label className="op-field">
            Project name
            <input
              required
              maxLength={160}
              placeholder="Weekend stock pilot"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <Filter name="Project lead" items={people.map((a) => a.name)} value={lead} change={setLead} />
        </div>
        <label className="op-field">
          Expected outcome
          <textarea
            required
            maxLength={8000}
            placeholder="What will the team decide or deliver?"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
          />
        </label>
        {!project && (
          <label className="op-field">
            Main stages · one per line
            <textarea
              required
              rows={3}
              placeholder="List the milestones your team agreed on"
              value={stages}
              onChange={(e) => setStages(e.target.value)}
            />
          </label>
        )}
        <MemberList
          {...{ people, lead, members }}
          fixed={[project?.createdBy ?? model.actor]}
          change={setMembers}
        />
        <div className="op-line">
          <button type="button" className="op-link" onClick={() => setAdd(true)}>
            <Plus size={14} />
            Add workspace member
          </button>
        </div>
        {warning && (
          <p role="alert" className="op-alert">
            {warning}
          </p>
        )}
        <div className="modal-footer">
          <button className="op-btn" type="button" onClick={close}>
            Cancel
          </button>
          {!project && (
            <button className="op-btn" value="draft" disabled={model.busy}>
              Save draft
            </button>
          )}
          <button className="primary" disabled={model.busy}>
            <Users size={15} />
            {project ? 'Save project' : 'Create & publish'}
          </button>
        </div>
      </form>
      {add && (
        <PersonForm
          model={model}
          close={() => {
            setAdd(false);
            model.clear();
          }}
          added={(n) => setMembers(only([...members, n]))}
        />
      )}
    </Dialog>
  );
}
type EditorProps = {
  model: QModel;
  p: Project;
  item?: FlowNode;
  parent?: FlowNode;
  close: () => void;
  pick: PickItem;
};
export function ItemForm({ model, p, item, parent, close, pick }: EditorProps) {
  const { people } = model.view!.state;
  const [title, setTitle] = useState(item?.title ?? '');
  const [goal, setGoal] = useState(item?.goal ?? '');
  const [members, setMembers] = useState(item?.members ?? []);
  const [lead, setLead] = useState(item?.lead ?? model.actor);
  const [blocked, setBlocked] = useState(item?.blocked ?? '');
  const [due, setDue] = useState(item?.due ?? '');
  const [parentId, move] = useState(item?.parentId ?? '');
  const [parked, park] = useState(false);
  const depth = item ? ancestors(p, item).length : parent ? 1 + ancestors(p, parent).length : 0;
  const label = (item ? 'Edit ' : 'Add ') + ['stage', 'work item', 'branch'][depth];
  const parentTitle = parent?.title ?? p.nodes.find((n) => n.id === item?.parentId)?.title;
  return (
    <Dialog title={label} close={close} model={model}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const fields = { title, goal, lead, members, blocked, due, project: p.id };
          const result = await model.send(
            item
              ? { type: 'edit', ...fields, node: item.id, parent: parentId || undefined }
              : { type: 'add', ...fields, parent: parent?.id ?? null, parked },
          );
          if (!result) return;
          const saved = result.state.projects.find((project) => project.id === p.id)!;
          pick(p.id, item?.id ?? saved.nodes.at(-1)?.id);
          close();
        }}
      >
        <p className="op-detail">
          {p.name}
          {parentTitle && ' / ' + parentTitle}
        </p>
        {item?.parentId && (
          <Filter
            name="Parent stage or item"
            items={p.nodes
              .filter((x) => x.id === item.parentId || canMoveTo(p, item, x))
              .map((x) => [x.id, '#' + itemNo(p, x) + ' · ' + x.title])}
            value={parentId}
            change={move}
          />
        )}
        <label className="op-field">
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} required />
        </label>
        <label className="op-field">
          Goal
          <textarea
            rows={2}
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            maxLength={8000}
            required
          />
        </label>
        <div className="op-grid">
          <Filter
            name="Lead"
            empty="Unassigned"
            items={people.map((a) => a.name)}
            value={lead}
            change={setLead}
          />
          <label className="op-field">
            Due date
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
        </div>
        <MemberList people={people} lead={lead} members={members} change={setMembers} />
        <label className="op-field">
          Blocker
          <input
            value={blocked}
            maxLength={1000}
            onChange={(e) => setBlocked(e.target.value)}
            placeholder="Optional dependency or decision needed"
          />
        </label>
        {!item && (
          <label className="op-check">
            <input type="checkbox" checked={parked} onChange={(e) => park(e.target.checked)} />
            Keep in the parking lot for later
          </label>
        )}
        {depth > 0 && (
          <p className="op-detail">
            The lead and selected members form the voter list. An eligible output enters a two-workday vote
            after its due date.
          </p>
        )}
        <div className="modal-footer">
          <button className="op-btn" type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={model.busy}>
            {item ? 'Save changes' : label}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
