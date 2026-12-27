import { useState } from 'react';
import Papa from 'papaparse';
import { FileSpreadsheet } from 'lucide-react';
import { queryWorkbook, type WorkbookSheet } from '@/lib/knowledge/adHocWorkbookQuery';
import { explain } from './api';
export function Workbook() {
  const [sheet, setSheet] = useState<WorkbookSheet>();
  const [columns, setColumns] = useState('');
  const [query, setQuery] = useState('');
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');
  async function choose(file: File) {
    setError('');
    setOutput('');
    setSheet(undefined);
    setQuery('');
    setColumns('');
    try {
      if (file.size > 1024 * 1024) throw new Error('Choose a file smaller than 1 MiB.');
      const parsed = Papa.parse<string[]>(await file.text(), { delimiter: ',', skipEmptyLines: 'greedy' });
      const n = parsed.data[0]?.length;
      if (parsed.errors.length || !n || parsed.data.length < 2 || parsed.data.some((r) => r.length !== n))
        throw new Error('Choose a rectangular CSV with a header and at least one row.');
      setSheet({
        name: file.name,
        columns: n,
        rows: parsed.data.map((cells, i) => ({ rowNo: i + 1, cells })),
      });
    } catch (e) {
      setError(explain(e));
    }
  }
  return (
    <details className="panel workbook">
      <summary>
        <FileSpreadsheet size={18} />
        Check a CSV in this browser
      </summary>
      <p>
        Find matching rows in a small file. This file stays in the current tab and is never sent to a model
        or added to a report.
      </p>
      <input
        aria-label="Choose a CSV"
        type="file"
        accept=".csv,text/csv"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void choose(f);
        }}
      />
      {error && (
        <p role="alert" className="alert">
          {error}
        </p>
      )}
      {sheet && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const result = queryWorkbook([sheet], {
              rowFilter: query,
              countKeywords: [query],
              matchColumns: columns ? [columns] : null,
              rowCount: 20,
              maxChars: 5000,
            });
            setOutput(JSON.stringify(result, null, 2));
          }}
        >
          <select aria-label="Match column" value={columns} onChange={(e) => setColumns(e.target.value)}>
            <option value="">All columns</option>
            {sheet.rows[0].cells.map((c, i) => (
              <option key={i}>{c}</option>
            ))}
          </select>
          <input
            maxLength={120}
            aria-label="Row filter"
            placeholder="blue|navy flask"
            required
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button className="primary" disabled={!query.trim()}>
            Count and preview
          </button>
        </form>
      )}
      {output && <pre>{output}</pre>}
    </details>
  );
}
