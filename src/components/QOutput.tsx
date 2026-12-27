import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Download,
  History,
  Lock,
  RotateCcw,
  Sparkles,
  SquarePen,
  Vote as VoteIcon,
} from 'lucide-react';
import { dateLabel, type DocFile } from '@/lib/operations/common';
import {
  brief,
  canManage,
  choices,
  canEditOutput,
  outputLocked,
  inParkingLot,
  latestVote,
  nodeVoters,
  official,
  tallyVotes,
  voteBlock,
  voteWindow,
  type Choice,
  type Revision,
  type Vote,
} from '@/lib/operations/q';
import type { Note } from '@/lib/knowledge/notebook';
import { brief as reportBrief } from '@/lib/knowledge/export';
import { getNotes, explain } from './api';
import { Avatar, Dialog, Filter, TextFile, downloadText } from './Operations';
import { memberRole, type ItemProps } from './ProjectForms';
const sources: Record<Revision['source'], string> = {
  pin: 'Pinned discussion',
  revision: 'Team revision',
  upload: 'Uploaded file',
  summary: 'Discussion brief',
  report: 'Notebook snapshot',
  restore: 'Restored output',
  clear: 'Cleared',
};
const authorLine = (v: Revision) =>
  [sources[v.source], v.filename, v.restoredFrom && 'from v' + v.restoredFrom, v.by, dateLabel(v.at, true)]
    .filter(Boolean)
    .join(' · ');
type Draft = {
  source: 'summary' | 'revision' | 'report' | 'upload';
  title: string;
  body: string;
  file?: DocFile;
};
function Editor({ model, p, n, initial, close }: { initial: Draft; close: () => void } & ItemProps) {
  const [draft, edit] = useState(initial),
    [notes, load] = useState<Note[]>();
  const [problem, setProblem] = useState('');
  const [selected, select] = useState('');
  useEffect(() => {
    if (initial.source === 'report')
      getNotes()
        .then(load)
        .catch((e) => setProblem(explain(e)));
  }, [initial.source]);
  const fromNote = (id: string) => {
    const m = notes?.find((x) => x.analysis.id === id);
    if (!m) return;
    select(id);
    const b = reportBrief(m.analysis, m.comments);
    if (b.length > 40000) {
      setProblem(
        'This analysis is too large. Save a shorter result or add a revision with the relevant evidence.',
      );
      return;
    }
    setProblem('');
    edit({ source: 'report', title: m.analysis.question.slice(0, 160), body: b });
  };
  return (
    <Dialog title={sources[draft.source]} model={model} close={close}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await model.send({
              type: 'write',
              project: p.id,
              node: n.id,
              title: draft.title,
              body: draft.body,
              source: draft.source,
              filename: draft.file?.name,
            })
          )
            close();
        }}
      >
        {draft.source === 'summary' && (
          <p className="op-help">
            Local summary of the last five team messages, blockers and next steps. Review the text before
            saving a new version.
          </p>
        )}
        {draft.source === 'report' && (
          <>
            {notes?.length ? (
              <Filter
                name="Saved analysis"
                items={notes.map((x) => [x.analysis.id, x.analysis.question])}
                empty="Choose a finding"
                value={selected}
                change={fromNote}
              />
            ) : (
              <p className="op-help">
                {notes
                  ? 'No saved analyses yet. Save a report answer to Notebook first.'
                  : 'Reading Notebook…'}
              </p>
            )}
            <p className="op-detail">
              A copy of the answer, scope and tool evidence will stay with this work item even if the
              original note is removed.
            </p>
          </>
        )}
        {draft.source === 'upload' && (
          <>
            <div className="op-line">
              <TextFile
                label="Choose output file"
                file={draft.file}
                onFile={(file) =>
                  edit({ source: 'upload', title: file?.name ?? n.title, file, body: file?.text ?? '' })
                }
              />
              <small>Text, Markdown, CSV or HTML · Up to 40 KB</small>
            </div>
            <p className="op-detail">Files are displayed as plain text.</p>
          </>
        )}
        {problem && (
          <p role="alert" className="op-alert">
            {problem}
          </p>
        )}
        <label className="op-field">
          Output title
          <input
            required
            maxLength={160}
            value={draft.title}
            onChange={(e) => edit({ ...draft, title: e.target.value })}
          />
        </label>
        <label className="op-field">
          Output content
          <textarea
            required
            maxLength={40000}
            rows={11}
            value={draft.body}
            readOnly={['report', 'upload'].includes(draft.source)}
            onChange={(e) => edit({ ...draft, body: e.target.value })}
          />
        </label>
        <div className="modal-footer">
          <button type="button" className="op-btn" onClick={close}>
            Cancel
          </button>
          <button
            className="primary"
            disabled={model.busy || !!problem || !draft.body.trim() || !draft.title.trim()}
          >
            <Check size={15} />
            Save version {n.versions.length + 1}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
