import { test, expect, type Page } from '@playwright/test';
const demo = process.env.TEST_DEMO === '1';
const go = (page: Page, view: string, params = '') =>
  page.goto(
    demo ? './?view=' + view + (params ? '&' + params : '') : './' + view + (params ? '?' + params : ''),
  );
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
test('first visit links to entry, trends, orders and a project without a setup screen', async ({
  page,
}) => {
  const outgoing: string[] = [];
  page.on('request', (r) => {
    if (['xhr', 'fetch', 'websocket'].includes(r.resourceType())) outgoing.push(r.url());
  });
  await page.goto('./');
  const nav = page.getByRole('navigation', { name: 'Workflows' });
  await nav.getByText('New execution plan').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await button(page, 'Suggest targets & actions').click();
  await expect(dialog.getByRole('alert')).toContainText('Choose a field representative');
  await page.getByLabel('Field representative').selectOption('Maya Brooks');
  await button(page, 'Suggest targets & actions').click();
  await expect(page.getByLabel(/Stockout rate target/)).not.toBeEmpty();
  await button(page, 'Cancel').click();
  await expect(page).not.toHaveURL(/entry=1/);
  for (const [name, target] of [
    ['Keyword trends', '.keyword-table'],
    ['Smart work orders', '.order-board'],
    ['Project Mgt', '.q-map'],
  ]) {
    await page.goto('./');
    await nav.getByText(name).click();
    await expect(page.locator(target).first()).toBeVisible();
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Project Mgt' })).toBeVisible();
  await expect(page).toHaveTitle('Project Mgt · Agentic BI');
  await expect(
    page
      .getByRole('navigation', { name: 'Workspace' })
      .getByRole('link', { name: 'Project Mgt', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
  await page.getByRole('link', { name: 'Data & access' }).click();
  await expect(page).toHaveTitle('Data & access · Agentic BI');
  await page.goBack();
  await expect(page).toHaveTitle('Project Mgt · Agentic BI');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Project Mgt' })).toBeVisible();
  await expect(page).toHaveTitle('Project Mgt · Agentic BI');
  if (demo) expect(outgoing).toEqual([]);
});
test('store productivity, movement, channel economics and feedback use different drill paths', async ({
  page,
}) => {
  await go(page, 'stores');
  const table = (name: string) => page.getByRole('table', { name, exact: true });
  await expect(page.locator('.op-stats')).toContainText('Choose a single product');
  await page.getByLabel('Product', { exact: true }).selectOption('Daypack');
  await expect(page.locator('.op-stats')).toContainText('7.4%');
  await table('Region detail').getByText('East', { exact: true }).click();
  await expect(table('Stores in scope').locator('tbody tr')).toHaveCount(2);
  await table('Account detail').getByText('Ridgeline', { exact: true }).click();
  await expect(table('Stores in scope').locator('tbody tr')).toHaveCount(1);
  await page.getByRole('link', { name: 'Plan replenishment' }).click();
  await expect(page.getByLabel('Account', { exact: true })).toHaveValue('Ridgeline');
  await expect(page.getByLabel('Region', { exact: true })).toHaveValue('East');
  await expect(page.getByLabel('Brand group', { exact: true })).toHaveValue('Packs');
  await go(page, 'trace');
  await table('Receiving regions').getByText('North', { exact: true }).click();
  await table('Accounts').getByText('Basecamp', { exact: true }).click();
  await button(page, 'Store sell-through').click();
  await expect(table('Store list').locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('.op-stats')).toContainText('1 selling store');
  await go(page, 'omni');
  await table('Channel landscape').getByText('Delivery', { exact: true }).click();
  await expect(page.locator('.op-stats')).toContainText('$360,500');
  await table('Brands & products').getByText('Packs', { exact: true }).click();
  await expect(table('Brands & products').locator('tbody tr')).toHaveCount(2);
  await expect(table('Revenue bridge by channel').locator('tbody tr')).toHaveCount(1);
  await go(page, 'social');
  await button(page, 'Quality for Accessories').click();
  await button(page, 'Negative in Jun 2026').click();
  await expect(page.getByRole('heading', { name: 'Feedback · Accessories' })).toBeVisible();
  await expect(page.locator('.op-post').first()).toContainText('Quality');
  await expect(page.locator('.op-post').first()).toContainText('Jun 2026');
  await expect(page.locator('.op-post').first()).toContainText('Synthetic example');
  await expect(table('Brand scorecard').locator('tbody tr')).toHaveCount(3);
  await button(page, 'Clear month').click();
  await expect(page.locator('.op-post')).toHaveCount(4);
});
test('mobile layouts keep the first field, monthly axes and decision controls reachable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const fits = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await go(page, 'replenish');
  const first = page.locator('.team-table tbody tr').first();
  await expect(first).toBeVisible();
  expect((await first.boundingBox())!.height).toBeLessThan(88);
  await button(page, 'New execution plan').click();
  const footer = page.getByRole('dialog').locator('.modal-footer');
  const cancel = (await footer.getByRole('button', { name: 'Cancel' }).boundingBox())!;
  const save = (await footer.getByRole('button', { name: 'Save execution plan' }).boundingBox())!;
  expect(cancel.y + cancel.height / 2).toBeCloseTo(save.y + save.height / 2, 0);
  await page.getByLabel('Field representative').selectOption('Maya Brooks');
  await button(page, 'Suggest targets & actions').click();
  await expect(page.getByLabel(/Listing strategy/)).not.toBeEmpty();
  await button(page, 'Cancel').click();
  await fits();
  await go(page, 'delivery');
  await expect(page.locator('.detail-chart')).toBeVisible();
  await expect
    .poll(() => page.locator('.detail-chart').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    .toBeTruthy();
  await button(page, 'Keyword trends').click();
  await button(page, 'Jun').click();
  await expect(
    page.getByRole('navigation', { name: 'Workspace views' }).getByText('Smart work orders'),
  ).toBeInViewport();
  const row = page.locator('.keyword-table tbody tr').first();
  for (const width of [320, 390, 680]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.locator('.keyword-table').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBeTruthy();
    await expect(row.locator('.term-line')).toHaveCount(2);
    await fits();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await button(page, 'More metrics').click();
  await expect(row.locator('[data-label=CTR]')).toBeVisible();
  await page.getByLabel('Sort by keyword metric').selectOption('ctr');
  await page.getByLabel('Sort by keyword metric').selectOption('popularity');
  await button(page, 'Investment trend for camping light').click();
  await expect(page.getByRole('dialog')).toContainText('Attributed cost ratio');
  await expect(page.locator('.detail-chart')).toBeVisible();
  await button(page, 'Close dialog').click();
  await button(page, 'Smart work orders').click();
  await page.locator('.order-card').first().click();
  await expect(page.getByRole('dialog')).toContainText('Why this action?');
  await button(page, 'Close dialog').click();
  await fits();
  await go(page, 'q', 'project=availability&item=stock');
  await button(page, 'Vote').click();
  await expect(page.locator('.q-detail')).toContainText('Output v');
  for (const width of [320, 375, 768, 1024]) {
    await page.setViewportSize({ width, height: 854 });
    await fits();
  }
});
if (demo) {
  test('the restore panel keeps its controls and focus ring inside the card', async ({ page }) => {
    await go(page, 'access');
    const workspace = page.getByLabel('Demo workspace');
    const card = page.locator('section').filter({ has: workspace });
    const restore = button(page, 'Restore sample');
    const cancel = button(page, 'Cancel');
    const replace = button(page, 'Replace local records');
    await expect(workspace).toBeVisible();
    await expect(workspace.locator('option[value="q"]')).toHaveText('Project Mgt');
    await page.evaluate(() => document.fonts.ready);
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await workspace.focus();
      const bounds = (await card.boundingBox())!;
      const title = (await card.getByRole('heading').boundingBox())!;
      const source = (await page.locator('.content-page h2').first().boundingBox())!;
      const field = (await workspace.boundingBox())!;
      expect(title.x).toBeCloseTo(source.x, 0);
      expect(title.y - bounds.y).toBeGreaterThanOrEqual(12);
      expect(field.x).toBeCloseTo(title.x, 0);
      expect(field.x - bounds.x).toBeGreaterThanOrEqual(12);
      await page.keyboard.press('Tab');
      await expect(restore).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(replace).toBeVisible();
      const panel = (await card.boundingBox())!;
      const action = (await replace.boundingBox())!;
      expect((await cancel.boundingBox())!.y).toBeCloseTo(action.y, 0);
      expect(panel.x + panel.width - action.x - action.width).toBeGreaterThanOrEqual(12);
      expect(panel.y + panel.height - action.y - action.height).toBeGreaterThanOrEqual(12);
      await cancel.click();
    }
    await workspace.selectOption('delivery');
    await restore.click();
    await replace.click();
    await expect(card.getByRole('status')).toHaveText('Sample restored in this browser.');
    expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
  });
}

test('compact trend lines stay inside their own metric at small widths', async ({ page }) => {
  await go(page, 'business');
  const lines = page.locator('.kpi-bottom > svg');
  await expect(lines).toHaveCount(4);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 360, 390, 701, 1180]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await lines.evaluateAll((items) =>
        items.every((line) => {
          const row = line.parentElement!.getBoundingClientRect();
          const spark = line.getBoundingClientRect();
          return spark.width > 0 && spark.right <= row.right + 1;
        }),
      ),
    ).toBeTruthy();
  }
});

test('a Notebook finding can become a cited project output and demo reset is isolated', async ({
  page,
}) => {
  await page.goto('./');
  await button(page, 'Save').click();
  await expect(button(page, 'Saved')).toBeVisible();
  await go(page, 'q', 'project=search&item=efficiency&section=output');
  await button(page, 'From Notebook').click();
  await page.getByLabel('Saved analysis').selectOption({ index: 1 });
  await expect(page.getByLabel('Output content')).toHaveValue(/explain_growth/);
  await button(page, 'Save version 2').click();
  await expect(page.locator('.output-body').first()).toContainText('967947.42');
  await page.reload();
  await expect(page.locator('.q-detail')).toContainText('Notebook snapshot');
  if (demo) {
    await go(page, 'access');
    await page.getByLabel('Demo workspace').selectOption('q');
    await button(page, 'Restore sample').click();
    await button(page, 'Cancel').click();
    await button(page, 'Restore sample').click();
    await button(page, 'Replace local records').click();
    await expect(page.getByText('Sample restored in this browser.')).toBeVisible();
    await go(page, 'q', 'project=search&item=efficiency&section=output');
    await expect(page.locator('.q-detail')).toContainText('Current · v1');
  }
  await go(page, 'notebook');
  await expect(page.getByRole('heading', { name: 'What drove the change in revenue?' })).toBeVisible();
  await button(page, 'Remove analysis').click();
  await button(page, 'Delete').click();
  await expect(page.getByText('Save a finding to start')).toBeVisible();
});
