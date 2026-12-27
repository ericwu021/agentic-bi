import { handle, jsonBody, noStore } from '@/lib/http';
import { snapshot } from '@/lib/data/duckSnapshotStore';
import { runAdHocAgent, askSchema } from '@/lib/agent/adHocAgentRun';
import { Problem, publicError } from '@/lib/problem';
import { policy, allow } from '@/lib/policy';
import { validateScope } from '@/lib/data/board';
import { remember } from '@/lib/knowledge/notebook';
export const runtime = 'nodejs';
export function POST(req: Request) {
  return handle(req, async () => {
    const input = askSchema.safeParse(await jsonBody(req));
    if (!input.success) throw new Problem(400, 'Invalid question or filters.');
    const s = await snapshot();
    allow(policy(s), input.data.scope.report);
    validateScope(s, input.data.scope);
    const encoder = new TextEncoder();
    const cancelled = new AbortController();
    const signal = AbortSignal.any([req.signal, cancelled.signal]);
    const stream = new ReadableStream({
      async start(controller) {
        const send = (event: unknown) => {
          if (!signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'));
        };
        try {
          const result = await runAdHocAgent(s, input.data, (step) => send({ step }), signal);
          if (!signal.aborted) {
            remember(result);
            send({ result });
          }
        } catch (e) {
          send({ error: publicError(e).message });
        } finally {
          if (!cancelled.signal.aborted) controller.close();
        }
      },
      cancel() {
        cancelled.abort();
      },
    });
    return new Response(stream, {
      headers: {
        ...noStore,
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'X-Accel-Buffering': 'no',
      },
    });
  });
}
