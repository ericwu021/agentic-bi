import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { sample } from '../src/lib/data/sample';
import { describe } from '../src/lib/data/load';
import { memorySource } from '../src/lib/data/memory';
import { openSnapshot, retire } from '../src/lib/data/duckSnapshotStore';
import { readBoard } from '../src/lib/data/board';
import { rankStores } from '../src/lib/data/replenish';
import { reportIds } from '../src/lib/catalog';

test('browser and DuckDB agree on every metric, date and drill-down across filters', async () => {
  const rows = sample(),
    info = describe(rows, 'Synthetic data');
  const sql = await openSnapshot({ ...info, rows }),
    browser = memorySource(info, rows);
  try {
    for (const report of reportIds)
      for (const days of info.days)
        for (const filters of [
          {},
          { region: 'South' },
          { category: 'Packs' },
          { region: 'East', product: 'Flask' },
        ]) {
          const scope = { report, days, filters };
          const actual = await readBoard(browser, scope);
          const expected = await readBoard(sql, scope);
          assert.deepEqual(actual, expected);
          if (report === 'replenish')
            assert.deepEqual(await rankStores(browser, scope), await rankStores(sql, scope));
        }
  } finally {
    retire(sql);
  }
});
