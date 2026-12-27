import { handle } from '@/lib/http';
import { snapshot } from '@/lib/data/duckSnapshotStore';
import { readBoard } from '@/lib/data/board';
import { readScope } from '@/lib/scope';
import { policy, allow } from '@/lib/policy';
export const runtime = 'nodejs';
export function GET(req: Request) {
  return handle(req, async () => {
    const scope = readScope(new URL(req.url));
    const s = await snapshot();
    allow(policy(s), scope.report);
    return readBoard(s, scope);
  });
}
