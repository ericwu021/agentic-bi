import { McpServer } from '@modelcontextprotocol/server';
import { type OpenSnapshot } from '../data/duckSnapshotStore';
import { reports } from '../catalog';
import { policy } from '../policy';
import { publicError } from '../problem';
import { createRegistry } from './registry';
import { buildMcpBridge, evidenceText } from './adHocMcpBridge';

/** One permission-filtered registry powers both MCP transports and in-app tools. */
export function createMcpServer(s: OpenSnapshot) {
  const server = new McpServer({ name: 'agentic-bi', version: '0.1.0' });
  const allowed = policy(s, 'mcp');
  const tools = createRegistry(s, allowed);
  const bridge = buildMcpBridge(tools);
  for (const t of tools) {
    server.registerTool(
      t.name,
      {
        description: t.description,
        inputSchema: t.schema,
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      async (args) => {
        try {
          const result = await bridge.call(t.name, args);
          return { content: [{ type: 'text' as const, text: evidenceText(result) }] };
        } catch (e) {
          return { isError: true, content: [{ type: 'text' as const, text: publicError(e).message }] };
        }
      },
    );
  }
  for (const report of allowed) {
    server.registerPrompt('review_' + report, { description: reports[report].description }, () => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `${reports[report].question} Use summarize_${report} and rank_${report} to verify. Include dates, scope, source and any limits. Separate observations from hypotheses.`,
          },
        },
      ],
    }));
  }
  return server;
}
