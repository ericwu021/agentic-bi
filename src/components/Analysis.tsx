import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Download,
  LoaderCircle,
  RefreshCw,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import type { Analysis, AskInput } from '@/lib/agent/adHocAgentRun';
import { reports, format, prettyDate, type Board, type WindowInfo } from '@/lib/catalog';
import { downloadBrief } from '@/lib/knowledge/export';
import { ask, explain, modifyNotes } from './api';

function toolTitle(id: string) {
  if (id === 'explain_growth') return 'Revenue drivers';
  if (id === 'prioritize_locations') return 'Replenishment priorities';
  if (id.startsWith('trend_')) return 'Daily trend';
  if (id.startsWith('rank_')) return 'Segment ranking';
  return 'Metric comparison';
}
const exactAmount = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const signedAmount = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  signDisplay: 'exceptZero',
});

function RevenueEvidence({ output }: { output: Record<string, unknown> }) {
  const { currentRevenue, previousRevenue, change, contributions } = output;
  if (
    typeof currentRevenue !== 'number' ||
    typeof previousRevenue !== 'number' ||
    typeof change !== 'number'
  )
    return null;
  const top = Array.isArray(contributions) ? contributions[0] : undefined;
  return (
    <dl className="reconciliation" aria-label="Revenue comparison in USD">
      <dt>Previous revenue</dt>
      <dd>{exactAmount.format(previousRevenue)}</dd>
      <dt>Current revenue</dt>
      <dd>{exactAmount.format(currentRevenue)}</dd>
      <dt className="net">Net change</dt>
      <dd className="net">{signedAmount.format(change)}</dd>
      {typeof top?.name === 'string' && typeof top.delta === 'number' && (
        <>
          <dt>{top.name} contribution</dt>
          <dd>{signedAmount.format(top.delta)}</dd>
        </>
      )}
    </dl>
  );
}

