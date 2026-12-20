import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const playwright = await import(process.env.FINMD_PLAYWRIGHT ?? 'playwright');
const base = process.env.FINMD_URL ?? 'http://127.0.0.1:32111';
const evidence = process.env.FINMD_EVIDENCE;
const browser = await playwright[process.env.FINMD_ENGINE ?? 'chromium'].launch({
  executablePath: process.env.FINMD_EXECUTABLE,
});
// Windows can run out of sockets after many local page loads. Only that failure is retried.
const exhausted = 'net::ERR_NO_BUFFER_SPACE';
const failures = [];
const key = (name) => 'business-os:v1:' + name;
const everyone = ['owner', 'entrepreneur', 'externalAccountant', 'auditor'];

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
  const lite = Object.fromEntries(everyone.map((id) => [id, 'Lite']));
  await page.addInitScript(
    (entries) => {
      for (const [name, value] of entries)
        if (localStorage.getItem(name) === null) localStorage.setItem(name, JSON.stringify(value));
    },
    Object.entries({ 'display-mode': lite, ...stored }).map(([name, value]) => [key(name), value]),
  );
  return { context, page };
}
async function go(page, path) {
  await page.goto(base + path);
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
  await page.screenshot({ path: join(evidence, name + '.png'), animations: 'disabled' });
}
async function setMode(page, mode) {
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByRole('menuitem', { name: 'Switch to ' + mode, exact: true }).click();
}
const stored = (page) =>
  page.evaluate((name) => JSON.parse(localStorage.getItem(name) ?? '{}'), key('finance'));
const balance = async (page) =>
  (
    await page
      .getByRole('region', { name: 'Money in your accounts' })
      .locator('p')
      .first()
      .innerText()
  )
    .replace(/[^\d.-]/g, '')
    .replace(/\.$/, '');
const cents = (text) => BigInt(text.match(/-?\d+\.\d{2}/)[0].replace('.', ''));

// 1. Create in Lite, check the home page and list, change in Pro, void in Lite.
const { context, page } = await open();
await go(page, '/en/dashboard');
const before = cents(await balance(page));
await page.getByRole('button', { name: 'Record an expense' }).click();
const dialog = page.getByRole('dialog');
const amount = dialog.getByLabel('How much?');
assert.ok(await amount.evaluate((element) => element === document.activeElement), 'amount focus');
const save = dialog.getByRole('button', { name: 'Save expense' });
await save.click();
await dialog.getByText('Enter an amount above zero').waitFor();
assert.equal(await amount.getAttribute('aria-invalid'), 'true');
await amount.fill('1 250,50');
await page.keyboard.press('Escape');
await dialog.getByText('Close without saving?', { exact: false }).waitFor();
await dialog.getByRole('button', { name: 'Keep editing' }).click();
assert.equal(await amount.inputValue(), '1 250,50');
assert.equal(
  await amount.getAttribute('aria-invalid'),
  null,
  'a corrected amount clears the error',
);
await dialog.getByLabel('What did you spend it on?').fill('Office printer');
await dialog.getByRole('radio', { name: 'Equipment' }).check();
await dialog.getByRole('radio', { name: 'Yesterday' }).check();
await dialog.getByRole('radio', { name: /Cash on hand/ }).check();
await shot(page, 'entry-desktop');
await save.dblclick();
await dialog.getByRole('heading', { name: 'Expense recorded' }).waitFor();
await dialog.getByText(/Cash on hand: now/).waitFor();
const created = (await stored(page)).transactions;
assert.equal(created.length, 1, 'a double click saves once');
assert.deepEqual(
  [created[0].amount, created[0].categoryId, created[0].accountId, created[0].status],
  ['1250.50', 'equipment', 'cash', 'posted'],
);
await dialog.getByRole('button', { name: 'Done' }).click();
await dialog.waitFor({ state: 'detached' });
assert.equal(cents(await balance(page)), before - 125050n);
console.log('PASS Lite entry validates, protects typed data, saves once and updates the balance');

