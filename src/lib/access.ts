import type { ReportId } from './catalog';
import { Problem } from './problem';
export function allow(ids: readonly ReportId[], id: ReportId) {
  if (!ids.includes(id)) throw new Problem(403, 'This report is unavailable in the current policy.');
}
