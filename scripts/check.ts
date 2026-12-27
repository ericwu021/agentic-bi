import { workflowInputs } from '../src/lib/operations/adapters';
import { snapshot, closeSnapshot } from '../src/lib/data/duckSnapshotStore';
import { readBoard } from '../src/lib/data/board';
import { selectedReports } from '../src/lib/data/load';
import { publicError } from '../src/lib/problem';
async function main() {
  const s = await snapshot();
  const allowed = selectedReports(process.env.BI_REPORTS, s.available);
  if (!allowed.length) throw new Error('No reports available');
  console.log(s.source, s.version, 'through', s.asOf);
  for (const report of allowed) {
    if (report === 'delivery' || report === 'replenish') {
      const { extra } = await workflowInputs(s, allowed, report);
      if (extra) console.log(report, 'Supplemental files checked', Object.keys(extra));
    }
    const board = await readBoard(s, { report, days: s.days.at(-1)!, filters: {} });
    console.log(report, board.count, 'observations', board.current);
  }
}
main()
  .catch((e) => {
    console.error(publicError(e).message);
    process.exitCode = 1;
  })
  .finally(closeSnapshot);
