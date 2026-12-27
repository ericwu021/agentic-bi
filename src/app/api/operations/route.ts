import { workflowInputs } from '@/lib/operations/adapters';
import { snapshot } from '@/lib/data/duckSnapshotStore';
import { policy } from '@/lib/policy';
import { handle, jsonBody } from '@/lib/http';
import { areaFrom } from '@/lib/operations/engine';
import { transact } from '@/lib/operations/repository';

export const runtime = 'nodejs';
async function operation(req: Request) {
  return handle(req, async () => {
    const s = await snapshot();
    const reports = policy(s);
    const area = areaFrom(new URL(req.url), reports);
    const input = await workflowInputs(s, reports, area);
    return transact(area, input, req.method === 'POST' ? await jsonBody(req, 192 * 1024) : undefined);
  });
}
export { operation as GET, operation as POST };
