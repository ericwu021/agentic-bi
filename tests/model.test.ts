import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { snapshot, closeSnapshot } from '../src/lib/data/duckSnapshotStore';
import { runAdHocAgent } from '../src/lib/agent/adHocAgentRun';
import { questionScope } from '../src/lib/agent/questionScope';
import type { Scope } from '../src/lib/catalog';

after(closeSnapshot);
const scope: Scope = { report: 'business', days: 28, filters: {} };
test('scope narrowing preserves the original filters and rejects conflicting selections', async () => {
  const s = await snapshot();
  const narrowed = questionScope(s, scope, 'Revenue for Packs in North for the last 7 days?');
  assert.deepEqual(narrowed, {
    report: 'business',
    filters: { category: 'Packs', region: 'North' },
    days: 7,
  });
  assert.deepEqual(scope.filters, {});
  assert.throws(() => questionScope(s, narrowed, 'What about South?'), /Clear/);
  assert.throws(() => questionScope(s, scope, 'Revenue over the last 90 days?'), /period/);
});
test('a model response cannot replace a computed result or omit its evidence', async () => {
  let sawDetailedEvidence = false;
  const server = createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk.toString();
    sawDetailedEvidence = raw.includes('rank_social') && raw.includes('segments') && raw.includes('Flask');
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    res.end(
      'data: ' +
        JSON.stringify({
          choices: [{ delta: { content: 'My guess is different.' }, finish_reason: 'stop' }],
        }) +
        '\n\ndata: [DONE]\n\n',
    );
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    process.env.BI_MODEL_URL =
      'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/v1/chat/completions';
    process.env.BI_MODEL_NAME = 'test';
    const result = await runAdHocAgent(await snapshot(), {
      scope: { ...scope, report: 'social' },
      question: 'Which product has the most negative mentions?',
      mode: 'model',
    });
    assert.ok(sawDetailedEvidence);
    assert.match(result.answer, /Flask/);
    assert.doesNotMatch(result.answer, /guess/);
    assert.deepEqual(
      result.evidence.map((e) => e.tool),
      ['summarize_social', 'rank_social'],
    );
    assert.equal(result.interpretation, 'My guess is different.');
  } finally {
    delete process.env.BI_MODEL_URL;
    delete process.env.BI_MODEL_NAME;
    server.close();
  }
});
