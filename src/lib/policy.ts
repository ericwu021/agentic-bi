import { type Workspace } from './catalog';
import { selectedReports, type DataInfo } from './data/load';
import { Problem } from './problem';

export type Audience = 'web' | 'mcp';
export function policy(data: DataInfo, audience: Audience = 'web') {
  const web = selectedReports(process.env.BI_REPORTS, data.available);
  if (!web.length) throw new Problem(403, 'No reports are enabled for this dataset.');
  if (audience === 'web') return web;
  // Local demo data can be explored immediately. External data needs an explicit grant.
  if (
    process.env.BI_MCP_REPORTS?.trim() === 'none' ||
    (!process.env.BI_MCP_REPORTS?.trim() && data.source !== 'Synthetic data')
  )
    return [];
  return selectedReports(process.env.BI_MCP_REPORTS, web);
}
export { allow } from './access';
export function workspace(data: DataInfo): Workspace {
  const { source, version, options, asOf, days } = data;
  const enabled = policy(data);
  const mcpReports = policy(data, 'mcp');
  return {
    source,
    version,
    asOf,
    days,
    options:
      enabled.length === 1 && enabled[0] === 'delivery' ? { ...options, channel: ['Delivery'] } : options,
    reports: enabled,
    mcpReports,
    httpEnabled: mcpReports.length > 0 && (process.env.BI_MCP_TOKEN?.length ?? 0) >= 32,
    model: !!(process.env.BI_MODEL_URL?.trim() && process.env.BI_MODEL_NAME?.trim()),
  };
}