await go(page, '/en/expenses');
const entry = page.locator('main').getByRole('button', { name: /Office printer/ });
assert.match(await entry.innerText(), /Yesterday · Equipment/);
assert.match(await entry.innerText(), /-1,250\.50/);
await shot(page, 'list-desktop');
await page.getByRole('searchbox').fill('printer');
await page.getByText('Found: 1').waitFor();
await entry.click();
await dialog.getByText(created[0].number, { exact: true }).waitFor();
await shot(page, 'details-desktop');
await page.keyboard.press('Escape');

await setMode(page, 'Pro');
await go(page, '/en/transactions?record=' + created[0].id);
await dialog.getByText(created[0].number, { exact: true }).waitFor();
for (const text of ['Office printer', 'Equipment', 'Cash on hand', 'Confirmed'])
  await dialog.getByText(text, { exact: true }).first().waitFor();
await shot(page, 'pro-details');
await dialog.getByRole('button', { name: 'Edit', exact: true }).click();
await dialog.locator('[name=amount]').fill('1300.00');
await dialog.locator('button[value=posted]').click();
await dialog.getByRole('button', { name: 'Edit', exact: true }).waitFor();
await page.keyboard.press('Escape');
const proRow = page.locator('main table tbody tr').filter({ hasText: 'Office printer' });
assert.equal(await proRow.count(), 1);
assert.match(await proRow.innerText(), /-1,300\.00/);
await proRow.scrollIntoViewIfNeeded();
await shot(page, 'pro-list');
await setMode(page, 'Lite');
await go(page, '/en/dashboard');
assert.equal(cents(await balance(page)), before - 130000n);
console.log('PASS the same record opens in Pro, and a Pro change is visible in Lite');

await go(page, '/en/transactions?record=' + created[0].id);
await dialog.getByRole('button', { name: 'Edit', exact: true }).click();
assert.equal(await dialog.getByLabel('How much?').inputValue(), '1300.00');
await dialog.getByLabel('What did you spend it on?').fill('Laser printer');
await dialog.getByRole('button', { name: 'Save changes' }).click();
await dialog.getByText('Laser printer', { exact: true }).waitFor();
await dialog.getByRole('button', { name: 'Repeat' }).click();
await dialog.getByRole('button', { name: 'Save expense' }).click();
await dialog.getByRole('button', { name: 'Repeat' }).waitFor();
assert.equal((await stored(page)).transactions.length, 2);
await dialog.getByRole('button', { name: 'Void entry' }).click();
await page.getByRole('alertdialog').getByRole('button', { name: 'Void entry' }).click();
await dialog.getByText('Voided', { exact: true }).waitFor();
await go(page, '/en/dashboard');
assert.equal(cents(await balance(page)), before - 130000n);
console.log('PASS edit, repeat and void keep one history and an exact balance');
await context.close();

// 2. Amount only, keyboard only.
const quick = await open({ stored: { 'demo-actor': 'entrepreneur' } });
await go(quick.page, '/en/dashboard');
await quick.page.getByRole('button', { name: 'Record income' }).click();
await quick.page.keyboard.type('0.10');
await quick.page.keyboard.press('Enter');
await quick.page.getByRole('heading', { name: 'Income recorded' }).waitFor();
let rows = (await stored(quick.page)).transactions;
assert.deepEqual(
  [rows[0].amount, rows[0].description, rows[0].categoryId],
  ['0.10', 'Income', 'uncategorized'],
);
await quick.page.getByRole('button', { name: 'Record more income' }).click();
await quick.page.keyboard.type('7');
await quick.page.evaluate((name) => {
  const original = Storage.prototype.setItem;
  window.restoreStorage = () => (Storage.prototype.setItem = original);
  Storage.prototype.setItem = function (item, value) {
    if (item === name) throw new Error('Quota exceeded');
    return original.call(this, item, value);
  };
}, key('finance'));
await quick.page.keyboard.press('Enter');
await quick.page.getByRole('dialog').getByRole('alert').waitFor();
assert.equal(await quick.page.getByLabel('How much?').inputValue(), '7');
await quick.page.evaluate(() => window.restoreStorage());
await quick.page.keyboard.press('Enter');
await quick.page.getByRole('heading', { name: 'Income recorded' }).waitFor();
assert.equal((await stored(quick.page)).transactions.length, 2);
console.log('PASS amount and Enter are enough, and a failed save keeps the input for a retry');
await quick.context.close();

