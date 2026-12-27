'use client';
import { preview } from './edition';
import { useEffect, useState } from 'react';
import { CalendarDays, ChevronDown, LoaderCircle, MapPin, Menu, Sparkles, X } from 'lucide-react';
import {
  isReport,
  reportIdFromPath,
  reports,
  prettyDate,
  dimensions,
  labels,
  type Board,
  type Scope,
  type Workspace as Info,
  type Page,
  type MetricId,
  type Filters,
} from '@/lib/catalog';
import { scopeParams } from '@/lib/scope';
import { request, explain } from './api';
import { Mark, Sidebar } from './Identity';
import { Kpis, Trend } from './Trend';
import Breakdown from './Breakdown';
import Assistant from './Analysis';
import Notebook from './Notebook';
import { Tabs, workTabs } from './Operations';
import { isDetail } from '@/lib/operations/reportViews';
import ReportView from './ReportView';
import Q from './Q';
import O2O from './O2O';
import Replenishment from './Replenishment';
import { WorkflowLinks } from './WorkflowLinks';
import { Access } from './Access';

function restore(info: Info, page: Page) {
  const query = new URLSearchParams(location.search);
  const n = info.days.find((d) => d === Number(query.get('days'))) ?? info.days.at(-1)!;
  const filters: Filters = {};
  for (const d of dimensions) {
    const val = query.get(d);
    if (val) filters[d] = val;
  }
  return { report: isReport(page) ? page : info.reports[0], days: n, filters };
}
const pageName = (p: Page) =>
  isReport(p)
    ? reports[p].name
    : p === 'q'
      ? 'Q'
      : p === 'notebook'
        ? 'Notebook'
        : p === 'mcp'
          ? 'MCP tools'
          : 'Data & access';
