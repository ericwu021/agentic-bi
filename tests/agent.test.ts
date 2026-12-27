import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { snapshot, closeSnapshot } from '../src/lib/data/duckSnapshotStore';
import { createRegistry } from '../src/lib/tools/registry';
import { buildMcpBridge } from '../src/lib/tools/adHocMcpBridge';
import { modelEndpoint, readModelStream } from '../src/lib/agent/provider';
import { modelAnalysis, runAdHocAgent } from '../src/lib/agent/adHocAgentRun';
import { compactToolResults, countTrailingToolMessages, type Message } from '../src/lib/agent/context';
import { guard, requireToken, jsonBody } from '../src/lib/http';
import { brief } from '../src/lib/knowledge/export';
import { policy } from '../src/lib/policy';
import type { Scope } from '../src/lib/catalog';
after(closeSnapshot);
const scope: Scope = { report: 'business', days: 28, filters: { region: 'North' } };
test('tool visibility, call authorization and strict inputs all use the same policy', async () => {
  const s = await snapshot();
  const bridge = buildMcpBridge(createRegistry(s, ['business'], scope));
  assert.equal(bridge.has('rank_social'), false);
  await assert.rejects(bridge.call('rank_social', {}));
  await assert.rejects(bridge.call('summarize_business', { region: 'East' }));
  await assert.rejects(bridge.call('rank_business', { metric: 'share', by: 'region' }));
  const e = await bridge.call('rank_business', { metric: 'units', by: 'region', limit: '2' });
  assert.equal(e.input.limit, 2);
  assert.deepEqual(e.output.scope, scope);
  assert.throws(() => createRegistry(s, ['omni'], scope));
  assert.deepEqual(policy({ ...s, source: 'Local CSV' }, 'mcp'), []);
});
test('model adapter assembles interleaved calls from fragmented UTF-8', async () => {
  const frames = [
    {
      choices: [
        {
          delta: {
            content: 'Let’s check',
            tool_calls: [
              { index: 1, id: 'b', function: { name: 'rank_business', arguments: '{"by":' } },
              { index: 0, id: 'a', function: { name: 'summarize_business', arguments: '{}' } },
            ],
          },
        },
      ],
    },
    {
      choices: [
        {
          delta: { tool_calls: [{ index: 1, function: { arguments: '"region"}' } }] },
          finish_reason: 'tool_calls',
        },
      ],
    },
  ];
  const data = new TextEncoder().encode(
    frames.map((frame) => 'data: ' + JSON.stringify(frame) + '\r\n\r\n').join('') + 'data: [DONE]\n',
  );
  const res = new Response(
    new ReadableStream({
      start(c) {
        for (let i = 0; i < data.length; i += 3) c.enqueue(data.slice(i, i + 3));
        c.close();
      },
    }),
  );
  const parsed = await readModelStream(res);
  assert.equal(parsed.content, 'Let’s check');
  assert.deepEqual(
    parsed.tool_calls.map((t) => t.id),
    ['a', 'b'],
  );
  assert.equal(parsed.tool_calls[1].function.arguments, '{"by":"region"}');
  await assert.rejects(
    readModelStream(new Response('data: {"error":{"message":"private"}}\n')),
    (e) => e instanceof Error && !e.message.includes('private'),
  );
  await assert.rejects(
    readModelStream(new Response('data: {"choices":[{"delta":{"content":"partial"}}]}\n')),
  );
});
test('model can correct a rejected tool call without seeing restricted data', async () => {
  const bridge = buildMcpBridge(createRegistry(await snapshot(), ['business'], scope));
  let round = 0;
  const answer = await modelAnalysis(bridge, scope, 'What moved?', async (msgs) => {
    round++;
    if (round === 2) assert.match(msgs.at(-1)!.content!, /unavailable/);
    if (round === 3) {
      assert.match(msgs.at(-1)!.content!, /contributions/);
      return { content: 'Read the split.', tool_calls: [], finishReason: 'stop' };
    }
    return {
      content: '',
      tool_calls: [
        { id: 'x' + round, function: { name: round === 1 ? 'other' : 'explain_growth', arguments: '{}' } },
      ],
      finishReason: 'tool_calls',
    };
  });
  assert.deepEqual(
    answer.evidence.map((e) => e.tool),
    ['summarize_business', 'explain_growth'],
  );
  assert.equal(round, 3);
});
test('model tool loops have a hard stop', async () => {
  const bridge = buildMcpBridge(createRegistry(await snapshot(), ['business'], scope));
  let rounds = 0;
  await assert.rejects(
    modelAnalysis(bridge, scope, 'Compare', async () => ({
      content: '',
      tool_calls: [{ id: String(++rounds), function: { name: 'summarize_business', arguments: '{}' } }],
      finishReason: 'tool_calls',
    })),
    /budget/,
  );
  assert.equal(rounds, 6);
});
test('context compaction preserves the latest batch', () => {
  const old = 'x'.repeat(67000),
    recent = 'y'.repeat(7000);
  const messages: Message[] = [
    { role: 'tool', content: old },
    { role: 'assistant', content: null },
    { role: 'tool', content: recent },
  ];
  assert.equal(compactToolResults(messages, messages.length - countTrailingToolMessages(messages)), 1);
  assert.ok(messages[0].content!.length <= 3000);
  assert.equal(messages.at(-1)?.content, recent);
});
test('miss, clarification and recovery leave no invented evidence', async () => {
  const s = await snapshot();
  const miss = await runAdHocAgent(s, { scope, question: 'What is the weather?', mode: 'local' });
  assert.equal(miss.status, 'clarify');
  assert.equal(miss.evidence.length, 0);
  const answer = await runAdHocAgent(s, { scope, question: 'Compare revenue by category', mode: 'local' });
  assert.equal(answer.status, 'answered');
  assert.match(brief(answer), /rank_business/);
  assert.match(brief(answer, [{ created: answer.created, body: '<tag>' }]), /    <tag>/);
});
test('loopback requests, model URL validation and size limits', async () => {
  const req = new Request('http://127.0.0.1:3000/', { headers: { host: '127.0.0.1:3000' } });
  guard(req);
  assert.throws(() => guard(new Request(req, { headers: { host: 'example.org' } })));
  assert.throws(() =>
    guard(new Request(req, { headers: { host: '127.0.0.1:3000', origin: 'https://example.org' } })),
  );
  assert.throws(() => requireToken(req));
  assert.throws(() => modelEndpoint('http://example.org/model'));
  assert.equal(modelEndpoint('http://localhost:9000/chat').hostname, 'localhost');
  await assert.rejects(
    jsonBody(
      new Request(req, {
        method: 'POST',
        body: '{"abc":1}',
        headers: { 'Content-Type': 'application/json' },
      }),
      2,
    ),
  );
});

test('model prose with new numerical claims stays out of a calculated answer', async () => {
  const s = await snapshot();
  const bridge = buildMcpBridge(createRegistry(s, ['business'], scope));
  const result = await modelAnalysis(
    bridge,
    scope,
    'What changed?',
    async () => ({ content: 'There were 42 more orders.', tool_calls: [], finishReason: 'stop' }),
    undefined,
    undefined,
    { answer: 'Observed totals', status: 'answered', evidence: [] },
  );
  assert.equal(result.answer, 'Observed totals');
  assert.equal(result.interpretation, undefined);
});