// 3. Pay a supplier bill.
const paying = await open();
await go(paying.page, '/en/dashboard');
const toPay = paying.page.getByRole('region', { name: 'To pay' });
const billsBefore = await toPay.getByRole('listitem').count();
await paying.page.getByRole('button', { name: 'Record an expense' }).click();
const pay = paying.page.getByRole('dialog');
await pay.getByText('Add details').click();
const bill = pay.getByLabel('Payment of a supplier bill');
await bill.selectOption({ index: 1 });
assert.notEqual(await pay.getByLabel('How much?').inputValue(), '');
assert.ok(await pay.getByLabel('To whom?').isDisabled());
await pay.getByRole('button', { name: 'Save expense' }).click();
await pay.getByRole('button', { name: 'Done' }).click();
await pay.waitFor({ state: 'detached' });
assert.equal(await toPay.getByRole('listitem').count(), billsBefore - 1);
console.log('PASS paying a supplier bill fills the remainder and closes the bill');
await paying.context.close();

// 4. Registrations and roles.
const lei = {
  id: 'lei',
  companyId: 'it-studio',
  registrationId: 'it-studio-moldova',
  currency: 'MDL',
  name: 'Lei account',
  type: 'bank',
  bank: '',
  maskedNumber: '',
  openingAmount: '500.00',
  openingDate: '2025-01-01',
  note: '',
  archived: false,
};
const finance = {
  version: 1,
  resetLegacyCompanies: [],
  registrations: [],
  accounts: [lei],
  parties: [],
  categories: [],
  transactions: [],
  invoices: [],
  payments: [],
  audit: [],
};
const two = await open({ stored: { finance } });
await go(two.page, '/en/transactions');
await two.page
  .getByRole('group', { name: 'Registration and currency' })
  .getByRole('button', { name: /MDL/ })
  .click();
await two.page.getByText('No transactions yet').waitFor();
await two.page.getByRole('button', { name: 'Record an expense' }).click();
const form = two.page.getByRole('dialog');
const accounts = () =>
  form.locator('[name=account]').evaluateAll((items) => items.map((item) => item.value));
assert.deepEqual(await accounts(), ['lei']);
await form.getByRole('button', { name: /PRB/ }).click();
assert.ok(!(await accounts()).includes('lei'));
await form.getByRole('button', { name: /MDL/ }).click();
await form.getByLabel('How much?').fill('20');
await form.getByRole('button', { name: 'Save expense' }).click();
await form.getByText(/Lei account: now/).waitFor();
rows = (await stored(two.page)).transactions;
assert.deepEqual([rows[0].registrationId, rows[0].currency], ['it-studio-moldova', 'MDL']);
await form.getByRole('button', { name: 'Done' }).click();
await form.waitFor({ state: 'detached' });
assert.match(await two.page.locator('main').innerText(), /Out MDL\s?20\.00/);
assert.doesNotMatch(await two.page.locator('main').innerText(), /Transn\. rub\./);
console.log('PASS Moldova entries use only MDL accounts and stay out of the PMR list');
await two.context.close();

