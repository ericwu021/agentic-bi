import { ClipboardList, LineChart, NotebookPen, Workflow } from 'lucide-react';
import { pageName, type Workspace } from '@/lib/catalog';
import { preview } from './edition';

const link = (view: string, tab: string, extra = '') =>
  (preview ? '?view=' + view + '&' : '/' + view + '?') + 'tab=' + tab + extra;
export function WorkflowLinks({ info }: { info: Workspace }) {
  return (
    <nav className="workflow-links" aria-label="Workflows">
      {info.reports.includes('replenish') && (
        <a href={link('replenish', 'plans', '&entry=1')}>
          <NotebookPen size={15} />
          New execution plan
        </a>
      )}
      {info.reports.includes('delivery') && (
        <>
          <a href={link('delivery', 'keywords')}>
            <LineChart size={15} />
            Keyword trends
          </a>
          <a href={link('delivery', 'orders')}>
            <ClipboardList size={15} />
            Smart work orders
          </a>
        </>
      )}
      <a href={link('q', 'projects')}>
        <Workflow size={15} />
        {pageName('q')}
      </a>
    </nav>
  );
}
