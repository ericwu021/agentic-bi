import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

test(
  'a real stdio session discovers only granted tools and reproduces dashboard totals',
  { timeout: 30000 },
  async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: ['--import', 'tsx', 'scripts/mcp.ts'],
      env: { BI_MCP_REPORTS: 'business', PATH: process.env.PATH ?? '' },
    });
    const client = new Client({ name: 'report-test', version: '1.0.0' });
    try {
      await client.connect(transport);
      const list = await client.listTools();
      assert.deepEqual(list.tools.map((t) => t.name).sort(), [
        'explain_growth',
        'rank_business',
        'summarize_business',
        'trend_business',
      ]);
      assert.deepEqual(
        (await client.listPrompts()).prompts.map((p) => p.name),
        ['review_business'],
      );
      const result = await client.callTool({ name: 'summarize_business', arguments: { days: 28 } });
      const first = result.content[0];
      assert.equal(first.type, 'text');
      if (first.type === 'text') assert.equal(JSON.parse(first.text).current.revenue, 967947.42);
      const denied = await client
        .callTool({ name: 'summarize_social', arguments: {} })
        .catch(() => ({ isError: true }));
      assert.equal(denied.isError, true);
    } finally {
      await client.close();
    }
  },
);
