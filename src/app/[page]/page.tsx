import { notFound } from 'next/navigation';
import { reportIdFromPath } from '@/lib/catalog';
import Workspace from '@/components/Workspace';
export default async function View({ params }: { params: Promise<{ page: string }> }) {
  const view = reportIdFromPath((await params).page);
  if (!view) notFound();
  return <Workspace initial={view} />;
}
