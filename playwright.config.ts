import { defineConfig } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const demo = process.env.TEST_DEMO === '1';
const port = Number(process.env.TEST_PORT ?? (demo ? 4174 : 4173));
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('TEST_PORT must be an integer between 1 and 65535.');
}
const baseURL = process.env.TEST_URL ?? 'http://127.0.0.1:' + port + '/';
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 45000,
  reporter: 'list',
  use: {
    baseURL,
    viewport: { width: 1440, height: 960 },
    locale: 'en-US',
    acceptDownloads: true,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH },
    trace: 'retain-on-failure',
  },
  webServer: process.env.TEST_URL
    ? undefined
    : {
        command: demo ? 'node scripts/serve-demo.mjs' : 'npm start -- -p ' + port,
        url: baseURL,
        timeout: 60000,
        reuseExistingServer: false,
        env: {
          TEST_PORT: String(port),
          BI_NOTEBOOK_DIR: join(tmpdir(), 'agentic-bi-test-' + process.pid),
          BI_DATA_FILE: '',
          BI_REPORTS: '',
          BI_MODEL_NAME: '',
          BI_MODEL_URL: '',
          BI_MCP_TOKEN: '',
          BI_MCP_REPORTS: '',
          NEXT_TELEMETRY_DISABLED: '1',
        },
      },
});
