import { handle } from '@/lib/http';
import { snapshot } from '@/lib/data/duckSnapshotStore';
import { workspace } from '@/lib/policy';
export const runtime = 'nodejs';
export function GET(req: Request) {
  return handle(req, async () => workspace(await snapshot()));
}