const reader = await open({ stored: { 'demo-actor': 'auditor' } });
await go(reader.page, '/en/transactions');
assert.equal(
  await reader.page.getByRole('button', { name: /^(Record|Move between)/ }).count(),
  0,
  'auditor cannot create',
);
await reader.page.locator('main ul button').first().click();
await reader.page.getByRole('dialog').waitFor();
assert.equal(
  await reader.page
    .getByRole('dialog')
    .getByRole('button', { name: /^(Edit|Repeat|Void entry|Confirm)$/ })
    .count(),
  0,
  'auditor cannot change',
);
await reader.context.close();

const pending = await open({ stored: { 'demo-actor': 'externalAccountant', finance } });
await go(pending.page, '/en/transactions');
await pending.page.getByRole('button', { name: 'Record an expense' }).click();
const request = pending.page.getByRole('dialog');
await request.getByLabel('How much?').fill('3');
await request.getByRole('button', { name: 'Send for confirmation' }).click();
await request.getByRole('heading', { name: 'Sent for confirmation' }).waitFor();
const [waiting] = (await stored(pending.page)).transactions;
assert.equal(waiting.status, 'pending');
await pending.page.evaluate((name) => localStorage.setItem(name, '"owner"'), key('demo-actor'));
await go(pending.page, '/en/transactions?record=' + waiting.id);
await request.getByText('This amount is not included in the balance yet.').waitFor();
await request.getByRole('button', { name: 'Confirm', exact: true }).click();
await request.getByText('Not confirmed').waitFor({ state: 'detached' });
assert.equal((await stored(pending.page)).transactions[0].status, 'posted');
await pending.context.close();
console.log('PASS an entry without the confirm permission waits until the owner confirms it');
console.log('PASS read-only profiles can view but not create or change');

// 5. Layout.
const texts = {
  ru: ['Записать расход', 'Сколько?', 'Расход записан'],
  ro: ['Înregistrează o cheltuială', 'Cât?', 'Cheltuială înregistrată'],
  en: ['Record an expense', 'How much?', 'Expense recorded'],
};
const fits = async (page, width, label) =>
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    width,
    label + ' ' + width,
  );
for (const [locale, [add, question, done]] of Object.entries(texts)) {
  for (const colorScheme of ['light', 'dark']) {
    const sizes =
      locale === 'ru'
        ? [
            [320, 640],
            [375, 812],
            [768, 1024],
          ]
        : [[375, 812]];
    for (const [width, height] of sizes) {
      const view = await open({ viewport: { width, height }, colorScheme });
      const name = [locale, width, colorScheme].join('-');
      await go(view.page, '/' + locale + '/transactions');
      await fits(view.page, width, locale);
      await shot(view.page, 'list-' + name);
      await view.page.getByRole('button', { name: add }).click();
      const entryDialog = view.page.getByRole('dialog');
      await entryDialog.getByLabel(question).fill('1250,50');
      const submit = entryDialog.locator('button[type=submit]');
      const box = await submit.boundingBox();
      assert.ok(box && box.y + box.height <= height, 'save button stays visible ' + name);
      assert.ok(
        (await submit.evaluate((button) => {
          const { left, width } = button.getBoundingClientRect();
          const below = document.elementFromPoint(left + width / 2, window.innerHeight - 4);
          return Boolean(below?.contains(button) || below?.closest('[role=dialog]') === below);
        })) || width >= 768,
        'no fields below the save button ' + name,
      );
      assert.ok(
        await entryDialog.evaluate((element) => element.scrollWidth <= element.clientWidth),
        'form overflow ' + name,
      );
      await shot(view.page, 'entry-' + name);
      await submit.click();
      await entryDialog.getByRole('heading', { name: done }).waitFor();
      await shot(view.page, 'saved-' + name);
      await view.context.close();
    }
  }
}
console.log('PASS form and list fit 320-768 px in RU, RO and EN, light and dark');
await browser.close();
assert.deepEqual(failures, []);
console.log('PASS no console warnings or page errors');
