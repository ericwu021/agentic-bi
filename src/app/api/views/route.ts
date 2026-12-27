import { snapshot } from '@/lib/data/duckSnapshotStore';
import { policy, allow } from '@/lib/policy';
import { handle } from '@/lib/http';
import { workflowInputs } from '@/lib/operations/adapters';
import { detailReport, reportView } from '@/lib/operations/reportViews';
export const runtime = 'nodejs';
export function GET(req: Request) {
  return handle(req, async () => {
    const id = detailReport(new URL(req.url));
    const s = await snapshot();
    const reports = policy(s);
    allow(reports, id);
    return reportView(id, await workflowInputs(s, reports, id));
  });
}
