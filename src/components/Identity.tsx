import { preview } from './edition';
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  Workflow,
  ChartPie,
  Layers,
  MessagesSquare,
  PackageCheck,
  Plug,
  ScanLine,
  ShieldCheck,
  Store,
  Truck,
  X,
  type LucideIcon,
} from 'lucide-react';
import { reports, type ReportId, type Page, type Workspace as Info } from '@/lib/catalog';

const icons: Record<ReportId, LucideIcon> = {
  business: ChartPie,
  delivery: Truck,
  stores: Store,
  trace: ScanLine,
  omni: Activity,
  replenish: PackageCheck,
  social: MessagesSquare,
};
const resources = [
  ['q', 'Q', Workflow],
  ['notebook', 'Notebook', BookOpen],
  ['mcp', 'MCP tools', Plug],
  ['access', 'Data & access', ShieldCheck],
] as const;
export function Mark() {
  return (
    <svg aria-hidden="true" width="30" height="30" viewBox="0 0 40 40" fill="none">
      <path d="M2 26 20 16l18 10v4L20 40 2 30z" fill="#193ca8" />
      <path d="M2 18 20 8l18 10v4L20 32 2 22z" fill="#3460ef" />
      <path d="M2 10 20 0l18 10v4L20 24 2 14z" fill="#8dafff" />
      <path d="M2 10 20 0l18 10-18 10z" fill="#517fff" />
      <path d="m13 10 7-4 7 4-7 4z" fill="white" />
    </svg>
  );
}
export function Sidebar({
  info,
  page,
  open,
  close,
  go,
}: {
  info: Info;
  page: Page;
  open: boolean;
  close: () => void;
  go: (p: Page) => void;
}) {
  function link(key: Page, name: string, Icon: LucideIcon) {
    return (
      <a
        key={key}
        href={preview ? '?view=' + key : '/' + key}
        aria-current={page === key ? 'page' : undefined}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          go(key);
        }}
      >
        {key === 'q' ? (
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none">
            <defs>
              <linearGradient id="q-icon" x1="0" y1="1" x2="1" y2="0">
                <stop stopColor="#06614d" />
                <stop offset="1" stopColor="#17ae82" />
              </linearGradient>
            </defs>
            <rect width="24" height="24" rx="7" fill="url(#q-icon)" />
            <path
              d="M16.4 5.8v13.4m-.25-9.1a4.8 4.8 0 1 0-9.6 0 4.8 4.8 0 0 0 9.6 0Z"
              stroke="#fff"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <Icon size={18} />
        )}
        {name}
        {key === 'q' && <span className="nav-subtitle">Projects</span>}
      </a>
    );
  }
  return (
    <>
      {open && <button aria-label="Dismiss navigation" className="veil" onClick={close} />}
      <aside className={'sidebar' + (open ? ' open' : '')} aria-label="Main navigation">
        <div className="brand">
          <Mark />
          Agentic BI
          <button className="icon mobile" onClick={close} aria-label="Close navigation">
            <X />
          </button>
        </div>
        <nav aria-label="Reports">
          <div className="kicker">Reports</div>
          {info.reports.map((r) => link(r, reports[r].name, icons[r]))}
        </nav>
        <nav aria-label="Workspace">
          <div className="kicker">Workspace</div>
          {resources.map(([key, name, Icon]) => link(key, name, Icon))}
        </nav>
        <div className="nav-end">
          <a href="https://github.com/ericwu021/agentic-bi" target="_blank" rel="noopener noreferrer">
            <Layers size={17} />
            GitHub
            <ArrowUpRight size={15} />
          </a>
          <button className="source" onClick={() => go('access')}>
            <span className="status" />
            <span>
              {info.source}
              <small>Through {info.asOf}</small>
            </span>
          </button>
        </div>
      </aside>
    </>
  );
}
