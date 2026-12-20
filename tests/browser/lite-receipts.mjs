import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const playwright = await import(process.env.FINMD_PLAYWRIGHT ?? 'playwright');
const base = process.env.FINMD_URL ?? 'http://127.0.0.1:32111';
const evidence = process.env.FINMD_EVIDENCE;
const browser = await playwright[process.env.FINMD_ENGINE ?? 'chromium'].launch({
  executablePath: process.env.FINMD_EXECUTABLE,
});
const exhausted = 'net::ERR_NO_BUFFER_SPACE';
const failures = [];
const key = (name) => 'business-os:v1:' + name;
// A valid 1x1 PNG. A different trailing byte makes a different file.
const png = (tail) =>
  Buffer.concat([
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpVGQAAAABJRU5ErkJggg==',
      'base64',
    ),
    Buffer.from([tail]),
  ]);
const photo = (name, tail) => ({ name, mimeType: 'image/png', buffer: png(tail) });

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
  // Leaving a page with typed data asks first. The tests accept, as a person reloading would.
  page.on('dialog', (dialog) => {
    page.leaveWarnings = (page.leaveWarnings ?? 0) + 1;
    void dialog.accept();
  });
  const lite = Object.fromEntries(
    ['owner', 'entrepreneur', 'employee', 'auditor'].map((id) => [id, 'Lite']),
  );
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
const finance = (page) =>
  page.evaluate((name) => JSON.parse(localStorage.getItem(name) ?? '{}'), key('finance'));
const choose = (dialog, file, source = 'file') =>
  dialog.locator(`input[data-source=${source}]`).setInputFiles(file);
async function setMode(page, mode) {
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByRole('menuitem', { name: 'Switch to ' + mode, exact: true }).click();
}

// 1. Expense with a photographed receipt, surviving a reload in the middle.
const { context, page } = await open();
await go(page, '/en/dashboard');
const dialog = page.getByRole('dialog');
await page.getByRole('button', { name: 'Record an expense' }).click();
await dialog.getByLabel('How much?').fill('48,20');
await dialog.getByLabel(/What did you spend it on/).fill('Printer paper');
await choose(dialog, photo('paper.png', 1), 'camera');
await dialog.getByRole('button', { name: 'Detach' }).waitFor();
assert.equal(await dialog.locator('fieldset img').count(), 1, 'photo thumbnail');
await shot(page, 'expense-with-receipt');
await page.reload();
await page.locator('main h1').waitFor();
assert.ok(page.leaveWarnings >= 1, 'the browser warned before discarding typed data');
assert.equal((await finance(page)).transactions?.length ?? 0, 0, 'nothing was saved early');
await page.getByRole('button', { name: 'Record an expense' }).click();
await dialog.getByText('Your unfinished entry was restored.').waitFor();
assert.equal(await dialog.getByLabel('How much?').inputValue(), '48,20');
assert.equal(await dialog.getByLabel(/What did you spend it on/).inputValue(), 'Printer paper');
await dialog.getByRole('button', { name: 'Detach' }).waitFor();
await dialog.getByRole('button', { name: 'Save expense' }).click();
await dialog.getByRole('heading', { name: 'Expense recorded' }).waitFor();
let state = await finance(page);
assert.equal(state.transactions.length, 1);
assert.equal(state.transactions[0].documentIds.length, 1);
const documentId = state.transactions[0].documentIds[0];
await dialog.getByRole('button', { name: 'Done' }).click();
await page.getByRole('button', { name: 'Record an expense' }).click();
assert.equal(await dialog.getByLabel('How much?').inputValue(), '', 'a saved draft is gone');
console.log('PASS receipt is attached, and typed data survives a reload until it is saved');

// The same photo again is reused and flagged, never stored twice.
await dialog.getByLabel('How much?').fill('48,20');
await choose(dialog, photo('paper-again.png', 1));
await dialog.getByText('This file was already uploaded', { exact: false }).waitFor();
await dialog
  .getByText('Check that you are not recording the expense twice', { exact: false })
  .waitFor();
await shot(page, 'duplicate-warning');
await page.keyboard.press('Escape');
await dialog.getByRole('button', { name: 'Close', exact: true }).last().click();
await dialog.waitFor({ state: 'detached' });
await page.getByRole('button', { name: 'Record an expense' }).click();
assert.equal(await dialog.getByLabel('How much?').inputValue(), '', 'discarding drops the draft');
await choose(dialog, {
  name: 'fake.png',
  mimeType: 'image/png',
  buffer: Buffer.from('not an image'),
});
await dialog.getByText('The file type is unsupported', { exact: false }).waitFor();
await page.keyboard.press('Escape');
if (await dialog.getByRole('button', { name: 'Keep editing' }).count())
  await dialog.getByRole('button', { name: 'Close', exact: true }).last().click();
console.log('PASS a repeated receipt is flagged and a damaged file is refused');

