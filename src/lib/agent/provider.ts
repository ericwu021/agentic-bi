import { Problem } from '../problem';
import type { Bridge } from '../tools/adHocMcpBridge';
import type { Message, UpstreamToolCall } from './context';
export type ModelReply = { content: string; tool_calls: UpstreamToolCall[]; finishReason: string | null };
export type Chat = (
  messages: Message[],
  tools: Bridge['definitions'],
  signal: AbortSignal,
) => Promise<ModelReply>;
const bad = () => new Problem(502, 'The model response was incomplete. Retry or switch to local analysis.');
/** Assemble indexed tool-call fragments across arbitrary UTF-8 chunk boundaries. */
export async function readModelStream(resp: Response): Promise<ModelReply> {
  const reader = resp.body?.getReader();
  if (!reader) throw bad();
  const decoder = new TextDecoder();
  const calls = new Map<number, { id: string; name: string; args: string }>();
  let content = '',
    finishReason: string | null = null,
    buf = '',
    size = 0;
  const consumeLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) return;
    const payload = trimmed.slice(5).trim();
    if (!payload || payload === '[DONE]') return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(payload);
    } catch {
      throw bad();
    }
    if (!parsed || typeof parsed !== 'object' || 'error' in parsed) throw bad();
    const choice = (
      parsed as { choices?: Array<{ delta?: Record<string, unknown>; finish_reason?: string | null }> }
    ).choices?.[0];
    if (choice?.finish_reason) finishReason = choice.finish_reason;
    const delta = choice?.delta;
    if (!delta) return;
    if (typeof delta.content === 'string') content += delta.content;
    const deltaCalls = delta.tool_calls as
      Array<{ index?: number; id?: string; function?: { name?: string; arguments?: string } }> | undefined;
    for (const tc of deltaCalls ?? []) {
      const idx = Number(tc.index ?? 0);
      if (!Number.isInteger(idx) || idx < 0 || idx > 3) throw bad();
      const cur = calls.get(idx) ?? { id: '', name: '', args: '' };
      if (tc.id) cur.id = tc.id;
      if (tc.function?.name) cur.name = tc.function.name;
      if (tc.function?.arguments) cur.args += tc.function.arguments;
      calls.set(idx, cur);
    }
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 512000) throw bad();
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const line of lines) consumeLine(line);
    }
    buf += decoder.decode();
    if (buf.trim()) consumeLine(buf);
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  const tool_calls = Array.from(calls.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, v]) => ({ id: v.id, type: 'function', function: { name: v.name, arguments: v.args } }));
  if (
    !finishReason ||
    !['stop', 'tool_calls'].includes(finishReason) ||
    tool_calls.some((t) => !t.id || !t.function.name || t.function.arguments.length > 4096) ||
    (!content && !tool_calls.length)
  )
    throw bad();
  return { content, tool_calls, finishReason };
}
export function modelEndpoint(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Problem(503, 'Configure a full Chat Completions URL.');
  }
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(
      url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
    )
  )
    throw new Problem(
      503,
      'Use HTTPS or a loopback model server. Put credentials in the server key setting.',
    );
  return url;
}
export const chat: Chat = async (messages, tools, signal) => {
  const model = process.env.BI_MODEL_NAME?.trim(),
    url = process.env.BI_MODEL_URL?.trim(),
    key = process.env.BI_MODEL_KEY?.trim();
  if (!model || !url) throw new Problem(503, 'No model is configured. Select Local tools.');
  const endpoint = modelEndpoint(url);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(key ? { Authorization: 'Bearer ' + key } : {}),
      },
      body: JSON.stringify({ model, messages, stream: true, ...(tools.length ? { tools } : {}) }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Problem(502, `Model returned HTTP ${response.status}. Check the server configuration.`);
    }
    return await readModelStream(response);
  } catch (e) {
    if (e instanceof Problem) throw e;
    throw new Problem(502, 'Model unavailable or timed out. Retry with Local tools.');
  }
};
