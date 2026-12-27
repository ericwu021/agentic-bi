import { useEffect, useState } from 'react';
import { type Detail, type DetailId } from '@/lib/operations/reportViews';
import { request, explain } from './api';
import { ChannelLandscape, VoiceScorecard } from './ChannelReports';
import { ProductFlow, StorePotential } from './StoreReports';
export default function ReportView({ id, field }: { id: DetailId; field: boolean }) {
  const [data, load] = useState<Detail>(),
    [error, fail] = useState(''),
    [retry, bump] = useState(0);
  useEffect(() => {
    const ac = new AbortController();
    fail('');
    request<Detail>('/api/views?report=' + id, undefined, ac.signal)
      .then((d) => {
        if (!ac.signal.aborted) load(d);
      })
      .catch((e) => {
        if (!ac.signal.aborted) fail(explain(e));
      });
    return () => ac.abort();
  }, [id, retry]);
  if (error)
    return (
      <div className="ops">
        <div role="alert" className="op-alert">
          {error}
          <button className="op-link" onClick={() => bump(retry + 1)}>
            Retry
          </button>
        </div>
      </div>
    );
  if (!data || data.id !== id)
    return (
      <div className="loading" role="status">
        Opening report…
      </div>
    );
  return (
    <div className="ops stack report-view">
      {data.id === 'stores' && <StorePotential data={data} field={field} />}
      {data.id === 'trace' && <ProductFlow data={data} />}
      {data.id === 'omni' && <ChannelLandscape data={data} />}
      {data.id === 'social' && <VoiceScorecard data={data} />}
    </div>
  );
}
