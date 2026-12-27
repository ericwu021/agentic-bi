import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/server';
import { handle, jsonBody, requireToken, noStore } from '@/lib/http';
import { Problem } from '@/lib/problem';
import { snapshot } from '@/lib/data/duckSnapshotStore';
import { policy } from '@/lib/policy';
import { createMcpServer } from '@/lib/tools/mcp';
export const runtime = 'nodejs';
export function POST(req: Request) {
  return handle(req, async () => {
    requireToken(req);
    const parsedBody = await jsonBody(req, 65536);
    const s = await snapshot();
    if (!policy(s, 'mcp').length) throw new Problem(403, 'No MCP reports are enabled.');
    const server = createMcpServer(s);
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    try {
      await server.connect(transport);
      const response = await transport.handleRequest(req, { parsedBody });
      const body = response.body ? await response.arrayBuffer() : null;
      const headers = new Headers(response.headers);
      headers.set('Cache-Control', noStore['Cache-Control']);
      return new Response(body, { status: response.status, headers });
    } finally {
      await server.close();
    }
  });
}
export function GET(req: Request) {
  return handle(req, async () => {
    requireToken(req);
    return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  });
}