// A copy that was archived in Pro is reported instead of being skipped silently.
await go(page, '/en/documents');
await setMode(page, 'Pro');
await go(page, '/en/documents');
await page.getByRole('button', { name: 'Upload documents', exact: true }).click();
await dialog.locator('input[type=file]').first().setInputFiles(photo('old.png', 9));
await dialog.getByRole('link', { name: 'Open document for review' }).click();
await page.getByRole('button', { name: 'Archive document', exact: true }).click();
await page.getByRole('button', { name: 'Restore', exact: true }).waitFor();
await setMode(page, 'Lite');
await go(page, '/en/dashboard');
await page.getByRole('button', { name: 'Record an expense' }).click();
await choose(dialog, photo('old-again.png', 9));
await dialog.getByText('Restore an archived document', { exact: false }).waitFor();
assert.equal(await dialog.getByRole('button', { name: 'Detach' }).count(), 0);
await go(page, '/en/dashboard');
console.log('PASS an archived copy is explained, not silently ignored');

// 2. Documents page, and the same link in Pro.
await go(page, '/en/documents');
const row = page.locator('main li button').filter({ hasText: 'paper.png' });
assert.equal(await row.count(), 1);
assert.match(await row.innerText(), /Recorded/);
await shot(page, 'documents-desktop');
await row.click();
await dialog.getByRole('link', { name: /Printer paper/ }).waitFor();
await dialog.locator('img[alt]').last().waitFor();
await shot(page, 'document-details');
await page.keyboard.press('Escape');
await setMode(page, 'Pro');
await go(page, '/en/transactions?record=' + state.transactions[0].id);
await dialog.getByRole('link', { name: 'paper.png' }).waitFor();
await go(page, '/en/documents/' + documentId);
await page.getByRole('heading', { name: 'paper.png' }).waitFor();
await setMode(page, 'Lite');
console.log('PASS Pro shows the same receipt on the same record and in its document page');

// Receipt first, expense second.
await go(page, '/en/documents');
await page.getByRole('button', { name: 'Add a receipt or document' }).click();
await choose(dialog, photo('taxi.png', 2));
await dialog.getByRole('heading', { name: 'File saved' }).waitFor();
await dialog.getByRole('button', { name: 'Record the expense' }).click();
await dialog.getByLabel('How much?').fill('7');
await dialog.getByRole('button', { name: 'Save expense' }).click();
await dialog.getByRole('button', { name: 'Done' }).click();
await dialog.waitFor({ state: 'detached' });
state = await finance(page);
assert.equal(state.transactions.length, 2);
assert.equal(state.transactions[1].documentIds.length, 1);
await page.getByRole('button', { name: 'Not recorded' }).click();
assert.equal(await page.locator('main li button').filter({ hasText: 'taxi.png' }).count(), 0);
console.log('PASS a stored receipt can be turned into an expense once');

// 3. Supplier bill, partial payment, then the rest; Pro agrees.
await go(page, '/en/invoices');
await page.getByRole('button', { name: 'Supplier bill', exact: true }).click();
await dialog.getByRole('button', { name: 'Save invoice' }).click();
await dialog.getByText('Enter who the invoice is from or for.').waitFor();
await dialog.getByLabel('Who sent the bill?').fill('Lite Test Supplier');
await dialog.getByLabel(/Amount/).fill('100,50');
await dialog.getByLabel(/What for/).fill('Desk');
await choose(dialog, photo('desk.png', 3));
await dialog.getByRole('button', { name: 'Detach' }).waitFor();
await shot(page, 'invoice-form');
await dialog.getByRole('button', { name: 'Save invoice' }).click();
await dialog.getByRole('button', { name: 'Record the payment' }).waitFor();
state = await finance(page);
const invoice = state.invoices.at(-1);
assert.deepEqual(
  [invoice.items[0].price, invoice.state, invoice.direction, invoice.documentIds.length],
  ['100.50', 'issued', 'incoming', 1],
);
assert.equal(state.parties.filter((party) => party.name === 'Lite Test Supplier').length, 1);
await dialog.getByRole('button', { name: 'Record the payment' }).click();
assert.equal(await dialog.getByLabel('How much?').inputValue(), '100.50');
await dialog.getByLabel('How much?').fill('100.51');
await dialog.getByRole('button', { name: 'Save expense' }).click();
await dialog.getByRole('alert').waitFor();
await dialog.getByLabel('How much?').fill('40');
await dialog.getByRole('button', { name: 'Save expense' }).click();
await dialog.getByRole('button', { name: 'Done' }).click();
await dialog.getByText('60.50 Transn. rub.').first().waitFor();
await shot(page, 'invoice-partly-paid');
await page.keyboard.press('Escape');
const billRow = page.locator('main li button').filter({ hasText: 'Lite Test Supplier' });
assert.match(await billRow.innerText(), /60\.50/);
await shot(page, 'invoices-desktop');
await setMode(page, 'Pro');
await go(page, '/en/invoices?record=' + invoice.id);
await dialog.getByText('60.50 Transn. rub.').first().waitFor();
await dialog.getByRole('button', { name: 'Record payment' }).waitFor();
await page.keyboard.press('Escape');
await setMode(page, 'Lite');
await go(page, '/en/invoices?record=' + invoice.id);
await dialog.getByRole('button', { name: 'Record the payment' }).click();
await dialog.getByRole('button', { name: 'Save expense' }).click();
await dialog.getByRole('button', { name: 'Done' }).click();
await dialog.getByText('Paid', { exact: true }).waitFor();
assert.equal(await dialog.getByRole('button', { name: 'Record the payment' }).count(), 0);
console.log('PASS a bill created in Lite is paid in two parts and matches Pro');

