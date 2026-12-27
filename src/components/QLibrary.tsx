import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CheckCheck, Download, Inbox, Search } from 'lucide-react';
import { dateLabel } from '@/lib/operations/common';
import { canManage, knowledge, mentions, type LibraryEntry } from '@/lib/operations/q';
import { Avatar, Filter, Pages, downloadText } from './Operations';
import { projectAuthor, type QModel } from './ProjectForms';
export type Section = 'discussion' | 'output' | 'vote';
export type Locate = (project: string, node: string, pane: Section, anchor?: string) => void;
const kind = (r: LibraryEntry) =>
  r.source.startsWith('Output')
    ? 'Outputs'
    : r.source.startsWith('Attachment')
      ? 'Attachments'
      : r.source === 'Decision'
        ? 'Decisions'
        : 'Discussions';
const citation = (r: LibraryEntry) =>
  [r.projectTitle, r.title, r.source, r.by, dateLabel(r.at, true)].join(' · ');
const exportText = (rows: LibraryEntry[]) =>
  downloadText(
    'project-knowledge.txt',
    rows.map((r, i) => '[' + (i + 1) + '] ' + citation(r) + '\n\n' + r.body).join('\n\n────────\n\n'),
  );
const keyOf = (r: LibraryEntry) => [r.project, r.node, r.source, r.post, r.at].join('.');
type Props = { model: QModel; locate: Locate };
export function QLibrary({ model, locate }: Props) {
  const { actor } = model,
    { state } = model.view!;
  const [query, type] = useState(''),
    [project, choose] = useState(''),
    [source, filter] = useState(''),
    [active, select] = useState(''),
    [page, show] = useState(0);
  const [history, include] = useState(false);
  const results = useMemo(
    () =>
      knowledge(state, query, actor).filter(
        (r) =>
          (history || !r.past) && (!project || project === r.project) && (!source || kind(r) === source),
      ),
    [actor, state, query, project, source, history],
  );
  const size = 8;
  const current = Math.min(page, Math.max(0, Math.floor((results.length - 1) / size)));
  const rows = results.slice(current * size, current * size + size);
  const r = rows.find((x) => keyOf(x) === active) ?? rows[0];
  const projects = state.projects.filter((p) => p.status === 'published' || canManage(p, actor));
  const reset = () => {
    choose('');
    filter('');
    type('');
    include(false);
    show(0);
    select('');
  };
  return (
    <div className="stack">
      <div className="op-head">
        <div className="op-filters library-filters">
          <label className="op-field">
            <span>Search project knowledge</span>
            <input
              type="search"
              value={query}
              placeholder="Find a decision, topic or teammate"
              onChange={(e) => {
                type(e.target.value);
                show(0);
                select('');
              }}
            />
          </label>
          <Filter
            name="Project"
            items={projects.map((p) => [p.id, p.name])}
            value={project}
            empty="All projects"
            change={(v) => {
              choose(v);
              show(0);
            }}
          />
          <Filter
            name="Source"
            items={['Outputs', 'Discussions', 'Attachments', 'Decisions']}
            value={source}
            empty="All sources"
            change={(v) => {
              filter(v);
              show(0);
            }}
          />
          <label className="op-check">
            <input
              type="checkbox"
              checked={history}
              onChange={(e) => {
                include(e.target.checked);
                show(0);
              }}
            />
            Earlier versions
          </label>
          <button className="op-link" onClick={reset}>
            Reset
          </button>
        </div>
      </div>
      {r ? (
        <div className="knowledge-grid">
          <section className="panel">
            <div className="op-head">
              <h2 className="op-line">
                <Search size={16} />
                {results.length} {results.length === 1 ? 'source' : 'sources'}
              </h2>
              <button className="op-link" onClick={() => exportText(results)}>
                <Download size={14} />
                Export results
              </button>
            </div>
            {rows.map((row) => (
              <button
                className="knowledge-item"
                key={keyOf(row)}
                aria-pressed={row === r}
                onClick={() => {
                  select(keyOf(row));
                  if (matchMedia('(max-width:800px)').matches)
                    document.querySelector('.knowledge-detail')?.scrollIntoView({ block: 'start' });
                }}
              >
                <div className="op-head">
                  <span
                    className={
                      'tag ' +
                      (row.past
                        ? 'cold'
                        : kind(row) === 'Outputs'
                          ? 'good'
                          : kind(row) === 'Decisions'
                            ? 'violet'
                            : '')
                    }
                  >
                    {row.source}
                    {row.past ? ' · Earlier' : ''}
                  </span>
                  <small>{dateLabel(row.at)}</small>
                </div>
                <strong>{row.title}</strong>
                <p>{row.body}</p>
                <small>
                  {row.projectTitle} · {row.by}
                </small>
              </button>
            ))}
            <Pages length={results.length} page={current} size={size} change={show} />
          </section>
          <section className="panel panel-pad stack knowledge-detail">
            <div className="op-line">
              <BookOpen size={16} className="blue" />
              <span className="op-detail">{r.projectTitle}</span>
            </div>
            <div className="op-title">
              <h2>{r.title}</h2>
              <span className="op-detail">
                {r.source} · {r.by} · {dateLabel(r.at, true)}
                {r.past ? ' · Historical version' : ''}
              </span>
            </div>
            <p className="text-block output-body">{r.body}</p>
            <div className="op-head op-divider">
              <button
                className="primary"
                onClick={() =>
                  locate(
                    r.project,
                    r.node,
                    kind(r) === 'Outputs' ? 'output' : kind(r) === 'Decisions' ? 'vote' : 'discussion',
                    r.post ?? r.version?.toString(),
                  )
                }
              >
                Open source <ArrowRight size={15} />
              </button>
              <button className="op-link" onClick={() => exportText([r])}>
                <Download size={14} />
                Export with citation
              </button>
            </div>
          </section>
        </div>
      ) : (
        <div className="panel op-empty">
          <h2>No sources found</h2>
          <p>Try fewer words or include earlier versions.</p>
          <button className="op-link" onClick={reset}>
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}
export function QInbox({ model, locate }: Props) {
  const unseen = mentions(model.view!.state, model.actor).sort((a, b) => b.m.at.localeCompare(a.m.at));
  const read = (project: string, node: string) => model.send({ type: 'read', project, node });
  return (
    <section className="panel">
      <div className="op-head">
        <div className="op-title">
          <h2 className="op-line">
            <Inbox size={16} />
            Mentions & replies · {unseen.length}
          </h2>
          <p className="op-detail">For {model.actor} · Opening a conversation marks the item as read.</p>
        </div>
      </div>
      {unseen.map(({ p, n, m }) => (
        <div key={m.id} className="op-post panel-pad op-divider">
          <Avatar name={projectAuthor(m.author)} />
          <div>
            <div className="op-head">
              <strong>{projectAuthor(m.author)}</strong>
              <small>{dateLabel(m.at, true)}</small>
            </div>
            <p className="op-detail">
              {p.name} / {n.title}
            </p>
            <p className="text-block">{m.body}</p>
            <div className="op-line">
              <button
                className="op-link"
                disabled={model.busy}
                onClick={async () => {
                  if (await read(p.id, n.id)) locate(p.id, n.id, 'discussion', m.id);
                }}
              >
                Open discussion <ArrowRight size={13} />
              </button>
              <button className="op-btn" disabled={model.busy} onClick={() => void read(p.id, n.id)}>
                <CheckCheck size={14} />
                Mark item read
              </button>
            </div>
          </div>
        </div>
      ))}
      {!unseen.length && <div className="op-empty">You have no unread mentions or replies.</div>}
    </section>
  );
}
