import { useState } from 'react';
import { request, explain } from './api';
import { preview } from './edition';
import { Check, ChevronRight, Minus } from 'lucide-react';
import { reports, reportIds, type Page, type Workspace } from '@/lib/catalog';

export function Access({ info, tools, go }: { info: Workspace; tools: boolean; go: (p: Page) => void }) {
  const [area, choose] = useState('replenish');
  const [confirm, check] = useState(false);
  const [message, say] = useState('');
  const ids = tools ? info.mcpReports : info.reports;
  return (
    <div className="content-page">
      {tools ? (
        <>
          <p>
            {preview
              ? 'To try MCP, clone the framework and run it locally. This browser demo has no server.'
              : 'Connect an MCP client to the same metrics as these reports.'}{' '}
            The local service exposes read-only tools and review prompts.
          </p>
          <section className="panel prose">
            <h2>Local connection</h2>
            <p>Start your client in the repository directory. Use this command for the stdio server.</p>
            <pre>npm run --silent mcp</pre>
            <p>
              Streamable HTTP is <strong>{info.httpEnabled ? 'enabled' : 'disabled'}</strong>.{' '}
              {info.httpEnabled
                ? 'Use /api/mcp with the bearer token set on this server.'
                : 'It requires a server token and at least one permitted report.'}
            </p>
            <a
              className="inline"
              href="https://github.com/ericwu021/agentic-bi/blob/main/docs/mcp.md"
              target="_blank"
              rel="noopener noreferrer"
            >
              Connection guide <ChevronRight size={14} />
            </a>
          </section>
        </>
      ) : (
        <>
          <p>
            {preview
              ? 'Sample policies for the full framework. This demo runs on synthetic data in your browser.'
              : 'Server configuration for this workspace. Changing a menu or URL cannot grant access to a report.'}
          </p>
          <section className="panel prose">
            <h2>{info.source}</h2>
            <p>
              Data through {info.asOf} · Snapshot <code>{info.version}</code>
            </p>
            <p>
              {info.model
                ? 'A model is configured. Selecting Model sends the question and tool results to that provider.'
                : 'Local tools are active. No model endpoint is configured.'}{' '}
              {preview
                ? 'Saved work uses your browser storage. Use fictional content only.'
                : 'Saved work lives in local SQLite files. The member selector simulates roles.'}
            </p>
            <a
              className="inline"
              href="https://github.com/ericwu021/agentic-bi/blob/main/docs/data.md"
              target="_blank"
              rel="noopener noreferrer"
            >
              Connect a CSV <ChevronRight size={14} />
            </a>
          </section>
        </>
      )}
      {preview && !tools && (
        <section className="ops panel panel-pad stack dense" style={{ marginBottom: 18 }}>
          <h2>Restore a demo workspace</h2>
          <p>
            Replace one workflow’s local records with the original sample. Other workspaces and Notebook
            entries stay unchanged.
          </p>
          <div className="op-line">
            <select
              aria-label="Demo workspace"
              value={area}
              onChange={(e) => {
                choose(e.target.value);
                say('');
                check(false);
              }}
            >
              <option value="replenish">Replenishment</option>
              <option value="delivery">O2O work orders</option>
              <option value="q">Q projects</option>
            </select>
            {confirm ? (
              <>
                <button className="op-btn" onClick={() => check(false)}>
                  Cancel
                </button>
                <button
                  className="op-btn danger"
                  onClick={async () => {
                    try {
                      await request('/api/demo-reset?area=' + area, 'restore');
                      say('Sample restored in this browser.');
                    } catch (e) {
                      say(explain(e));
                    }
                    check(false);
                  }}
                >
                  Replace local records
                </button>
              </>
            ) : (
              <button
                className="op-btn"
                onClick={() => {
                  check(true);
                  say('');
                }}
              >
                Restore sample
              </button>
            )}
            {message && <span role="status">{message}</span>}
          </div>
        </section>
      )}
      <section className="panel breakdown">
        <div className="panel-top">
          <h2>{tools ? 'Framework tools' : 'Report access'}</h2>
        </div>
        {tools ? (
          <div className="tools">
            {ids.length ? (
              ids.map((id) => (
                <div key={id}>
                  <strong>{reports[id].name}</strong>
                  <p>
                    <code>summarize_{id}</code> <code>rank_{id}</code> <code>trend_{id}</code>{' '}
                    {id === 'business' && <code>explain_growth</code>}
                    {id === 'replenish' && <code>prioritize_locations</code>}
                  </p>
                </div>
              ))
            ) : (
              <p>No reports have been granted to MCP.</p>
            )}
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Report</th>
                  <th>Web &amp; agent</th>
                  <th>MCP</th>
                </tr>
              </thead>
              <tbody>
                {reportIds.map((id) => (
                  <tr key={id}>
                    <td>
                      <button className="row-link" disabled={!ids.includes(id)} onClick={() => go(id)}>
                        {reports[id].name}
                      </button>
                    </td>
                    {[info.reports, info.mcpReports].map((allowed, i) => (
                      <td key={i}>
                        {allowed.includes(id) ? (
                          <Check aria-label="Allowed" size={17} className="blue" />
                        ) : (
                          <Minus aria-label="Unavailable" size={17} />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
