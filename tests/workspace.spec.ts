import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { reportIds, reports } from '../src/lib/catalog';

const demo = process.env.TEST_DEMO === '1';
async function ready(page: Page) {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  await expect(page.locator('.kpis')).toContainText('$967,947');
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
test('the browser tab and both navigation layouts share a local icon', async ({ page }) => {
  await ready(page);
  const icon = page.locator('link[rel="icon"][type="image/svg+xml"]').first();
  await expect(icon).toHaveAttribute('href', /icon\.svg/);
  const path = await icon.evaluate((el: HTMLLinkElement) => new URL(el.href).pathname);
  async function checkMark(area: string, size: number) {
    const mark = page.locator(area + ' .brand-mark');
    await expect(mark).toBeVisible();
    await expect(mark).toHaveAttribute('alt', '');
    await expect(mark).toHaveCSS('width', size + 'px');
    await expect(mark).toHaveCSS('height', size + 'px');
    const src = await mark.evaluate(async (image: HTMLImageElement) => {
      await image.decode();
      return image.currentSrc;
    });
    expect(new URL(src).origin).toBe(new URL(page.url()).origin);
    expect(new URL(src).pathname).toBe(path);

    const wordmark = page.locator(area).getByRole('img', { name: 'Agentic BI', exact: true });
    await expect(wordmark).toBeVisible();
    await expect(wordmark).toHaveCSS('width', size === 30 ? '96px' : '72px');
    await wordmark.evaluate((image: HTMLImageElement) => image.decode());
  }

  await checkMark('.sidebar .brand', 30);
  await page.setViewportSize({ width: 390, height: 844 });
  if (demo) await checkMark('.mobile-brand', 22);
  await button(page, 'Open navigation').click();
  await checkMark('.sidebar.open .brand', 30);
});

test('the demo credits its author separately from the project repository', async ({ page }) => {
  await ready(page);
  const profile = 'https://github.com/ericwu021';
  if (!demo) {
    await expect(page.locator('a[href="' + profile + '"]')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'GitHub', exact: true })).toHaveAttribute(
      'href',
      profile + '/agentic-bi',
    );
    return;
  }

  async function checkLinks(area: string) {
    const container = page.locator(area);
    const author = container.getByRole('link', { name: 'Eric Wu on GitHub' });
    const repo = container.getByRole('link', { name: 'GitHub repository' });
    await expect(author).toHaveText('Eric Wu');
    await expect(author).toHaveAttribute('href', profile);
    await expect(repo).toHaveAttribute('href', profile + '/agentic-bi');
    for (const link of [author, repo]) {
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', /noopener/);
    }
  }

  await checkLinks('.sidebar');
  await page.setViewportSize({ width: 320, height: 640 });
  await checkLinks('.mobile-brand');
  await expect(page.getByText('Sample data', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await button(page, 'Open navigation').click();
  await checkLinks('.sidebar.open');
});

test('follow a result from the overview to tool evidence, history and a portable note', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await ready(page);
  await expect(page.locator('.answer')).toContainText('82.6%');
  await page.getByText('2 tool results').click();
  await page.getByText('Revenue drivers', { exact: true }).click();
  const comparison = page.getByLabel('Revenue comparison in USD');
  await expect(comparison).toBeVisible();
  await expect(comparison.locator('dd')).toHaveText([
    '$813,959.72',
    '$967,947.42',
    '+$153,987.70',
    '+$127,139.02',
  ]);
  await expect(page.locator('.result pre').last()).toContainText('explain_growth');
  await expect(page.locator('.result pre').last()).toContainText('2026-06-30');
  await button(page, 'Save').click();
  await expect(button(page, 'Saved')).toBeVisible();
  await page.getByRole('link', { name: 'Notebook', exact: true }).click();
  const topic = page.getByRole('heading', { name: 'What drove the change in revenue?' });
  await expect(topic).toBeVisible();
  await page.getByLabel('Comment', { exact: true }).fill('Confirm the category split.');
  await button(page, 'Add comment').click();
  await expect(page.locator('.reply').last()).toContainText('Confirm the category split.');
  await page.reload();
  await expect(topic).toBeVisible();
  const file = page.waitForEvent('download');
  await button(page, 'Export').click();
  const path = await (await file).path();
  const text = await readFile(path, 'utf8');
  expect(text).toContain('Confirm the category split.');
  expect(text).toContain('explain_growth');
  expect(text).toContain('967947.42');
  expect(text).toContain('"delta": 127139.02');
  expect(text).toContain('"change": 153987.7,');
  await button(page, 'Remove analysis').click();
  await button(page, 'Delete').click();
  await expect(page.getByText('Save a finding to start')).toBeVisible();
  expect(errors).toEqual([]);
});
test('drill, change period, verify a URL reload and return to a prior selection', async ({ page }) => {
  await ready(page);
  await button(page, 'Expand Packs').click();
  await button(page, 'Daypack').click();
  await expect(page.locator('.filters')).toContainText('Daypack');
  await expect(page.locator('.kpis')).not.toContainText('$967,947');
  await button(page, '7D').click();
  await page.getByLabel('Region', { exact: true }).selectOption('North');
  await expect(page.locator('.legend')).toContainText('Last 7 days');
  await expect(page.locator('.kpis')).toBeVisible();
  const before = await page.locator('.kpi strong').first().innerText();
  expect(page.url()).toContain('product=Daypack');
  await page.reload();
  await expect(page.locator('.kpi strong').first()).toHaveText(before);
  await page
    .getByRole('button', { name: /^Orders / })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: 'Orders trend' })).toBeVisible();
  await button(page, 'Show daily table').click();
  await expect(page.locator('.daily-scroll tbody tr')).toHaveCount(7);
  await button(page, 'Show chart').click();
  await page.getByRole('slider').press('Home');
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuenow', '1');
  await page.getByRole('link', { name: 'Social listening' }).click();
  await expect(page.getByRole('table', { name: 'Brand scorecard' })).toBeVisible();
  await page.goBack();
  await expect(page.locator('.kpi strong').first()).toHaveText(before);
});
test('a miss produces clarification and a second question returns scoped evidence', async ({ page }) => {
  await ready(page);
  const input = page.getByLabel('Ask a question', { exact: true });
  await input.fill('What is the weather?');
  await input.press('Enter');
  await expect(page.locator('.answer')).toContainText('I can compare');
  await expect(button(page, 'Save')).toHaveCount(0);
  await input.fill('Which region gained the most revenue?');
  await input.press('Enter');
  await expect(page.locator('.answer')).toContainText('change in revenue');
  await expect(page.locator('.answer .result')).toHaveCount(2);
  await page.getByText('2 tool results').click();
  await page.getByText('Segment ranking').click();
  await expect(page.locator('.result pre').last()).toContainText('"sort": "change"');
  await button(page, 'Reset analysis').click();
  await expect(page.locator('.answer')).toContainText('82.6%');
});
test('each report runs a working example with drillable evidence', async ({ page }) => {
  await ready(page);
  for (const id of reportIds) {
    const report = reports[id];
    await page.getByRole('link', { name: report.name, exact: true }).click();
    await expect(page.getByRole('heading', { name: report.name, exact: true })).toBeVisible();
    if (id !== 'business') await button(page, 'Analysis').click();
    await expect(page.locator('.question')).toHaveText(report.question);
    await expect(page.locator('.answer .result')).toHaveCount(2);
    await expect(page.locator('.kpi')).toHaveCount(4);
    await expect(page.locator('.breakdown tbody tr').first()).toBeVisible();
  }
  await page.getByRole('link', { name: 'MCP tools' }).click();
  await expect(page.locator('.tools')).toContainText('explain_growth');
  await page.getByRole('link', { name: 'Data & access' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(7);
});
test('mobile navigation, report selection, input and dismissal fit the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page);
  await button(page, 'Open navigation').click();
  await page.getByRole('link', { name: 'Replenishment', exact: true }).click();
  await button(page, 'Analysis').click();
  await expect(page.locator('.kpis')).toContainText('Availability');
  await button(page, 'Ask').click();
  await expect(page.locator('.answer')).toContainText('priority score');
  await button(page, 'Close analysis').click();
  await expect(page.getByLabel('Analysis assistant')).toBeHidden();
  for (const width of [320, 375, 768, 920, 1024, 1180, 1366]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});
test('workbook matching stays in the browser', async ({ page }) => {
  await ready(page);
  await page.getByRole('link', { name: 'Notebook', exact: true }).click();
  await page.getByText('Check a CSV in this browser').click();
  const outgoing: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST') outgoing.push(r.url());
  });
  await page.getByLabel('Choose a CSV').setInputFiles({
    name: 'feedback.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('item,text\nA,blue flask\nB,red lantern\nC,blue sky\n'),
  });
  await page.getByLabel('Match column').selectOption('text');
  await page.getByLabel('Row filter').fill('blue');
  await button(page, 'Count and preview').click();
  await expect(page.locator('.workbook pre')).toContainText('"hits": 2');
  expect(outgoing).toEqual([]);
});
test('service guards and the static network boundary', async ({ page, request }) => {
  if (demo) {
    const requests: string[] = [];
    page.on('request', (r) => {
      if (['fetch', 'xhr', 'websocket'].includes(r.resourceType())) requests.push(r.url());
    });
    await ready(page);
    await button(page, '7D').click();
    await expect(page.locator('.legend')).toContainText('Last 7 days');
    await expect(page.locator('.answer .result')).toHaveCount(2);
    expect(requests).toEqual([]);
  } else {
    const board = await request.get('./api/board?report=business&days=28');
    expect((await board.json()).current.revenue).toBe(967947.42);
    expect((await request.post('./api/mcp', { data: {} })).status()).toBe(
      process.env.TEST_MCP_ENABLED ? 401 : 404,
    );
    expect((await request.get('./api/board?report=unknown&days=7')).status()).toBe(400);
    expect(
      (await request.post('./api/ask', { data: {}, headers: { Origin: 'https://example.org' } })).status(),
    ).toBe(403);
    expect((await request.get('./unavailable')).status()).toBe(404);
  }
});
