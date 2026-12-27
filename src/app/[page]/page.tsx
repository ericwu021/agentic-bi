import { notFound } from 'next/navigation';
import { pageTitle, reportIdFromPath } from '@/lib/catalog';
import Workspace from '@/components/Workspace';
type Props = { params: Promise<{ page: string }> };

export async function generateMetadata({ params }: Props) {
  const view = reportIdFromPath((await params).page);
  return view ? { title: pageTitle(view) } : {};
}

export default async function View({ params }: Props) {
  const view = reportIdFromPath((await params).page);
  if (!view) notFound();
  return <Workspace initial={view} />;
}
