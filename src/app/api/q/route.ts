import { handle, jsonBody } from '@/lib/http';
import { snapshot } from '@/lib/data/duckSnapshotStore';
import { policy } from '@/lib/policy';
import { noteCommand, notebook } from '@/lib/knowledge/notebook';
import { Problem } from '@/lib/problem';
export const runtime = 'nodejs';
export function GET(req: Request) {
  return handle(req, async () => {
    const s = await snapshot();
    return notebook(s.version, policy(s));
  });
}
export function POST(req: Request) {
  return handle(req, async () => {
    const cmd = noteCommand.safeParse(await jsonBody(req));
    if (!cmd.success) throw new Problem(400, 'Invalid notebook request.');
    const s = await snapshot();
    return notebook(s.version, policy(s), cmd.data);
  });
}
