import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const playwright = await import(process.env.FINMD_PLAYWRIGHT ?? 'playwright');
const base = process.env.FINMD_URL ?? 'http://127.0.0.1:32111';
const evidence = process.env.FINMD_EVIDENCE;
const browser = await playwright[process.env.FINMD_ENGINE ?? 'chromium'].launch({
  executablePath: process.env.FINMD_EXECUTABLE,
});
const failures = [];
// Windows can run out of sockets after many local page loads. Only that failure is retried.
const exhausted = 'net::ERR_NO_BUFFER_SPACE';
const key = (name) => 'business-os:v1:' + name;

async function open({ stored = {}, ...options } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
    ...options,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (error) => failures.push(page.url() + ' ' + error.message));
  page.on('requestfailed', (request) => {
    if (request.failure()?.errorText === exhausted) page.socketsExhausted = true;
  });
  page.on('console', (message) => {
    if (message.text().includes(exhausted)) return;
    if (['warning', 'error'].includes(message.type()))
      failures.push(page.url() + ' ' + message.text());
  });
  const lite = Object.fromEntries(
    ['owner', 'entrepreneur', 'employee', 'auditor'].map((id) => [id, 'Lite']),
  );
  // Seed once, so later writes in the same context survive navigation.
  await page.addInitScript(
    (entries) => {
      for (const [name, value] of entries)
        if (localStorage.getItem(name) === null) localStorage.setItem(name, JSON.stringify(value));
    },
    Object.entries({ 'display-mode': lite, ...stored }).map(([name, value]) => [key(name), value]),
  );
  return { context, page };
}
async function home(page, locale = 'en') {
  await page.goto(base + '/' + locale + '/dashboard');
  try {
    await page.locator('main h1').waitFor();
  } catch (error) {
    if (!page.socketsExhausted) throw error;
    console.log('RETRY ' + exhausted);
    await page.reload();
    await page.locator('main h1').waitFor();
  }
}
async function shot(page, name) {
  if (!evidence) return;
  await mkdir(evidence, { recursive: true });
  await page.screenshot({
    path: join(evidence, name + '.png'),
    animations: 'disabled',
    fullPage: true,
  });
}
const section = (page, name) => page.getByRole('region', { name, exact: true });
const width = (page) => page.evaluate(() => document.documentElement.scrollWidth);

const { context, page } = await open();
await home(page);
const money = section(page, 'Money in your accounts');
await page.getByRole('heading', { level: 1, name: "Today's overview" }).waitFor();
await page.getByText('Demo data, not real money').waitFor();
await page.getByText('Demo workspace. Use fictional data only.').waitFor();
for (const name of ['To pay', 'Needs attention', 'Owed to you', 'Money in and out'])
  await section(page, name).waitFor();
const before = await money.innerText();

await page.getByRole('button', { name: 'Record an expense' }).click();
const dialog = page.getByRole('dialog');
await dialog.locator('[name=description]').fill('Lite test expense');
await dialog.locator('[name=amount]').fill('12.34');
await dialog.locator('button[value=posted]').click();
await dialog.getByRole('status').waitFor();
await page.keyboard.press('Escape');
await dialog.waitFor({ state: 'detached' });
const row = section(page, 'Recent transactions').getByRole('link', { name: /Lite test expense/ });
await row.waitFor();
assert.match(await row.innerText(), /12\.34/);
assert.notEqual(await money.innerText(), before);
const href = await row.getAttribute('href');
console.log('PASS an expense recorded in Lite updates the balance and recent list');

await page.reload();
await row.waitFor();
await page.getByRole('button', { name: 'User menu' }).click();
await page.getByRole('menuitem', { name: 'Switch to Pro', exact: true }).click();
await page.getByRole('button', { name: 'Export CSV' }).first().waitFor();
assert.equal(await page.getByText('Demo data, not real money').count(), 0);
await page.goto(base + href);
await page.getByRole('dialog').getByText('Lite test expense').first().waitFor();
await page.goto(base + '/en/transactions');
assert.equal(
  await page.locator('main table tbody tr').filter({ hasText: 'Lite test expense' }).count(),
  1,
);
console.log('PASS the same record appears once in Pro and Pro keeps its dashboard');
await context.close();

