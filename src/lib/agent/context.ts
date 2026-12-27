import { fitToolResult } from '../tools/toolResultFit';
const CONTEXT_BUDGET_CHARS = 64000;
const COMPACTED_TOOL_CHARS = 3000;
/** Compact only earlier observations. Keep the newest batch intact for the next reasoning step. */
export function messagesChars(msgs: Message[]): number {
  let n = 0;
  for (const m of msgs) {
    n += m.content?.length ?? 0;
    for (const tc of m.tool_calls ?? []) n += tc.function.arguments.length;
  }
  return n;
}
export function compactToolResults(msgs: Message[], keepFrom: number): number {
  let total = messagesChars(msgs);
  let compacted = 0;
  for (let i = 0; i < keepFrom && total > CONTEXT_BUDGET_CHARS; i++) {
    const m = msgs[i];
    if (m.role !== 'tool' || !m.content || m.content.length <= COMPACTED_TOOL_CHARS + 200) continue;
    const before = m.content.length;
    m.content = fitToolResult(m.content, { max: COMPACTED_TOOL_CHARS });
    total -= before - m.content.length;
    compacted += 1;
  }
  return compacted;
}

export type Message = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: UpstreamToolCall[];
  tool_call_id?: string;
};

export type UpstreamToolCall = { id: string; type?: string; function: { name: string; arguments: string } };
export function countTrailingToolMessages(msgs: Message[]): number {
  let n = 0;
  for (let i = msgs.length - 1; i >= 0 && msgs[i].role === 'tool'; i--) n += 1;
  return n;
}

export function isCompleteJson(s: string): boolean {
  try {
    JSON.parse(s || '{}');
    return true;
  } catch {
    return false;
  }
}
