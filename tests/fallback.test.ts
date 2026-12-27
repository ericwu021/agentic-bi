import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { runAdHocAgent } from '../src/lib/agent/adHocAgentRun';
import { snapshot, closeSnapshot } from '../src/lib/data/duckSnapshotStore';

test('interrupted model generation keeps a computed answer and labels the fallback', async () => {
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    res.end('data: [DONE]\n');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    process.env.BI_MODEL_URL = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/chat';
    process.env.BI_MODEL_NAME = 'test';
    const s = await snapshot();
    const input = {
      scope: { report: 'business' as const, days: 28 as const, filters: {} },
      mode: 'model' as const,
    };
    const result = await runAdHocAgent(s, { ...input, question: 'What drove the change in revenue?' });
    assert.equal(result.modelUnavailable, true);
    assert.match(result.answer, /82\.6%/);
    assert.equal(result.interpretation, undefined);
    await assert.rejects(
      runAdHocAgent(s, { ...input, question: 'How could we evaluate a return policy?' }),
      /incomplete/,
    );
  } finally {
    delete process.env.BI_MODEL_URL;
    delete process.env.BI_MODEL_NAME;
    server.close();
    await closeSnapshot();
  }
});