const scoped = await open();
await home(scoped.page);
const choice = scoped.page.getByRole('group', { name: 'Registration and currency' });
const pmrMoney = section(scoped.page, 'Money in your accounts');
assert.doesNotMatch(await pmrMoney.innerText(), /MDL/);
await choice.getByRole('button', { name: /MDL/ }).click();
await scoped.page.getByText('This registration has no account yet.', { exact: false }).waitFor();
assert.equal(await scoped.page.getByRole('button', { name: 'Record income' }).count(), 0);
assert.doesNotMatch(await scoped.page.locator('main').innerText(), /Transn\. rub\./);
await shot(scoped.page, 'lite-home-en-moldova-empty');
await scoped.page.getByRole('button', { name: 'Create an invoice' }).click();
const invoice = scoped.page.getByRole('dialog');
assert.equal(await invoice.locator('[name=currency]').inputValue(), 'MDL');
assert.equal(await invoice.locator('[name=registration]').inputValue(), 'it-studio-moldova');
await scoped.page.keyboard.press('Escape');
await scoped.page.getByRole('button', { name: 'Add a receipt' }).click();
assert.equal(
  await scoped.page.getByRole('dialog').getByRole('combobox').inputValue(),
  'it-studio-moldova',
);
await scoped.context.close();

const account = (id, registrationId, currency) => ({
  id,
  companyId: 'it-studio',
  registrationId,
  currency,
  name: id,
  type: 'bank',
  bank: '',
  maskedNumber: '',
  openingAmount: '500.00',
  openingDate: '2025-01-01',
  note: '',
  archived: false,
});
const finance = {
  version: 1,
  resetLegacyCompanies: [],
  registrations: [],
  accounts: [account('Lei account', 'it-studio-moldova', 'MDL')],
  parties: [],
  categories: [],
  transactions: [],
  invoices: [],
  payments: [],
  audit: [],
};
const both = await open({ stored: { finance } });
await home(both.page);
await both.page
  .getByRole('group', { name: 'Registration and currency' })
  .getByRole('button', { name: /MDL/ })
  .click();
assert.match(await section(both.page, 'Money in your accounts').innerText(), /500\.00/);
await both.page.getByRole('button', { name: 'Record income' }).click();
const options = await both.page
  .getByRole('dialog')
  .getByLabel('Account', { exact: true })
  .locator('option')
  .allInnerTexts();
assert.deepEqual(options, ['Lei account · MDL']);
await both.context.close();
console.log('PASS PMR and Moldova keep separate balances, currencies and forms');

for (const [actor, buttons] of [
  ['entrepreneur', 4],
  ['auditor', 0],
]) {
  const role = await open({ stored: { 'demo-actor': actor } });
  await home(role.page);
  await section(role.page, 'To pay').waitFor();
  const names = /^(Record income|Record an expense|Create an invoice|Add a receipt)$/;
  assert.equal(await role.page.getByRole('button', { name: names }).count(), buttons, actor);
  await role.context.close();
}
const employee = await open({ stored: { 'demo-actor': 'employee' } });
await home(employee.page);
assert.equal(await section(employee.page, 'Money in your accounts').count(), 0);
await employee.context.close();
console.log('PASS read-only roles get no actions and employees see no money');

for (const locale of ['ru', 'ro', 'en']) {
  for (const colorScheme of ['light', 'dark']) {
    const sizes =
      locale === 'ru'
        ? [
            [320, 700],
            [375, 812],
            [768, 1024],
            [1024, 768],
            [1440, 900],
          ]
        : [
            [375, 812],
            [1440, 900],
          ];
    for (const [w, h] of sizes) {
      const view = await open({ viewport: { width: w, height: h }, colorScheme });
      await home(view.page, locale);
      assert.equal(await width(view.page), w, [locale, w].join(' '));
      await shot(view.page, ['lite-home', locale, w, colorScheme].join('-'));
      await view.context.close();
    }
  }
}
console.log('PASS no horizontal overflow at 320-1440 px in RU, RO and EN, light and dark');
await browser.close();
assert.deepEqual(failures, []);
console.log('PASS no console warnings or page errors');
