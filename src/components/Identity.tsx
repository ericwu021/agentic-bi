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
import { pageName, workspacePages, type Page, type Workspace as Info } from '@/lib/catalog';

const profile = 'https://github.com/ericwu021';
export const repository = profile + '/agentic-bi';

const icons: Record<Page, LucideIcon> = {
  business: ChartPie,
  delivery: Truck,
  stores: Store,
  trace: ScanLine,
  omni: Activity,
  replenish: PackageCheck,
  social: MessagesSquare,
  q: Workflow,
  notebook: BookOpen,
  mcp: Plug,
  access: ShieldCheck,
};
export function Brand() {
  return (
    <>
      <img className="brand-mark" src="./icon.svg" alt="" width={30} height={30} />
      <div className="brand-name">
        <img className="brand-wordmark" src="./wordmark.svg" alt="Agentic BI" width={96} height={24} />
        {preview && (
          <div className="brand-credit">
            by
            <a
              href={profile}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Eric Wu on GitHub"
              title="Eric Wu on GitHub (@ericwu021)"
            >
              Eric Wu
              <ArrowUpRight size={12} aria-hidden="true" />
            </a>
          </div>
        )}
      </div>
    </>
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
  function link(key: Page) {
    const Icon = icons[key];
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
        <Icon aria-hidden="true" size={18} />
        {pageName(key)}
      </a>
    );
  }
  return (
    <>
      {open && <button aria-label="Dismiss navigation" className="veil" onClick={close} />}
      <aside className={'sidebar' + (open ? ' open' : '')} aria-label="Main navigation">
        <div className="brand">
          <Brand />
          <button className="icon mobile" onClick={close} aria-label="Close navigation">
            <X />
          </button>
        </div>
        <nav aria-label="Reports">
          <div className="kicker">Reports</div>
          {info.reports.map(link)}
        </nav>
        <nav aria-label="Workspace">
          <div className="kicker">Workspace</div>
          {workspacePages.map(link)}
        </nav>
        <div className="nav-end">
          <a href={repository} target="_blank" rel="noopener noreferrer">
            <Layers size={17} />
            {preview ? 'GitHub repository' : 'GitHub'}
            <ArrowUpRight size={15} aria-hidden="true" />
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
