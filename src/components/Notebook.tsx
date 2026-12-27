import { preview } from './edition';
import { useEffect, useState, type FormEvent } from 'react';
import { Bookmark, ChevronRight, Download, RefreshCw, Trash2 } from 'lucide-react';
import { reports, type Page, type Scope } from '@/lib/catalog';
import { downloadBrief } from '@/lib/knowledge/export';
import type { Note } from '@/lib/knowledge/notebook';
import { getNotes, modifyNotes, explain } from './api';
import { Answer } from './Analysis';
import { Workbook } from './Workbook';
export default function Notebook({ go, home }: { go: (p: Page, s?: Scope) => void; home: Page }) {
  const [notes, setNotes] = useState<Note[]>();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [active, setActive] = useState('');
  const [query, setQuery] = useState('');
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    getNotes()
      .then(setNotes)
      .catch((e) => setError(explain(e)));
  }, []);
  const visible = notes?.filter((n) =>
    [n.analysis.question, n.analysis.answer, ...n.comments.map((c) => c.body)]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const note = visible?.find((n) => n.analysis.id === active) ?? visible?.[0];
  const a = note?.analysis;
  async function update(e: FormEvent, action: 'comment' | 'remove') {
    e.preventDefault();
    if (!a) return;
    try {
      setNotes(await modifyNotes(action, a.id, action === 'comment' ? draft : undefined));
      setError('');
      setDraft('');
      setConfirm(false);
    } catch (err) {
      setError(explain(err));
    }
  }
  return (
    <div className="content-page">
      <p>
        Saved questions, evidence and discussion for the active dataset.{' '}
        {preview ? 'Notes stay in this browser.' : 'Notes stay on this local server.'}
      </p>
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      {!notes && !error && <p role="status">Opening notebook…</p>}
      {notes?.length === 0 && (
        <div className="panel empty">
          <Bookmark />
          <h2>Save a finding to start</h2>
          <p>
            Run a question in a report and select Save. The answer, filters and tool results stay together.
          </p>
          <button className="primary" onClick={() => go(home)}>
            Explore reports <ChevronRight size={16} />
          </button>
        </div>
      )}
      {notes && notes.length > 0 && (
        <div className="notebook">
          <nav className="panel" aria-label="Saved analyses">
            <input
              type="search"
              value={query}
              aria-label="Search notes"
              placeholder="Search notes…"
              onChange={(e) => {
                setQuery(e.target.value);
                setDraft('');
                setConfirm(false);
              }}
            />
            {!visible?.length && <p>No matches</p>}
            {visible?.map(({ analysis: item }) => (
              <button
                className="note-link"
                key={item.id}
                aria-current={a?.id === item.id}
                onClick={() => {
                  setActive(item.id);
                  setDraft('');
                  setConfirm(false);
                }}
              >
                <small>
                  {reports[item.scope.report].name} · {item.created.slice(0, 10)}
                </small>
                {item.question}
              </button>
            ))}
          </nav>
          {note && a && (
            <article className="panel" key={a.id}>
              <div className="row">
                <span className="kicker">
                  {reports[a.scope.report].name} · {a.scope.days} days
                </span>
                <button className="icon push" aria-label="Remove analysis" onClick={() => setConfirm(true)}>
                  <Trash2 size={16} />
                </button>
              </div>
              {confirm && (
                <div className="confirm">
                  Delete this analysis and its comments?
                  <button onClick={(e) => update(e, 'remove')}>Delete</button>
                  <button onClick={() => setConfirm(false)}>Cancel</button>
                </div>
              )}
              <h2>{a.question}</h2>
              <Answer analysis={a} />
              <div className="actions">
                <button onClick={() => go(a.scope.report, a.scope)}>
                  <RefreshCw />
                  Open report
                </button>
                <button onClick={() => downloadBrief(a, note.comments)}>
                  <Download />
                  Export
                </button>
              </div>
              <h3>Discussion</h3>
              {note.comments.map((c, i) => (
                <p key={i} className="reply">
                  {c.body}
                  <small>{new Date(c.created).toLocaleString('en-US')}</small>
                </p>
              ))}
              <form className="comment" onSubmit={(e) => update(e, 'comment')}>
                <textarea
                  aria-label="Comment"
                  placeholder="Add context or a question…"
                  value={draft}
                  maxLength={2000}
                  onChange={(e) => setDraft(e.target.value)}
                />
                <button className="primary" disabled={!draft.trim()}>
                  Add comment
                </button>
              </form>
            </article>
          )}
        </div>
      )}
      <Workbook />
    </div>
  );
}
