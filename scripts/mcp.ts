import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { snapshot, closeSnapshot } from '../src/lib/data/duckSnapshotStore';
import { createMcpServer } from '../src/lib/tools/mcp';
import { publicError } from '../src/lib/problem';

async function start() {
  const server = createMcpServer(await snapshot());
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stdin.once('end', () => void closeSnapshot());
}
start().catch((e) => {
  console.error(publicError(e).message);
  process.exitCode = 1;
});
