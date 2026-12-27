import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ChevronDown, ChevronRight, LoaderCircle, Paperclip, RefreshCw, X } from 'lucide-react';
import { request, explain } from './api';
import { preview } from './edition';
import { roster, type Actor, type DocFile } from '@/lib/operations/common';
import type { Area, Commands, View } from '@/lib/operations/engine';

export const workTabs = {
  stores: [
    ['productivity', 'Store productivity'],
    ['analytics', 'Analysis'],
  ],
  trace: [
    ['flow', 'Product movement'],
    ['analytics', 'Analysis'],
  ],
  social: [
    ['scorecard', 'Voice scorecard'],
    ['analytics', 'Analysis'],
  ],
  omni: [
    ['market', 'Channel landscape'],
    ['analytics', 'Analysis'],
  ],
  replenish: [
    ['field', 'Store list'],
    ['plans', 'Execution plans'],
    ['analytics', 'Analysis'],
  ],
  delivery: [
    ['dashboard', 'Dashboard'],
    ['keywords', 'Keyword trends'],
    ['investment', 'Investment & cost ratio'],
    ['orders', 'Smart work orders'],
    ['review', 'AI review'],
    ['analytics', 'Analysis'],
  ],
  q: [
    ['projects', 'Projects'],
    ['knowledge', 'Knowledge'],
    ['inbox', 'Inbox'],
  ],
};
export type ChangeTab = (tab: string) => void;
export function Tabs({
  items,
  tab,
  onChange,
  label = 'Workspace views',
}: {
  items: readonly (readonly string[])[];
  tab: string;
  onChange: ChangeTab;
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    const active = root?.querySelector<HTMLElement>('[aria-current="page"]');
    if (active && root) {
      if (
        active.offsetLeft < root.scrollLeft ||
        active.offsetLeft + active.offsetWidth > root.scrollLeft + root.clientWidth
      )
        root.scrollLeft = active.offsetLeft - 15;
    }
  }, [tab]);
  return (
    <div className="work-tabs" role="navigation" aria-label={label} ref={ref}>
      {items.map(([key, name]) => (
        <button
          type="button"
          key={key}
          aria-current={key === tab ? 'page' : undefined}
          onClick={() => onChange(key)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
export type AreaModel<A extends Area> = {
  view?: View<A>;
  actor: string;
  setActor: (name: string) => void;
  error: string;
  busy: boolean;
  load: () => Promise<void>;
  send: (cmd: Commands[A]) => Promise<View<A> | undefined>;
  clear: () => void;
};
export function useArea<A extends Area>(area: A): AreaModel<A> {
  const [view, setView] = useState<View<A>>();
  const [actor, setActor] = useState(roster[0].name);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false),
    seq = useRef(0);
  const url = '/api/operations?area=' + area;
  const load = useCallback(async () => {
    if (saving.current) return;
    const key = ++seq.current;
    try {
      const next = await request<View<A>>(url);
      if (key === seq.current) {
        setView((old) =>
          old?.rev === next.rev && old.today === next.today && old.version === next.version ? old : next,
        );
        setError('');
      }
    } catch (e) {
      if (key === seq.current) setError(explain(e));
    }
  }, [url]);
  useEffect(() => {
    void load();
    const refresh = () => {
      if (
        document.visibilityState === 'hidden' ||
        document.querySelector('dialog[open]') ||
        document.activeElement?.matches('input,select,textarea')
      )
        return;
      void load();
    };
    const timer = area === 'q' ? setInterval(refresh, 30000) : undefined;
    addEventListener('focus', refresh);
    addEventListener('storage', refresh);
    return () => {
      seq.current++;
      clearInterval(timer);
      removeEventListener('focus', refresh);
      removeEventListener('storage', refresh);
    };
  }, [load, area]);
  const send = async (command: Commands[A]) => {
    if (!view || saving.current) return;
    seq.current++;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const next = await request<View<A>>(url, { command, actor, rev: view.rev, version: view.version });
      setView(next);
      return next;
    } catch (e) {
      setError(explain(e));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  return { view, actor, setActor, error, busy, load, send, clear: () => setError('') };
}
export function Alert({ model }: { model: Pick<AreaModel<Area>, 'error' | 'load'> }) {
  if (!model.error) return null;
  return (
    <div role="alert" className="op-alert">
      {model.error}{' '}
      <button className="op-link" type="button" onClick={() => void model.load()}>
        Reload latest
      </button>
    </div>
  );
}
export function Opening({ model }: { model: Pick<AreaModel<Area>, 'error' | 'load'> }) {
  return (
    <div className="ops">
      <Alert model={model} />
      {!model.error && (
        <div className="loading" role="status">
          <LoaderCircle size={18} className="spin" /> Opening workspace…
        </div>
      )}
    </div>
  );
}
export function ActorSelect({
  actor,
  setActor,
  people = roster,
}: {
  actor: string;
  setActor: (n: string) => void;
  people?: Actor[];
}) {
  return (
    <label className="persona">
      <Avatar name={actor} />
      <span>
        <small>{preview ? 'Demo member' : 'Working as'}</small>
        {actor}
      </span>
      <ChevronDown size={14} />
      <select aria-label="Working as" value={actor} onChange={(e) => setActor(e.target.value)}>
        {people.map((a) => (
          <option key={a.name} value={a.name}>
            {a.name} · {a.role}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Avatar({ name }: { name: string }) {
  const index = name.split('').reduce((r, x) => r + x.charCodeAt(0), 0) % 5;
  return (
    <span className={'avatar tone-' + index} aria-hidden="true">
      {name
        .split(' ')
        .map((p) => p.slice(0, 1))
        .join('')
        .slice(0, 2)
        .toUpperCase()}
    </span>
  );
}
export function Dialog({
  title,
  close,
  children,
  wide = false,
  model,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
  model?: Pick<AreaModel<Area>, 'error' | 'load' | 'busy'>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    if (model?.error) ref.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'nearest' });
  }, [model?.error]);
  return (
    <dialog
      className={'op-modal ops' + (wide ? ' wide' : '')}
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!model?.busy) close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header className="op-head">
        <h2>{title}</h2>
        <button
          className="icon"
          type="button"
          onClick={close}
          aria-label="Close dialog"
          disabled={model?.busy}
        >
          <X size={19} />
        </button>
      </header>
      {model && <Alert model={model} />}
      <div className="modal-body">{children}</div>
    </dialog>
  );
}
export function Filter({
  name,
  value,
  items,
  change,
  empty,
  locked = false,
}: {
  name: string;
  value: string;
  items: readonly (string | readonly string[])[];
  change: (value: string) => void;
  empty?: string;
  locked?: boolean;
}) {
  return (
    <label className="op-filter">
      <span>{name}</span>
      <select aria-label={name} value={value} onChange={(e) => change(e.target.value)} disabled={locked}>
        {empty !== undefined && <option value="">{empty}</option>}
        {items.map((item) => {
          const [id, title] = typeof item === 'string' ? [item, item] : item;
          return (
            <option key={id} value={id}>
              {title}
            </option>
          );
        })}
      </select>
    </label>
  );
}
export function Stats({ items }: { items: [ReactNode, ReactNode, ReactNode?][] }) {
  return (
    <div className="op-stats panel">
      {items.map(([label, n, detail], i) => (
        <div key={i}>
          <span>{label}</span>
          <strong>{n}</strong>
          {detail && <small>{detail}</small>}
        </div>
      ))}
    </div>
  );
}
export function SortHead({
  label,
  field,
  sort,
  onSort,
}: {
  label: string;
  field: string;
  sort: [string, boolean];
  onSort: (s: [string, boolean]) => void;
}) {
  const active = sort[0] === field;
  return (
    <th scope="col" aria-sort={active ? (sort[1] ? 'descending' : 'ascending') : 'none'}>
      <button onClick={() => onSort([field, active ? !sort[1] : true])} type="button">
        {label}{' '}
        <ArrowDown
          size={11}
          style={{
            opacity: active ? 1 : 0.32,
            transform: active && !sort[1] ? 'rotate(180deg)' : undefined,
          }}
        />
      </button>
    </th>
  );
}
export function sortRows<T extends object>(items: T[], [field, desc]: [string, boolean]) {
  return [...items].sort((a, b) => {
    const left = a[field as keyof T],
      right = b[field as keyof T];
    if (left == null || right == null) return left == null ? (right == null ? 0 : 1) : -1;
    return (
      (desc ? -1 : 1) *
      (typeof left === 'number' && typeof right === 'number'
        ? left - right
        : String(left).localeCompare(String(right), 'en'))
    );
  });
}
export function Pages({
  length,
  page,
  size = 10,
  change,
}: {
  length: number;
  page: number;
  size?: number;
  change: (n: number) => void;
}) {
  if (length <= size) return null;
  return (
    <div className="pagination">
      <span>
        {page * size + 1}–{Math.min(length, (page + 1) * size)} of {length}
      </span>
      <button className="op-btn" disabled={!page} onClick={() => change(page - 1)}>
        Previous
      </button>
      <button className="op-btn" disabled={(page + 1) * size >= length} onClick={() => change(page + 1)}>
        Next
      </button>
    </div>
  );
}
export function Refresh({ model }: { model: Pick<AreaModel<Area>, 'busy' | 'load'> }) {
  return (
    <button
      className="icon"
      disabled={model.busy}
      aria-label="Reload workflow"
      title="Reload workspace"
      onClick={() => void model.load()}
    >
      <RefreshCw size={15} />
    </button>
  );
}
export function Disclose({ open }: { open: boolean }) {
  return open ? <ChevronDown size={14} /> : <ChevronRight size={14} />;
}
export function downloadText(filename: string, text: string) {
  const href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 1500);
}
export function TextFile({
  onFile,
  file,
  label = 'Attach a file',
}: {
  onFile: (value?: DocFile) => void;
  file?: DocFile;
  label?: string;
}) {
  const [error, setError] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        hidden
        type="file"
        ref={ref}
        aria-label={label}
        accept=".md,.csv,.txt,.html,.htm"
        onChange={async (e) => {
          setError('');
          const item = e.target.files?.[0];
          e.target.value = '';
          if (!item) return;
          if (
            item.size > 40000 ||
            !item.size ||
            item.name.length > 160 ||
            !/\.(txt|md|csv|html?)$/i.test(item.name)
          ) {
            setError('Choose a nonempty text, Markdown, CSV or HTML file up to 40 KB.');
            return;
          }
          try {
            const text = await item.text();
            if (text.includes('\0')) throw new Error();
            onFile({ name: item.name, text });
          } catch {
            setError('Unable to read this text file.');
          }
        }}
      />
      <button
        type="button"
        className="op-btn attach"
        onClick={() => (file ? onFile() : ref.current?.click())}
        title="Text, Markdown, CSV or HTML · 40 KB max"
      >
        <Paperclip size={14} />
        {file ? file.name : label}
        {file && <X size={13} />}
      </button>
      {error && (
        <div role="alert" className="op-alert">
          {error}
        </div>
      )}
    </>
  );
}
