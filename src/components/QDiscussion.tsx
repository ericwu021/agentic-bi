import { useEffect, useRef, useState } from 'react';
import { CornerDownRight, Edit3, Paperclip, Pin, Reply, Send, Sparkles, Trash2, X } from 'lucide-react';
import { dateLabel, only, type DocFile, type Post } from '@/lib/operations/common';
import { canEditOutput, outputLocked, official } from '@/lib/operations/q';
import { Avatar, TextFile, downloadText } from './Operations';
import { memberRole, projectAuthor, type ItemProps } from './ProjectForms';

function threaded(posts: Post[]) {
  const roots = new Map<string, Post[]>(),
    parentRoot = new Map<string, string>();
  for (const post of posts) {
    const id = (post.parent && parentRoot.get(post.parent)) || post.id;
    parentRoot.set(post.id, id);
    if (!roots.has(id)) roots.set(id, []);
    roots.get(id)!.push(post);
  }
  return Array.from(roots.values())
    .sort((a, b) => b.at(-1)!.at.localeCompare(a.at(-1)!.at))
    .flat();
}

export function QDiscussion({
  p,
  n,
  model,
  focus,
  openOutput,
}: { focus?: string; openOutput: () => void } & ItemProps) {
  const { actor } = model;
  const names = only([...p.members, ...n.members, n.lead]);
  const [text, setText] = useState('');
  const [file, setFile] = useState<DocFile>();
  const [parent, setParent] = useState('');
  const [editing, setEditing] = useState('');
  const [draft, setDraft] = useState('');
  const [deleting, setDeleting] = useState('');
  const [track, setTrack] = useState<'threads' | 'latest' | 'mentions'>('threads');
  const [sent, notify] = useState('');
  const composer = useRef<HTMLTextAreaElement>(null);
  const pinned = official(n),
    locked = outputLocked(p, n);
  const target = n.posts.find((m) => m.id === parent);
  const rows =
    track === 'threads'
      ? threaded(n.posts)
      : [...n.posts]
          .reverse()
          .filter(
            (m) =>
              track === 'latest' ||
              m.body.toLowerCase().includes('@' + actor.toLowerCase()) ||
              n.posts.find((r) => r.id === m.parent)?.author === actor,
          );
  const at = { project: p.id, node: n.id };
  const change = async (post: string, body: string) => {
    if (await model.send({ type: 'modify', ...at, post, body })) {
      setEditing('');
      setDeleting('');
    }
  };
  const mention = (name: string) => {
    const i = composer.current?.selectionStart ?? text.length;
    setText(
      text.slice(0, i) +
        (i > 0 && !/\s$/.test(text.slice(0, i)) ? ' ' : '') +
        '@' +
        name +
        ' ' +
        text.slice(i),
    );
    composer.current?.focus();
  };
  useEffect(() => {
    const id = sent || focus;
    if (!id) return;
    document.getElementById('post-' + id)?.scrollIntoView({ block: 'nearest' });
  }, [focus, sent]);
  return (
    <div className="stack dense">
      {pinned && (
        <button className="pinned-output" onClick={openOutput}>
          <div className="op-line">
            <Pin size={13} />
            <b>Core output · v{pinned.no}</b>
            <span>{pinned.by}</span>
            <span className="push">View history →</span>
          </div>
          <p>{pinned.body}</p>
        </button>
      )}
      <form
        className="q-composer"
        onSubmit={async (e) => {
          e.preventDefault();
          const result = await model.send({
            type: 'discuss',
            ...at,
            post: { body: text, parent: parent || undefined, file },
          });
          if (!result) return;
          const posts = result.state.projects
            .find((pr) => pr.id === p.id)!
            .nodes.find((node) => node.id === n.id)!.posts;
          setText('');
          setFile(undefined);
          setParent('');
          setTrack('threads');
          notify(posts.at(-1)!.id);
        }}
      >
        {target && (
          <div className="op-head reply-target">
            <span>
              Replying to <b>{projectAuthor(target.author)}</b> · {target.body.slice(0, 90)}
            </span>
            <button className="icon" type="button" aria-label="Cancel reply" onClick={() => setParent('')}>
              <X size={14} />
            </button>
          </div>
        )}
        <textarea
          ref={composer}
          aria-label="Team message"
          placeholder="Discuss this item, mention a teammate or ask @SI for a summary…"
          value={text}
          required
          maxLength={8000}
          onChange={(e) => setText(e.target.value)}
          rows={2}
        />
        <div className="op-line">
          <select
            aria-label="Mention a teammate"
            className="mention-picker"
            value=""
            onChange={(e) => mention(e.target.value)}
          >
            <option value="" disabled>
              @ Mention
            </option>
            {names.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <button
            className="op-link"
            type="button"
            onClick={() => mention('SI')}
            title="Insert @SI to request a local summary"
          >
            <Sparkles size={13} />
            @SI
          </button>
          <TextFile file={file} onFile={setFile} label="Attach" />
          <button disabled={model.busy || !text.trim()} className="primary push">
            <Send size={14} />
            {parent ? 'Send reply' : 'Post'}
          </button>
        </div>
      </form>
      <div className="op-head">
        <h3>Discussion · {n.posts.filter((m) => !m.deleted).length}</h3>
        <div className="op-subnav" aria-label="Discussion order">
          {(
            [
              ['threads', 'Threads'],
              ['latest', 'Latest'],
              ['mentions', 'Mentions'],
            ] as const
          ).map(([id, name]) => (
            <button key={id} aria-pressed={track === id} onClick={() => setTrack(id)}>
              {name}
            </button>
          ))}
        </div>
      </div>
      {!rows.length && (
        <div className="op-empty">
          {track === 'mentions'
            ? 'No mentions or replies for you here.'
            : 'No messages yet. Start the discussion.'}
        </div>
      )}
      {rows.map((m) => {
        const replyTo = n.posts.find((parent) => parent.id === m.parent);
        const fromTeam = m.author !== 'Q' && !m.deleted;
        const mine = fromTeam && m.author === actor && !(locked && pinned?.post === m.id);
        return (
          <article
            key={m.id}
            id={'post-' + m.id}
            className={
              'op-post q-post' +
              (m.parent && track === 'threads' ? ' nested' : '') +
              ((sent || focus) === m.id ? ' highlight' : '')
            }
          >
            <Avatar name={projectAuthor(m.author)} />
            <div>
              <div className="op-line">
                <strong>{projectAuthor(m.author)}</strong>
                <span className="tag cold">{memberRole(model, m.author)}</span>
                {pinned?.post === m.id && <span className="tag">Pinned</span>}
                <small className="push">
                  {dateLabel(m.at, true)}
                  {m.edited && ' · edited'}
                </small>
              </div>
              {replyTo && (
                <small>
                  <CornerDownRight size={12} /> {projectAuthor(replyTo.author)}
                </small>
              )}
              {editing === m.id && mine ? (
                <div className="stack dense">
                  <textarea
                    aria-label="Edit message"
                    maxLength={8000}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                  />
                  <div className="op-line">
                    <button className="op-btn" onClick={() => setEditing('')}>
                      Cancel
                    </button>
                    <button
                      className="primary"
                      disabled={model.busy || !draft.trim()}
                      onClick={() => void change(m.id, draft)}
                    >
                      Save message
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-block">{m.deleted ? 'Message removed' : m.body}</p>
              )}
              {m.file && (
                <details className="op-disclosure">
                  <summary>
                    <Paperclip size={13} />
                    {m.file.name}
                  </summary>
                  <pre>{m.file.text}</pre>
                  <button className="op-link" onClick={() => downloadText('attachment.txt', m.file!.text)}>
                    Download as text
                  </button>
                </details>
              )}
              {fromTeam && editing !== m.id && (
                <div className="op-line post-actions">
                  <button
                    className="op-link"
                    onClick={() => {
                      setParent(m.id);
                      composer.current?.focus();
                    }}
                  >
                    <Reply size={13} />
                    Reply
                  </button>
                  {!locked && canEditOutput(p, n, actor) && pinned?.post !== m.id && (
                    <button
                      className="op-link"
                      disabled={model.busy}
                      onClick={async () => {
                        if (await model.send({ type: 'pin', ...at, post: m.id })) openOutput();
                      }}
                    >
                      <Pin size={12} />
                      Pin as output
                    </button>
                  )}
                  {mine && (
                    <>
                      <button
                        className="op-link"
                        onClick={() => {
                          setDraft(m.body);
                          setEditing(m.id);
                        }}
                      >
                        <Edit3 size={12} />
                        Edit
                      </button>
                      {deleting === m.id ? (
                        <>
                          <button className="op-link" onClick={() => setDeleting('')}>
                            Cancel
                          </button>
                          <button
                            className="op-link danger"
                            disabled={model.busy}
                            onClick={() => void change(m.id, '')}
                          >
                            Confirm removal
                          </button>
                        </>
                      ) : (
                        <button
                          className="icon"
                          aria-label="Remove message"
                          onClick={() => setDeleting(m.id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