export function Evidence({ analysis }: { analysis: Analysis }) {
  if (!analysis.evidence.length) return null;
  return (
    <details className="evidence">
      <summary>
        <CircleCheck size={16} /> {analysis.evidence.length} tool{' '}
        {analysis.evidence.length === 1 ? 'result' : 'results'}
        <ChevronRight size={15} />
      </summary>
      {analysis.evidence.map((e, index) => {
        const w = e.output.window as WindowInfo;
        return (
          <details className="result" key={index}>
            <summary>
              <ChevronRight size={15} />
              {toolTitle(e.tool)}
            </summary>
            <p>
              {String(e.output.source)} · {String(e.output.rows)} rows
              <br />
              {prettyDate(w.from)} – {prettyDate(w.to, true)}
              <br />
              vs. {prettyDate(w.previousFrom)} – {prettyDate(w.previousTo, true)}
            </p>
            {e.tool === 'explain_growth' && <RevenueEvidence output={e.output} />}
            <pre>{JSON.stringify(e, null, 2)}</pre>
          </details>
        );
      })}
    </details>
  );
}
export function Answer({ analysis: a }: { analysis: Analysis }) {
  const growth = !a.generated && a.evidence.find((e) => e.tool === 'explain_growth');
  const data = growth ? (growth.output.contributions as { name: string; delta: number }[]) : [];
  const max = Math.max(1, ...data.map((c) => Math.abs(c.delta)));
  return (
    <div className="answer">
      {a.modelUnavailable && (
        <p className="model-label">The model did not finish. Showing local calculations.</p>
      )}
      {a.generated && <p className="model-label">Model response · Verify against the tool results</p>}
      {a.answer
        .replace(/\*\*/g, '')
        .split('\n\n')
        .map((p, i) => (
          <p key={i}>
            {p
              .split(/((?:[−+$-]*\d[\d,]*(?:\.\d+)?%?))/g)
              .map((s, n) => (n % 2 ? <strong key={n}>{s}</strong> : s))}
          </p>
        ))}
      {data.length > 1 && (
        <div className="contributions">
          <h3>Revenue change by category</h3>
          {data.slice(0, 5).map((c) => (
            <div className="bar" key={c.name}>
              <span title={c.name}>{c.name}</span>
              <i>
                <b
                  style={{
                    width: (Math.abs(c.delta) * 100) / max + '%',
                    background: c.delta < 0 ? '#c14c40' : undefined,
                  }}
                />
              </i>
              <strong>
                {c.delta > 0 ? '+' : ''}
                {format('revenue', c.delta, true)}
              </strong>
            </div>
          ))}
        </div>
      )}
      <Evidence analysis={a} />
      {a.interpretation && (
        <details className="interpretation">
          <summary>
            <ChevronRight size={15} />
            Model suggestion
          </summary>
          <p>{a.interpretation.replace(/\*\*/g, '')}</p>
          <small>Check the suggestion against the evidence.</small>
        </details>
      )}
    </div>
  );
}
export default function Assistant({
  board,
  configured,
  close,
  open,
}: {
  board: Board;
  configured: boolean;
  close: () => void;
  open: boolean;
}) {
  const { scope } = board;
  const report = reports[scope.report];
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'local' | 'model'>('local');
  const [result, setResult] = useState<Analysis>();
  const [history, setHistory] = useState<Analysis[]>([]);
  const [step, setStep] = useState('');
  const [notice, setNotice] = useState('');
  const [question, setQuestion] = useState(report.question);
  const [example, setExample] = useState(true);
  const [saved, setSaved] = useState(new Set<string>());
  const current = useRef<AbortController | null>(null);
  const prompt = useRef<HTMLTextAreaElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  async function run(text: string, engine: AskInput['mode'], sample = false) {
    const q = text.trim();
    if (!q) return;
    current.current?.abort();
    const ac = new AbortController();
    current.current = ac;
    setNotice('');
    setStep('Reading metrics');
    setExample(sample);
    setQuestion(q);
    setInput('');
    if (result && !sample)
      setHistory((old) => [result, ...old.filter((o) => o.id !== result.id)].slice(0, 8));
    setResult(undefined);
    pane.current?.scrollTo({ top: 0 });
    try {
      const response = await ask(
        { scope, question: q, mode: engine },
        (s) => {
          if (!ac.signal.aborted) setStep(toolTitle(s));
        },
        ac.signal,
      );
      if (!ac.signal.aborted) setResult(response);
    } catch (e) {
      if (!ac.signal.aborted) setNotice(explain(e));
    } finally {
      if (!ac.signal.aborted) setStep('');
    }
  }
  useEffect(() => {
    void run(report.question, 'local', true);
    return () => {
      current.current?.abort();
    };
  }, [board]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!step) void run(input, mode);
  };
  async function save(a: Analysis) {
    try {
      await modifyNotes('save', a.id);
      setSaved((prev) => new Set(prev).add(a.id));
      setNotice('');
    } catch (e) {
      setNotice(explain(e));
    }
  }
  const next =
    scope.report === 'business'
      ? ['Which region gained the most revenue?', 'What was the peak day for orders?']
      : [
          'Show the daily trend for ' +
            (scope.report === 'delivery'
              ? 'cost ratio'
              : scope.report === 'replenish'
                ? 'availability'
                : scope.report === 'omni'
                  ? 'market share'
                  : scope.report === 'trace'
                    ? 'trace rate'
                    : scope.report === 'social'
                      ? 'sentiment'
                      : 'open capacity'),
          'Summarize performance',
        ];
  return (
    <aside aria-label="Analysis assistant" className={'assistant' + (open ? ' visible' : '')}>
      <div className="assistant-top">
        <Sparkles className="blue" size={20} />
        <h2>Ask Agentic BI</h2>
        <button
          className="icon push"
          title="Reset analysis"
          aria-label="Reset analysis"
          onClick={() => {
            setHistory([]);
            setMode('local');
            void run(report.question, 'local', true);
          }}
        >
          <RefreshCw size={16} />
        </button>
        <button className="icon" aria-label="Close analysis" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <div className="chat-stream" ref={pane}>
        <div className="chat-label">
          {example ? 'Example analysis' : result?.mode === 'model' ? 'Model analysis' : 'Your question'}
        </div>
        <div className="question">{question}</div>
        {step && (
          <p className="pending" role="status">
            <LoaderCircle className="spin" size={16} /> {step}…
          </p>
        )}
        {result && (
          <>
            <div className="answer-head">
              <Sparkles size={16} />
              {result.mode === 'local' || result.modelUnavailable ? 'Local tools' : 'Model + tools'}
              <span>·</span>
              {result.scope.days} days
              {Object.keys(result.scope.filters).length
                ? ' · ' + Object.values(result.scope.filters).join(' / ')
                : ' · All data'}
            </div>
            <Answer analysis={result} />
            {result.status === 'answered' && (
              <div className="actions">
                <button onClick={() => save(result)} disabled={saved.has(result.id)}>
                  {saved.has(result.id) ? (
                    <>
                      <Check />
                      Saved
                    </>
                  ) : (
                    <>
                      <Bookmark />
                      Save
                    </>
                  )}
                </button>
                <button onClick={() => downloadBrief(result)}>
                  <Download />
                  Export
                </button>
              </div>
            )}
          </>
        )}
        {notice && (
          <p role="alert" className="alert">
            {notice}{' '}
            <button
              onClick={() => {
                setInput(question);
                prompt.current?.focus();
              }}
            >
              Edit question
            </button>
          </p>
        )}
        {history.length > 0 && (
          <details className="history">
            <summary>
              <ChevronRight size={15} />
              Earlier questions ({history.length})
            </summary>
            {history.map((a) => (
              <button
                key={a.id}
                onClick={() => {
                  setInput(a.question);
                  prompt.current?.focus();
                }}
              >
                {a.question}
              </button>
            ))}
          </details>
        )}
      </div>
      <div className="composer">
        {!step && (
          <div className="suggestions">
            {(example ? next : [report.question, next[1]])
              .filter((q) => q !== question)
              .map((q) => (
                <button key={q} onClick={() => run(q, 'local')}>
                  {q}
                  <ArrowUpRight size={14} />
                </button>
              ))}
          </div>
        )}
        <form onSubmit={submit} className="ask-box">
          <textarea
            aria-label="Ask a question"
            ref={prompt}
            value={input}
            disabled={!!step}
            maxLength={1200}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="Ask about this report…"
            rows={2}
          />
          <div className="row">
            {configured ? (
              <label className="select small">
                {mode === 'model' ? 'Model' : 'Local tools'}
                <ChevronDown size={13} />
                <select
                  aria-label="Answer mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as AskInput['mode'])}
                >
                  <option value="local">Local tools</option>
                  <option value="model">Configured model</option>
                </select>
              </label>
            ) : (
              <span className="local">
                <i />
                Local tools
              </span>
            )}
            {step ? (
              <button
                type="button"
                aria-label="Stop analysis"
                className="send push"
                onClick={() => {
                  current.current?.abort();
                  setStep('');
                  setInput(question);
                  setNotice('Analysis stopped.');
                }}
              >
                <Square size={15} />
              </button>
            ) : (
              <button className="send push" type="submit" aria-label="Ask" disabled={!input.trim()}>
                <ArrowUp size={18} />
              </button>
            )}
          </div>
        </form>
        {mode === 'model' && <small>Questions and selected data go to your model provider.</small>}
      </div>
    </aside>
  );
}
