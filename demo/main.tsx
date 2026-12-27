import { createRoot } from 'react-dom/client';
import Workspace from '../src/components/Workspace';
import { reportIdFromPath } from '../src/lib/catalog';
import './font.css';
import '../src/app/globals.css';
import '../src/app/operations.css';

const page = reportIdFromPath(new URLSearchParams(location.search).get('view') ?? '');
createRoot(document.getElementById('app')!).render(<Workspace initial={page ?? undefined} />);