function tabsFor(p: Page) {
  return p === 'replenish' || p === 'delivery' || p === 'q' || isDetail(p) ? workTabs[p] : undefined;
}
function getTab(p: Page) {
  const items = tabsFor(p);
  const value = new URLSearchParams(location.search).get('tab');
  return items?.find(([key]) => key === value)?.[0] ?? items?.[0][0] ?? 'analytics';
}
function path(page: Page, scope: Scope, tab?: string) {
  if (!isReport(page))
    return (preview ? '?view=' + page : '/' + page) + (tab ? (preview ? '&' : '?') + 'tab=' + tab : '');
  const params = new URLSearchParams(scopeParams(scope));
  params.delete('report');
  if (tab) params.set('tab', tab);
  return preview ? '?view=' + page + '&' + params : '/' + page + '?' + params;
}
function Loading({ text }: { text: string }) {
  return (
    <div className="loading" role="status">
      <LoaderCircle size={17} className="spin" /> {text}
    </div>
  );
}
export default function Workspace({ initial }: { initial?: Page }) {
  const [info, setInfo] = useState<Info>();
  const [page, setPage] = useState<Page>(initial ?? 'business');
  const [scope, setScope] = useState<Scope>();
  const [tab, setTab] = useState('analytics');
  const tabs = tabsFor(page);
  const analytics = isReport(page) && (!tabs || tab === 'analytics');
  const [board, setBoard] = useState<Board>();
  const [metric, setMetric] = useState<MetricId>('revenue');
  const [error, setError] = useState('');
  const [menu, setMenu] = useState(false);
  const [assistant, setAssistant] = useState(false);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const ac = new AbortController();
    request<Info>('/api/workspace', undefined, ac.signal)
      .then((data) => {
        if (ac.signal.aborted) return;
        const p = initial ?? data.reports[0];
        const value = restore(data, p);
        setInfo(data);
        setTab(getTab(p));
        setPage(p);
        setScope(value);
        setMetric(reports[value.report].keys[0]);
      })
      .catch((e) => {
        if (!ac.signal.aborted) setError(explain(e));
      });
    return () => ac.abort();
  }, [initial]);
  useEffect(() => {
    if (!info || !scope || !isReport(page) || !analytics) return;
    setBoard(undefined);
    setError('');
    if (!info.reports.includes(page)) {
      setError('This report is unavailable in your workspace.');
      return;
    }
    const ac = new AbortController();
    request<Board>('/api/board?' + scopeParams(scope), undefined, ac.signal)
      .then((data) => {
        if (!ac.signal.aborted) setBoard(data);
      })
      .catch((e) => {
        if (!ac.signal.aborted) setError(explain(e));
      });
    return () => ac.abort();
  }, [page, scope, info, analytics]);
  useEffect(() => {
    if (!info) return;
    const change = () => {
      const p =
          reportIdFromPath(
            preview ? (new URLSearchParams(location.search).get('view') ?? '') : location.pathname,
          ) ?? info.reports[0],
        s = restore(info, p);
      setScope(s);
      setPage(p);
      setTab(getTab(p));
      setMetric(reports[s.report].keys[0]);
      setMenu(false);
      setAssistant(false);
      setError('');
      setBoard(undefined);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu(false);
        setAssistant(false);
      }
    };
    addEventListener('popstate', change);
    addEventListener('keydown', esc);
    return () => {
      removeEventListener('popstate', change);
      removeEventListener('keydown', esc);
    };
  }, [info]);
  useEffect(() => {
    document.title = pageName(page) + ' · Agentic BI';
  }, [page]);
  if (!info || !scope)
    return (
      <main className="centered">
        {error ? (
          <>
            <h1>Workspace unavailable</h1>
            <p className="alert">{error}</p>
            <button className="primary" onClick={() => location.reload()}>
              Retry
            </button>
          </>
        ) : (
          <Loading text="Opening Agentic BI…" />
        )}
      </main>
    );
  const home = info.reports[0];
  const go = (p: Page, next?: Scope) => {
    const value = next ?? { report: isReport(p) ? p : scope.report, days: scope.days, filters: {} };
    setMetric(reports[value.report].keys[0]);
    setPage(p);
    setTab(tabsFor(p)?.[0][0] ?? 'analytics');
    setScope(value);
    setError('');
    setBoard(undefined);
    setMenu(false);
    setAssistant(false);
    window.history.pushState(null, '', path(p, value));
    window.scrollTo({ top: 0 });
  };
  const update = (value: Scope) => {
    setBoard(undefined);
    setScope(value);
    setError('');
    window.history.pushState(null, '', path(page, value, tabs ? tab : undefined));
  };
  const selectRegion = (region: string) => {
    const filters = { ...scope.filters };
    delete filters.location;
    if (region) filters.region = region;
    else delete filters.region;
    update({ ...scope, filters });
  };
  const changeTab = (value: string) => {
    if (!tabs || !tabs.some(([key]) => key === value)) return;
    setTab(value);
    setError('');
    setAssistant(false);
    const url = new URL(location.href);
    url.searchParams.set('tab', value);
    window.history.pushState(null, '', url.toString());
    window.scrollTo({ top: 0 });
  };
  const hasBoard = isReport(page) && board;
  const activeFilters = dimensions.filter((d) => scope.filters[d] && d !== 'region');
  const showAside = analytics && !hidden;
  return (
    <div className={'shell' + (page === 'q' ? ' q-area' : '') + (showAside ? ' with-assistant' : '')}>
      <Sidebar info={info} page={page} open={menu} close={() => setMenu(false)} go={go} />
      <main
        className="main"
        inert={menu || (assistant && typeof window !== 'undefined' && window.innerWidth < 1180)}
      >
        {preview && (
          <div className="mobile-brand">
            <Mark />
            Agentic BI<span>Sample data</span>
            <a href="https://github.com/ericwu021/agentic-bi" target="_blank" rel="noopener noreferrer">
              GitHub ↗
            </a>
          </div>
        )}
        <header className="work-title">
          <button className="icon mobile" onClick={() => setMenu(true)} aria-label="Open navigation">
            <Menu size={21} />
          </button>
          <h1>{pageName(page)}</h1>
          {preview && (
            <a
              className="demo-badge"
              href="https://github.com/ericwu021/agentic-bi"
              target="_blank"
              rel="noopener noreferrer"
            >
              Interactive demo
            </a>
          )}
          {analytics && (
            <button
              className={'primary ask-toggle push' + (hidden ? ' show' : '')}
              onClick={() => {
                setHidden(false);
                setAssistant(window.innerWidth < 1180);
              }}
            >
              <Sparkles size={16} />
              Ask
            </button>
          )}
        </header>
        {page === 'business' && info.reports.includes('business') && <WorkflowLinks info={info} />}
        {tabs && <Tabs items={tabs} tab={tab} onChange={changeTab} />}
        {isReport(page) && !analytics && !info.reports.includes(page) && (
          <div className="panel empty">
            <h2>This report is unavailable in your workspace.</h2>
            <button className="primary" onClick={() => go(home)}>
              Back to reports
            </button>
          </div>
        )}
        {page === 'replenish' && !analytics && info.reports.includes(page) && (
          <Replenishment tab={tab} onTab={changeTab} />
        )}
        {page === 'delivery' && !analytics && info.reports.includes(page) && (
          <O2O tab={tab} onTab={changeTab} canPlan={info.reports.includes('replenish')} />
        )}
        {isDetail(page) && !analytics && info.reports.includes(page) && (
          <ReportView key={page} id={page} field={info.reports.includes('replenish')} />
        )}
        {isReport(page) && analytics && (
          <>
            <div className="toolbar">
              <span className="date">
                <CalendarDays size={16} />
                {hasBoard
                  ? prettyDate(board.window.from) + ' – ' + prettyDate(board.window.to, true)
                  : 'Last ' + scope.days + ' days'}
              </span>
              <div className="controls">
                <label className="select">
                  <MapPin size={15} />
                  <span>{scope.filters.region ?? 'All regions'}</span>
                  <ChevronDown size={14} />
                  <select
                    aria-label="Region"
                    value={scope.filters.region ?? ''}
                    onChange={(e) => selectRegion(e.target.value)}
                  >
                    <option value="">All regions</option>
                    {info.options.region.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <div className="segment" aria-label="Time window">
                  {info.days.map((n) => (
                    <button
                      key={n}
                      aria-pressed={scope.days === n}
                      onClick={() => {
                        if (n !== scope.days) update({ ...scope, days: n });
                      }}
                    >
                      {n}D
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {activeFilters.length > 0 && (
              <div className="filters">
                {activeFilters.map((d) => (
                  <button
                    key={d}
                    onClick={() => {
                      const filters = { ...scope.filters };
                      delete filters[d];
                      if (d === 'category') delete filters.product;
                      update({ ...scope, filters });
                    }}
                  >
                    {labels[d]} · {scope.filters[d]} <X size={13} />
                  </button>
                ))}
              </div>
            )}
            {error ? (
              <div className="panel empty">
                <h2>Unable to show this selection</h2>
                <p role="alert">{error}</p>
                <button className="primary" onClick={() => go(info.reports.includes(page) ? page : home)}>
                  Reset selection
                </button>
              </div>
            ) : !board ? (
              <Loading text={'Reading ' + pageName(page).toLowerCase() + '…'} />
            ) : (
              <>
                <Kpis board={board} active={metric} select={setMetric} />
                <Trend board={board} metric={metric} />
                <Breakdown
                  key={page + metric}
                  board={board}
                  metric={metric}
                  filter={(filters) => update({ ...scope, filters })}
                />
                <footer>
                  {board.count.toLocaleString('en-US')} observations · {info.source} ·{' '}
                  {preview ? (
                    <>
                      <button
                        onClick={() => {
                          const blob = URL.createObjectURL(
                            new Blob([JSON.stringify(board, null, 2)], { type: 'application/json' }),
                          );
                          const link = document.createElement('a');
                          link.href = blob;
                          link.download = page + '-data.json';
                          link.click();
                          setTimeout(() => URL.revokeObjectURL(blob), 1000);
                        }}
                      >
                        Export JSON
                      </button>{' '}
                      ·{' '}
                      <a href="./third-party.txt" target="_blank" rel="noopener noreferrer">
                        Licenses
                      </a>
                    </>
                  ) : (
                    <a href={'/api/board?' + scopeParams(scope)} target="_blank" rel="noopener noreferrer">
                      View JSON
                    </a>
                  )}
                </footer>
              </>
            )}
          </>
        )}
        {page === 'q' && <Q tab={tab} onTab={changeTab} />}
        {page === 'notebook' && <Notebook go={go} home={home} />}
        {(page === 'mcp' || page === 'access') && <Access info={info} tools={page === 'mcp'} go={go} />}
      </main>
      {assistant && showAside && (
        <button
          aria-label="Dismiss analysis"
          className="veil chat-veil"
          onClick={() => setAssistant(false)}
        />
      )}
      {showAside && board && (
        <Assistant
          board={board}
          configured={info.model}
          open={assistant}
          close={() => {
            if (matchMedia('(min-width: 1180px)').matches) setHidden(true);
            setAssistant(false);
          }}
        />
      )}
    </div>
  );
}
