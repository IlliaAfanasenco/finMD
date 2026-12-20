import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const playwright = await import(process.env.FINMD_PLAYWRIGHT ?? 'playwright');
const base = process.env.FINMD_URL ?? 'http://127.0.0.1:32111';
const evidence = process.env.FINMD_EVIDENCE;
const storageKey = 'business-os:v1:display-mode';
const browser = await playwright[process.env.FINMD_ENGINE ?? 'chromium'].launch({
  executablePath: process.env.FINMD_EXECUTABLE,
});
const failures = [];

async function open(options) {
  const context = await browser.newContext({ reducedMotion: 'reduce', ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (error) => failures.push(page.url() + ' ' + error.message));
  page.on('console', (message) => {
    if (['warning', 'error'].includes(message.type()))
      failures.push(page.url() + ' ' + message.text());
  });
  return { context, page };
}
async function visit(page, path) {
  await page.goto(base + path);
  await page.getByRole('banner').waitFor();
  await page.locator('main :is(h1, h2)').first().waitFor();
}
async function shot(page, name) {
  if (!evidence) return;
  await mkdir(evidence, { recursive: true });
  await page.screenshot({ path: join(evidence, name + '.png'), animations: 'disabled' });
}
const links = (page) =>
  page
    .locator('#desktop-navigation a')
    .evaluateAll((items) => items.map((item) => item.getAttribute('href')));
async function menu(page, item) {
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}

const { context, page } = await open({ viewport: { width: 1440, height: 900 } });
await visit(page, '/en/transactions');
const pro = await links(page);
assert.ok(pro.includes('/en/accounting') && pro.includes('/en/taxes'), 'Pro is the default');
const company = await page.getByRole('banner').getByRole('button').first().innerText();
const rows = await page.locator('main table tbody tr').allInnerTexts();
assert.ok(rows.length > 0);

await menu(page, 'Switch to Lite');
const expected = [
  '/en/dashboard',
  '/en/transactions',
  '/en/income',
  '/en/expenses',
  '/en/documents',
  '/en/invoices',
  '/en/banking',
  '/en/counterparties',
  '/en/financial-categories',
  '/en/calendar',
];
assert.deepEqual(await links(page), expected);
assert.equal(new URL(page.url()).pathname, '/en/transactions');
assert.equal(await page.getByRole('banner').getByRole('button').first().innerText(), company);
// Lite shows the same records as a list instead of the Pro table.
const list = (await page.locator('main section ul button').allInnerTexts()).map((text) =>
  text.split('\n').map((line) => line.trim()),
);
const unmatched = [...list];
for (const row of rows) {
  const cells = row.split('\t').map((cell) => cell.trim());
  // Entries of one day can be ordered differently. Own transfers are neutral in Lite.
  const index = unmatched.findIndex(([title, ...details]) => {
    const amount = details.find((line) => line.includes('Transn. rub.'))?.split('\u00a0')[0];
    return cells.includes(title) && (cells.includes(amount) || cells.includes('-' + amount));
  });
  assert.notEqual(index, -1, 'missing in Lite: ' + row);
  unmatched.splice(index, 1);
}
await page.getByText('Demo workspace. Use fictional data only.').waitFor();
await shot(page, 'lite-desktop');
console.log('PASS switch keeps page, company, records and the demo notice');

await page.reload();
await page.getByRole('banner').waitFor();
assert.deepEqual(await links(page), expected);
await visit(page, '/en/accounting/journal');
assert.equal(await page.getByRole('heading', { name: 'Access denied' }).count(), 0);
console.log('PASS reload keeps Lite and an allowed Pro link still opens');

await visit(page, '/en/profile/account');
await page.getByLabel('Display name').fill('Unsaved draft');
await menu(page, 'Switch to Pro');
assert.deepEqual(await links(page), pro);
assert.equal(await page.getByLabel('Display name').inputValue(), 'Unsaved draft');
await page.getByRole('radio', { name: 'Pro' }).focus();
await page.keyboard.press('ArrowRight');
await page.getByText('Mode saved in this browser.').waitFor();
assert.deepEqual(await links(page), expected);
assert.equal(await page.getByLabel('Display name').inputValue(), 'Unsaved draft');
await shot(page, 'lite-settings');
console.log('PASS unsaved input survives both switches and the setting works by keyboard');

await page.evaluate((key) => {
  const original = Storage.prototype.setItem;
  Storage.prototype.setItem = function (name, value) {
    if (name === key) throw new Error('Quota exceeded');
    return original.call(this, name, value);
  };
}, storageKey);
await menu(page, 'Switch to Pro');
await page.getByText('The mode could not be saved.').waitFor();
assert.deepEqual(await links(page), expected);
console.log('PASS failed save keeps the previous mode and reports it');

await visit(page, '/en/access');
await page.getByRole('combobox', { name: 'Demo Role Switcher' }).selectOption('employee');
await page.waitForURL('**/en/dashboard');
await page.locator('#desktop-navigation a[href="/en/documents"]').waitFor();
await menu(page, 'Switch to Lite');
assert.deepEqual(await links(page), ['/en/dashboard', '/en/documents']);
for (const path of ['/en/transactions', '/en/accounting', '/en/roles']) {
  await page.goto(base + path);
  await page.getByRole('heading', { name: 'Access denied' }).waitFor();
}
console.log('PASS each profile has its own mode and Lite does not widen employee access');
await context.close();

for (const [locale, label] of [
  ['ru', 'Операции'],
  ['ro', 'Operațiuni'],
  ['en', 'Transactions'],
]) {
  for (const colorScheme of ['light', 'dark']) {
    const mobile = await open({ viewport: { width: 375, height: 812 }, colorScheme });
    await mobile.page.addInitScript(
      (key) => localStorage.setItem(key, JSON.stringify({ owner: 'Lite' })),
      storageKey,
    );
    await visit(mobile.page, '/' + locale + '/transactions');
    const bottom = mobile.page.getByRole('navigation').last();
    await bottom.getByRole('link', { name: label, exact: true }).waitFor();
    assert.equal(await mobile.page.evaluate(() => document.documentElement.scrollWidth), 375);
    await bottom.getByRole('button').last().click();
    await mobile.page.getByRole('dialog').locator('a[href$="/financial-categories"]').waitFor();
    assert.equal(
      await mobile.page.getByRole('dialog').locator('a[href$="/accounting"]').count(),
      0,
    );
    await shot(mobile.page, 'lite-mobile-' + locale + '-' + colorScheme);
    await mobile.context.close();
  }
}
console.log('PASS mobile menu at 375 px in RU, RO and EN, light and dark');
await browser.close();
assert.deepEqual(failures, []);
console.log('PASS no console warnings or page errors');
