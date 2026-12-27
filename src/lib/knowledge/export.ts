import type { Analysis } from '../agent/adHocAgentRun';
import { reports } from '../catalog';
import type { Note } from './notebook';

/** Use indented code blocks for untrusted prose and JSON so a Markdown viewer cannot run embedded HTML. */
function block(s: string) {
  return s
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => '    ' + line)
    .join('\n');
}
export function brief(a: Analysis, comments: Note['comments'] = []) {
  return (
    [
      '# Agentic BI · ' + reports[a.scope.report].name,
      'Generated ' +
        a.created +
        ' with ' +
        (a.mode === 'local' || a.modelUnavailable ? 'local rules' : 'a configured model and local tools') +
        '.',
      '## Question',
      block(a.question),
      a.generated ? '## Model response' : '## Finding',
      block(a.answer),
      ...(a.interpretation ? ['## Model suggestion', block(a.interpretation)] : []),
      '## Scope',
      block(JSON.stringify({ version: a.version, ...a.scope }, null, 2)),
      '## Evidence',
      ...a.evidence.flatMap((e, i) => [
        '### ' + (i + 1) + '. ' + e.tool,
        block(JSON.stringify({ input: e.input, output: e.output }, null, 2)),
      ]),
      ...(comments.length
        ? ['## Discussion', ...comments.map((c) => block(c.created + '\n' + c.body))]
        : []),
    ].join('\n\n') + '\n'
  );
}
export function downloadBrief(a: Analysis, comments: Note['comments'] = []) {
  const url = URL.createObjectURL(new Blob([brief(a, comments)], { type: 'text/markdown;charset=utf-8' }));
  const el = document.createElement('a');
  el.download = 'agentic-bi-' + a.scope.report + '-' + a.created.slice(0, 10) + '.md';
  el.href = url;
  el.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
