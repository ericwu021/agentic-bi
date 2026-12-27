import { test, expect, type Page } from '@playwright/test';
const demo = process.env.TEST_DEMO === '1';
const open = (page: Page, path = '') =>
  page.goto(demo ? './?view=q' + (path ? '&' + path : '') : './q' + (path ? '?' + path : ''));
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const member = (page: Page, name: string) => page.getByLabel('Working as').selectOption(name);
test('Project Mgt connects project discussion, source files, output history, majority vote and searchable decisions', async ({
  page,
}) => {
  await open(page, 'project=availability&item=stock');
  const dialog = page.getByRole('dialog');
  await expect(page.locator('.q-map')).toContainText('Design the pilot');
  await expect(page.locator('.q-detail')).toContainText('Store readiness');
  await button(page, 'Inbox').click();
  await page
    .locator('.op-post')
    .filter({ hasText: 'go-live check' })
    .getByRole('button', { name: 'Open discussion' })
    .click();
  await expect(page.locator('.q-post.highlight')).toContainText('noon on Thursday');
  await page.locator('.q-post.highlight').getByRole('button', { name: 'Reply' }).click();
  const message = page.getByLabel('Team message');
  await message.fill('@Jordan Bell The receiving gate is ready for the blue carton.');
  await page.locator('input[type=file]').setInputFiles({
    name: 'gate.html',
    mimeType: 'text/html',
    buffer: Buffer.from('<b>Gate number 41</b><script>document.title="untrusted"</script>'),
  });
  await button(page, 'Send reply').click();
  const reply = page.locator('article.q-post').filter({ hasText: 'blue carton' });
  await reply.getByText('gate.html').click();
  await expect(reply.locator('pre')).toContainText('Gate number 41');
  await expect(reply.locator('b,script')).toHaveCount(0);
  await reply.getByRole('button', { name: 'Pin as output' }).click();
  await expect(page.locator('.q-detail')).toContainText('Current · v3');
  await button(page, 'Draft from discussion').click();
  await expect(dialog.getByLabel('Output content')).toHaveValue(/blue carton/);
  await dialog.getByLabel('Output title').fill('Supply and field agreement');
  await button(page, 'Save version 4').click();
  await expect(page.locator('.q-detail')).toContainText('Current · v4');
  await page.locator('summary').filter({ hasText: 'v3 ·' }).click();
  await button(page, 'Restore v3').click();
  await expect(page.locator('.q-detail')).toContainText('Current · v5');
  await button(page, 'Review & vote').click();
  await button(page, 'Start vote').click();
  await button(page, 'Cast vote').click();
  await expect(page.getByText('Agree 1 / 3')).toBeVisible();
  await member(page, 'Noor Patel');
  await expect(button(page, 'Cast vote')).toHaveCount(0);
  await member(page, 'Maya Brooks');
  await button(page, 'Agree with a note').click();
  await expect(button(page, 'Cast vote')).toBeDisabled();
  await page.getByLabel(/Vote note/).fill('Gate number 41 verified by the store.');
  await button(page, 'Cast vote').click();
  await expect(page.getByText('Agree 2 / 3')).toBeVisible();
  await member(page, 'Jordan Bell');
  await button(page, 'Disagree').click();
  await expect(button(page, 'Cast vote')).toBeDisabled();
  await page.getByLabel(/Vote note/).fill('Request a second gate check.');
  await button(page, 'Cast vote').click();
  await expect(page.getByText('Output v5 · Passed')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Output v5 · Passed')).toBeVisible();
  await page
    .locator('.item-tabs')
    .getByRole('button', { name: /Core output/ })
    .click();
  await expect(button(page, 'Revise output')).toHaveCount(0);
  await button(page, 'Knowledge').click();
  const find = page.getByLabel('Search project knowledge');
  await find.fill('no matching topic here');
  await expect(page.getByText('No sources found')).toBeVisible();
  await button(page, 'Clear filters').click();
  await find.fill('second gate');
  await page.getByLabel('Source', { exact: true }).selectOption('Decisions');
  await expect(page.locator('.knowledge-detail')).toContainText('v5 passed');
  await expect(page.locator('.knowledge-detail')).toContainText('second gate check');
  await button(page, 'Open source').click();
  await expect(page.getByText('Output v5 · Passed')).toBeVisible();
});
test('a team builds a project, publishes it, assigns work and moves a candidate into the active stage', async ({
  page,
}) => {
  await open(page);
  const dialog = page.getByRole('dialog');
  await button(page, 'New project').click();
  await dialog.getByLabel('Project name').fill('Seasonal readiness');
  await dialog.getByLabel('Expected outcome').fill('Align growth and field sales before launch.');
  await dialog.getByLabel(/Main stages/).fill('Plan field visits\nLaunch');
  await dialog.getByLabel(/Maya Brooks/).check();
  await button(page, 'Save draft').click();
  await expect(page.locator('.q-map')).toContainText('Draft');
  await button(page, 'Publish project').click();
  await expect(page.locator('.q-map')).toContainText('0 / 2 stages passed');
  await button(page, 'Add item').click();
  await dialog.getByLabel('Title', { exact: true }).fill('Confirm visit slots');
  await dialog.getByLabel('Goal', { exact: true }).fill('Schedule a morning delivery.');
  await dialog.getByLabel('Lead', { exact: true }).selectOption('Maya Brooks');
  await dialog.getByLabel(/Alex Rivera/).check();
  await dialog.getByLabel(/parking lot/).check();
  await button(page, 'Add work item').click();
  await expect(page.locator('.q-detail')).toContainText('Parked');
  await button(page, 'Return to project').click();
  await expect(page.locator('.q-list')).toContainText('Confirm visit slots');
  await button(page, 'Add branch').click();
  await dialog.getByLabel('Title', { exact: true }).fill('Dock handoff');
  await dialog.getByLabel('Goal', { exact: true }).fill('Document access hours.');
  await dialog.getByLabel('Blocker').fill('Store hours pending');
  await dialog.getByRole('button', { name: 'Add branch' }).click();
  await expect(page.locator('.q-tree.nested')).toContainText('Dock handoff');
  await expect(page.locator('.q-detail')).toContainText('Store hours pending');
  await page.getByLabel('Team message').fill('@SI What is blocking the handoff?');
  await button(page, 'Post').click();
  await expect(page.locator('.q-post').filter({ hasText: 'Local assistant' })).toContainText(
    'Store hours pending',
  );
  await page.reload();
  await expect(page.locator('.q-detail')).toContainText('Dock handoff');
  await page
    .locator('.item-tabs')
    .getByRole('button', { name: /Core output/ })
    .click();
  await button(page, 'Upload version').click();
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'visit.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('Receiving window is 8 to 11.'),
  });
  await button(page, 'Save version 1').click();
  await expect(page.locator('.output-body')).toContainText('Receiving window is 8 to 11.');
  await button(page, 'Discussion').click();
  await page.getByLabel('Team message').fill('Logistics confirmed the receiving window.');
  await page.locator('input[type=file]').setInputFiles({
    name: 'receipts.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('location,receipt\nEast Point,confirmed'),
  });
  await button(page, 'Post').click();
  await expect(page.locator('.q-post').filter({ hasText: 'Logistics confirmed' })).toBeVisible();
  await button(page, 'Edit item').click();
  await dialog.getByLabel('Parent stage or item').selectOption({ label: '#2 · Launch' });
  await button(page, 'Save changes').click();
  await expect(page.locator('.q-list')).toContainText('Launch');
  await expect(page.locator('.q-detail')).toContainText('Core output · v1');
  await expect(page.locator('.q-detail')).toContainText('receipts.csv');
  await button(page, 'Vote').click();
  await page.getByText('Record a project lead decision').click();
  await page.getByLabel('Cite a discussion').selectOption({ index: 2 });
  await expect(button(page, 'Approve and record decision')).toBeDisabled();
  await page.getByLabel('Decision and rationale').fill('Approve the confirmed receiving hours.');
  await button(page, 'Approve and record decision').click();
  await expect(page.locator('.q-detail')).toContainText('Project lead decision · Passed');
  await expect(page.locator('.q-detail')).not.toContainText('Store hours pending');
  await button(page, 'Knowledge').click();
  await page.getByLabel('Source', { exact: true }).selectOption('Decisions');
  await page.getByLabel('Search project knowledge').fill('confirmed receiving hours');
  await expect(page.locator('.knowledge-detail')).toContainText('Logistics confirmed');
  await button(page, 'Open source').click();
  await expect(page.locator('.q-detail')).toContainText('Project lead decision · Passed');
  await button(page, 'Knowledge').click();
  await page.getByLabel('Source', { exact: true }).selectOption('Attachments');
  await page.getByLabel('Search project knowledge').fill('receipts.csv');
  await expect(page.locator('.knowledge-detail')).toContainText('East Point,confirmed');
  await button(page, 'Open source').click();
  await expect(page.locator('.q-post.highlight')).toContainText('Logistics confirmed');
});
