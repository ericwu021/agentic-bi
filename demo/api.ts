import { detailReport, reportView } from '../src/lib/operations/reportViews';
import { operate } from './operations';
import { type Workspace } from '../src/lib/catalog';
import { type Analysis, type AskInput } from '../src/lib/agent/adHocAgentRun';
import { type Note } from '../src/lib/knowledge/notebook';
import { readScope } from '../src/lib/scope';
import { type DataInfo } from '../src/lib/data/load';
import { memorySource } from '../src/lib/data/memory';
import { sample } from '../src/lib/data/sample';
import { questionScope } from '../src/lib/agent/questionScope';
import { readBoard } from '../src/lib/data/board';
import { createRegistry } from '../src/lib/tools/registry';
import { buildMcpBridge } from '../src/lib/tools/adHocMcpBridge';
import { localAnalysis } from '../src/lib/agent/local';

declare const SAMPLE_INFO: DataInfo;
const { source, asOf, options, version, days, available } = SAMPLE_INFO;
const info: Workspace = {
  source,
  asOf,
  options,
  version,
  days,
  reports: available,
  mcpReports: available,
  httpEnabled: false,
  model: false,
};
const rows = sample();
const data = memorySource(SAMPLE_INFO, rows);
const pending = new Map<string, Analysis>();
const storageKey = 'agentic-bi.demo.notes.' + version;

export function explain(e: unknown) {
  return e instanceof Error ? e.message : 'Please try again.';
}
export async function request<T>(url: string, _body?: unknown, signal?: AbortSignal): Promise<T> {
  signal?.throwIfAborted();
  if (url.startsWith('/api/views?'))
    return reportView(detailReport(new URL(url, location.origin)), {
      version,
      reports: available,
      asOf,
      rows,
      sample: true,
    }) as T;
  if (url.startsWith('/api/operations?') || (url.startsWith('/api/demo-reset?') && _body === 'restore'))
    return (await operate(new URL(url, location.origin), _body, {
      version,
      reports: available,
      asOf,
      rows,
      sample: true,
    })) as T;
  if (url === '/api/workspace') return info as T;
  if (!url.startsWith('/api/board?')) throw new Error('Unavailable in this demo.');
  const scope = readScope(new URL(url, location.origin));
  return (await readBoard(data, scope)) as T;
}
export async function ask(
  input: AskInput,
  onStep: (s: string) => void,
  signal: AbortSignal,
): Promise<Analysis> {
  signal.throwIfAborted();
  if (input.mode !== 'local') throw new Error('The browser demo only supports local tools.');
  const scope = questionScope(data, input.scope, input.question);
  const tools = createRegistry(data, available, scope);
  const result = await localAnalysis(buildMcpBridge(tools), scope, input.question, onStep);
  signal.throwIfAborted();
  const a = {
    ...input,
    ...result,
    scope,
    id: crypto.randomUUID(),
    created: new Date().toISOString(),
    version,
  };
  if (pending.size >= 100) pending.delete(pending.keys().next().value!);
  pending.set(a.id, a);
  return a;
}
export async function getNotes(): Promise<Note[]> {
  try {
    return JSON.parse(localStorage.getItem(storageKey) ?? '[]') as Note[];
  } catch {
    throw new Error('Allow site storage to use the notebook. You can still export from the report.');
  }
}
export async function modifyNotes(action: 'comment' | 'save' | 'remove', id: string, body?: string) {
  const list = await getNotes();
  const existing = list.find((n) => n.analysis.id === id);
  if (action === 'save' && !existing) {
    const a = pending.get(id);
    if (!a) throw new Error('Run the question again to save it.');
    list.unshift({ analysis: a, comments: [] });
  } else if (action === 'comment' && body?.trim() && existing) {
    existing.comments.push({ body: body.trim(), created: new Date().toISOString() });
  }
  const updated = action === 'remove' ? list.filter((n) => n.analysis.id !== id) : list;
  try {
    localStorage.setItem(storageKey, JSON.stringify(updated));
  } catch {
    throw new Error('Storage unavailable. Export the result or free some space.');
  }
  return updated;
}