// 4. An invoice to a customer, and its money received.
await go(page, '/en/invoices');
await page
  .getByRole('group', { name: 'Who pays' })
  .getByRole('button', { name: 'Owed to you' })
  .click();
await page.getByRole('button', { name: 'Invoice a customer' }).click();
await dialog.getByLabel('Who are you invoicing?').fill('lite test SUPPLIER');
await dialog.getByLabel(/Amount/).fill('25');
await dialog.getByRole('button', { name: 'Save invoice' }).click();
await dialog.getByRole('button', { name: 'Record money received' }).click();
await dialog.getByRole('button', { name: 'Save income' }).click();
await dialog.getByRole('heading', { name: 'Income recorded' }).waitFor();
state = await finance(page);
assert.equal(
  state.parties.filter((party) => party.name.toLowerCase() === 'lite test supplier').length,
  1,
  'the same counterparty is reused',
);
console.log('PASS a customer invoice reuses the counterparty and records money received');
await context.close();

// 5. Roles.
const reader = await open({ stored: { 'demo-actor': 'auditor' } });
for (const path of ['/en/documents', '/en/invoices']) {
  await go(reader.page, path);
  assert.equal(
    await reader.page
      .getByRole('button', { name: /^(Add a receipt|Supplier bill|Invoice a customer)/ })
      .count(),
    0,
    'auditor ' + path,
  );
}
await reader.context.close();
const employee = await open({ stored: { 'demo-actor': 'employee' } });
await go(employee.page, '/en/documents');
await employee.page.getByRole('button', { name: 'Add a receipt or document' }).click();
await choose(employee.page.getByRole('dialog'), photo('lunch.png', 4));
await employee.page.getByRole('heading', { name: 'File saved' }).waitFor();
assert.equal(await employee.page.getByRole('button', { name: 'Record the expense' }).count(), 0);
await employee.page.getByRole('button', { name: 'Done' }).click();
await employee.page.locator('main li button').filter({ hasText: 'lunch.png' }).waitFor();
assert.doesNotMatch(await employee.page.locator('main').innerText(), /Transn\. rub\.|Recorded/);
await employee.context.close();
console.log('PASS auditors only read, and employees upload without seeing finances');

// 6. Layout.
const fits = async (page, width, label) =>
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    width,
    label + ' ' + width,
  );
const texts = {
  ru: ['Записать расход', 'Добавить чек или документ', 'Счёт от поставщика'],
  ro: ['Înregistrează o cheltuială', 'Adaugă un bon sau document', 'Factură de la furnizor'],
  en: ['Record an expense', 'Add a receipt or document', 'Supplier bill'],
};
for (const [locale, [expense, addDocument, addBill]] of Object.entries(texts)) {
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
      const inDialog = async (label) => {
        const element = view.page.getByRole('dialog');
        assert.ok(
          await element.evaluate((node) => node.scrollWidth <= node.clientWidth),
          'dialog overflow ' + label + ' ' + name,
        );
        await shot(view.page, label + '-' + name);
      };
      await go(view.page, '/' + locale + '/documents');
      await fits(view.page, width, 'documents');
      await shot(view.page, 'documents-' + name);
      await view.page.getByRole('button', { name: addDocument }).click();
      await inDialog('add-document');
      await go(view.page, '/' + locale + '/invoices');
      await fits(view.page, width, 'invoices');
      await shot(view.page, 'invoices-' + name);
      await view.page.getByRole('button', { name: addBill, exact: true }).click();
      await inDialog('add-bill');
      await go(view.page, '/' + locale + '/dashboard');
      await view.page.getByRole('button', { name: expense }).click();
      const form = view.page.getByRole('dialog');
      await choose(form, photo('receipt.png', 5));
      await form.locator('fieldset img').waitFor();
      await form
        .getByRole('group', { name: /^(Чек|Bon|Receipt)/ })
        .evaluate((node) => node.scrollIntoView({ block: 'start' }));
      await inDialog('receipt');
      await view.context.close();
    }
  }
}
console.log('PASS documents, invoices and receipts fit 320-768 px in RU, RO and EN');
await browser.close();
assert.deepEqual(failures, []);
console.log('PASS no console warnings or page errors');