export function QOutput({
  model,
  p,
  n,
  focus,
  discuss,
  vote,
}: { focus?: string; discuss: (post?: string) => void; vote: () => void } & ItemProps) {
  const [draft, setDraft] = useState<Draft>();
  const [clear, confirmClear] = useState(false);
  const current = official(n),
    locked = outputLocked(p, n);
  const manager = canEditOutput(p, n, model.actor);
  const selected = n.versions.find((v) => String(v.no) === focus);
  const old = [...n.versions].reverse().filter((v) => v.no !== current?.no);
  const at = { project: p.id, node: n.id };
  const toText = (v: Revision) =>
    downloadText('output-v' + v.no + '.txt', v.title + '\n' + authorLine(v) + '\n\n' + v.body);
  const edit = (source: Draft['source']) =>
    setDraft({
      source,
      title: current?.title || n.title,
      body: source === 'summary' ? brief(n) : source === 'revision' ? (current?.body ?? '') : '',
    });
  return (
    <div className="stack">
      {locked && (
        <p className="op-help">
          <Lock size={13} /> The decision locks this output and its version history.
        </p>
      )}
      {current ? (
        <section className="scope-receipt">
          <div className="op-head">
            <div className="op-line">
              <span className="tag">Current · v{current.no}</span>
              <h3>{current.title}</h3>
            </div>
            <button className="op-link" onClick={() => toText(current)}>
              <Download size={14} />
              Export text
            </button>
          </div>
          <small>{authorLine(current)}</small>
          <p className="text-block output-body">{current.body}</p>
          <div className="op-head">
            {current.post && (
              <button className="op-link" onClick={() => discuss(current.post)}>
                Source discussion <ArrowRight size={12} />
              </button>
            )}
            {!!n.parentId && (
              <button className="op-link" onClick={vote}>
                <VoteIcon size={14} />
                {n.status === 'voting'
                  ? 'Cast a vote'
                  : n.status === 'passed'
                    ? 'Decision record'
                    : 'Review & vote'}
              </button>
            )}
          </div>
        </section>
      ) : (
        <div className="op-help">
          Pin a team message from Discussion or save an output here. Each change adds a version to this
          item.
        </div>
      )}
      {manager && !locked && (
        <div className="op-line">
          <button className="primary" onClick={() => edit('revision')}>
            <SquarePen size={14} />
            {current ? 'Revise output' : 'Write output'}
          </button>
          <button className="op-btn" onClick={() => edit('summary')}>
            <Sparkles size={14} />
            Draft from discussion
          </button>
          <button className="op-btn" onClick={() => edit('upload')}>
            Upload version
          </button>
          <button className="op-btn" onClick={() => edit('report')}>
            <BookOpen size={14} />
            From Notebook
          </button>
          {current &&
            (clear ? (
              <>
                <button className="op-link" onClick={() => confirmClear(false)}>
                  Cancel
                </button>
                <button
                  className="op-link danger"
                  disabled={model.busy}
                  onClick={async () => {
                    if (await model.send({ type: 'clear', ...at })) confirmClear(false);
                  }}
                >
                  Confirm clear
                </button>
              </>
            ) : (
              <button className="op-link danger" onClick={() => confirmClear(true)}>
                Clear
              </button>
            ))}
        </div>
      )}
      {!manager && !locked && <p className="op-detail">A project member or lead can update this output.</p>}
      {!!old.length && (
        <div className="stack dense op-divider">
          <h3 className="op-line">
            <History size={15} />
            Version history
          </h3>
          {old.map((v) => (
            <details className="op-disclosure" key={v.no} open={v === selected || undefined}>
              <summary>
                <ChevronRight size={14} />v{v.no} · {authorLine(v)}
              </summary>
              {v.source !== 'clear' && (
                <div className="stack dense">
                  <strong>{v.title}</strong>
                  <p className="text-block output-body">{v.body}</p>
                  <div className="op-line">
                    <button className="op-link" onClick={() => toText(v)}>
                      Export v{v.no}
                    </button>
                    {v.post && (
                      <button className="op-link" onClick={() => discuss(v.post)}>
                        Source discussion
                      </button>
                    )}
                    {manager && !locked && (
                      <button
                        className="op-btn"
                        disabled={model.busy}
                        onClick={() => void model.send({ type: 'restore', ...at, version: v.no })}
                      >
                        <RotateCcw size={13} />
                        Restore v{v.no}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </details>
          ))}
        </div>
      )}
      {draft && (
        <Editor
          {...{ model, p, n }}
          initial={draft}
          close={() => {
            setDraft(undefined);
            model.clear();
          }}
        />
      )}
    </div>
  );
}
function Results({ vote }: { vote: Vote }) {
  const count = tallyVotes(vote.voters);
  return (
    <div className="stack dense">
      <div className="op-head">
        <h3>
          Output v{vote.revision} ·{' '}
          {vote.result === 'passed'
            ? 'Passed'
            : vote.result === 'returned'
              ? 'Returned to discussion'
              : 'Vote in progress'}
        </h3>
        <span className="op-detail">
          {vote.auto ? 'Automatic' : 'Early vote'} ·{' '}
          {vote.result
            ? 'Closed ' + dateLabel(vote.settled!, true)
            : 'Closes ' + dateLabel(vote.to, true) + ' · UTC+8'}
        </span>
      </div>
      <div className="op-line">
        <span className="tag good">
          Agree {count.agree} / {count.total}
        </span>
        <span className="tag bad">Disagree {count.oppose}</span>
        <span className="tag cold">
          {vote.result ? 'No vote' : 'Pending'} {count.pending}
        </span>
      </div>
      {vote.voters.map((b) => (
        <div key={b.name} className="op-line ballot">
          <Avatar name={b.name} />
          <strong>{b.name}</strong>
          <span className="op-detail">
            {b.choice ? choices[b.choice] : vote.result ? 'No vote' : 'Pending'}
          </span>
          {b.note && <p className="text-block">{b.note}</p>}
        </div>
      ))}
    </div>
  );
}
export function QVote({ model, p, n, output }: { output: () => void } & ItemProps) {
  const v = latestVote(n),
    current = official(n),
    block = voteBlock(p, n);
  const [choice, choose] = useState<Choice>('agree'),
    [note, type] = useState('');
  const [saved, setSaved] = useState('');
  const eligible = nodeVoters(n),
    manager = canManage(p, model.actor, n);
  const live = v && !v.result && n.status === 'voting';
  const self = live && v.voters.find((b) => b.name === model.actor);
  const at = { project: p.id, node: n.id };
  const window = voteWindow(model.view!.today);
  const [reason, explainDecision] = useState(''),
    [citation, cite] = useState('');
  const teamEvidence = n.posts.filter((m) => m.author !== 'SI' && m.author !== 'Q' && !m.deleted);
  const decision = n.resolution;
  return (
    <div className="stack">
      {current && (
        <button className="pinned-output" onClick={output}>
          <div className="op-head">
            <b>
              Output v{current.no} · {current.title}
            </b>
            <span>Read full output →</span>
          </div>
          <p>{current.body}</p>
        </button>
      )}
      {decision && (
        <section className="scope-receipt stack dense">
          <h3>Project lead decision · Passed{decision.revision ? ' · v' + decision.revision : ''}</h3>
          <small>
            {decision.by} · {dateLabel(decision.at, true)}
          </small>
          <p className="text-block">{decision.reason}</p>
          {decision.evidence && (
            <blockquote className="op-help">
              <strong>{decision.evidence.by}</strong>
              <p className="text-block">{decision.evidence.body}</p>
            </blockquote>
          )}
        </section>
      )}
      {v && <Results vote={v} />}
      {saved && (
        <div role="status" className="good-text">
          {saved}
        </div>
      )}
      {live && self && (
        <form
          className="stack dense op-divider"
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await model.send({ type: 'vote', choice, note, ...at });
            if (ok) {
              setSaved('Vote saved for ' + model.actor + '.');
              type('');
            }
          }}
        >
          <h3>Vote as {model.actor}</h3>
          <div className="op-line">
            {Object.entries(choices).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className="op-btn"
                aria-pressed={choice === key}
                onClick={() => choose(key as Choice)}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="op-field">
            Vote note{choice === 'agree' ? ' (optional)' : ' (required)'}
            <textarea
              value={note}
              onChange={(e) => type(e.target.value)}
              maxLength={2000}
              required={choice !== 'agree'}
            />
          </label>
          <div className="op-line">
            <button className="primary" disabled={model.busy || (choice !== 'agree' && !note.trim())}>
              {self.choice ? 'Update vote' : 'Cast vote'}
            </button>
            <small>The voter list stays fixed until the vote closes.</small>
          </div>
        </form>
      )}
      {live && !self && (
        <p className="op-help">Only the people on this vote’s locked list can cast a vote.</p>
      )}
      {!live && n.status !== 'passed' && (
        <>
          {block ? (
            <p className="op-help">{block}</p>
          ) : (
            <>
              <div className="op-line">
                <h3>Voters</h3>
                {eligible.map((name) => (
                  <span className="tag cold" key={name}>
                    {name} · {memberRole(model, name)}
                  </span>
                ))}
              </div>
              {manager ? (
                <div className="op-line">
                  <button
                    className="primary"
                    disabled={model.busy}
                    onClick={() => void model.send({ type: 'open', ...at })}
                  >
                    <VoteIcon size={15} />
                    Start vote
                  </button>
                  <small>
                    Locks v{current?.no} through {dateLabel(window.to, true)} · UTC+8
                  </small>
                </div>
              ) : (
                <div className="op-help">A project or work item lead can open the vote.</div>
              )}
            </>
          )}
        </>
      )}
      {model.actor === p.lead &&
        n.parentId &&
        p.status === 'published' &&
        !inParkingLot(p, n) &&
        !live &&
        n.status !== 'passed' && (
          <details className="op-disclosure">
            <summary>
              <ChevronRight size={14} />
              Record a project lead decision
            </summary>
            <form
              className="stack dense"
              onSubmit={async (e) => {
                e.preventDefault();
                await model.send({ type: 'resolve', ...at, reason, evidence: citation || undefined });
              }}
            >
              <p className="op-detail">
                Record an agreement the team has already reached. This marks the item as passed without a
                vote.
              </p>
              {teamEvidence.length > 0 && (
                <Filter
                  name="Cite a discussion"
                  empty="No citation"
                  value={citation}
                  change={cite}
                  items={teamEvidence.map((m) => [m.id, m.author + ' · ' + m.body.slice(0, 82)])}
                />
              )}
              <label className="op-field">
                Decision and rationale
                <textarea
                  rows={3}
                  value={reason}
                  maxLength={8000}
                  required
                  onChange={(e) => explainDecision(e.target.value)}
                />
              </label>
              <div>
                <button className="primary" disabled={!reason.trim() || model.busy}>
                  Approve and record decision
                </button>
              </div>
            </form>
          </details>
        )}
      <p className="op-detail">
        The lead and assigned members vote on one version. More than half must agree. A majority passes once
        everyone votes or the two-workday window closes. Otherwise the item returns to discussion.
      </p>
      {n.votes.length > 1 &&
        n.votes
          .slice(0, -1)
          .reverse()
          .map((vote, i) => (
            <details className="op-disclosure" key={i}>
              <summary>
                <ChevronRight size={14} />
                Previous vote · v{vote.revision}
              </summary>
              <Results vote={vote} />
            </details>
          ))}
    </div>
  );
}
