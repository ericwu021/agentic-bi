import { snapshot, closeSnapshot } from '../src/lib/data/duckSnapshotStore';
import { policy } from '../src/lib/policy';
import { isReport, reports } from '../src/lib/catalog';
import { runAdHocAgent } from '../src/lib/agent/adHocAgentRun';
import { Problem, publicError } from '../src/lib/problem';
async function main() {
  const s = await snapshot();
  const [report = policy(s)[0], ...args] = process.argv.slice(2);
  if (!isReport(report)) throw new Problem(400, 'Pass a report ID followed by a question.');
  const result = await runAdHocAgent(s, {
    scope: { report, days: s.days.at(-1)!, filters: {} },
    mode: args[0] === '--model' ? 'model' : 'local',
    question: args.filter((x) => x !== '--model').join(' ') || reports[report].question,
  });
  console.log(result.answer);
  if (result.interpretation) console.log('\nModel suggestion\n' + result.interpretation);
  if (result.modelUnavailable) console.error('The model did not finish. Showing local calculations.');
  for (const e of result.evidence) console.log('\n' + e.tool, JSON.stringify(e.output, null, 2));
}
main()
  .catch((e) => {
    console.error(publicError(e).message);
    process.exitCode = 1;
  })
  .finally(closeSnapshot);
