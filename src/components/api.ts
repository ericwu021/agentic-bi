import type { Analysis, AskInput } from '@/lib/agent/adHocAgentRun';
import type { Note } from '@/lib/knowledge/notebook';

export async function request<T>(url: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    signal,
    cache: 'no-store',
    ...(body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || 'Request failed. Please try again.');
  return json;
}
export async function ask(
  input: AskInput,
  onStep: (s: string) => void,
  signal: AbortSignal,
): Promise<Analysis> {
  const response = await fetch('/api/ask', {
    signal,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error((await response.json()).error || 'Request failed.');
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();
  if (!reader) throw new Error('Could not start analysis.');
  let buffer = '';
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buffer += chunk.value;
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line);
        if (event.error) throw new Error(event.error);
        if (event.step) onStep(event.step);
        if (event.result) return event.result;
      }
    }
  } finally {
    reader.releaseLock();
  }
  throw new Error('The response ended early. Submit the question again.');
}
export const getNotes = () => request<Note[]>('/api/q');
export const modifyNotes = (action: 'comment' | 'save' | 'remove', id: string, body?: string) =>
  request<Note[]>('/api/q', { action, id, body });
export function explain(e: unknown) {
  return e instanceof Error ? e.message : 'Please try again.';
}
