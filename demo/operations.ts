import {
  type Inputs,
  type RecordSet,
  type Area,
  areaFrom,
  prepare,
  recordKey,
  transition,
} from '../src/lib/operations/engine';
const volatile = new Map<string, RecordSet<Area>>();
export async function operate(url: URL, body: unknown, input: Inputs) {
  const area = areaFrom(url, input.reports),
    key = 'agentic-bi.ops.' + recordKey(area, input);
  const data = prepare(area, input);
  const reset = url.pathname === '/api/demo-reset';
  const run = () => {
    let text: string | null = null;
    try {
      text = localStorage.getItem(key);
    } catch {
      /* Read-only browsing still works. */
    }
    let old: RecordSet<Area> | undefined = volatile.get(key);
    if (text) {
      try {
        old = JSON.parse(text) as RecordSet<Area>;
      } catch {
        if (!reset)
          throw new Error('The saved demo data is unreadable. Clear the demo site data and try again.');
      }
    }
    const { view, record, changed } = transition(
      area,
      data,
      input,
      reset ? undefined : old,
      reset ? undefined : body,
    );
    if (reset) {
      view.rev = record.rev = (old?.rev ?? 0) + 1;
    }
    if (changed) {
      try {
        localStorage.setItem(key, JSON.stringify(record));
      } catch {
        if (body) throw new Error('Allow site storage or free some space to save this change.');
        volatile.set(key, record);
      }
    }
    return view;
  };
  return navigator.locks ? navigator.locks.request(key, run) : run();
}
