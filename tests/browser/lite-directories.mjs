import assert from 'node:assert/strict';
import { browser, failures, finance, go, open, setMode, shot } from './lite-helpers.mjs';

const { context, page } = await open();
const dialog = page.getByRole('dialog');
const main = page.locator('main');
const rowNamed = (name) => main.locator('li button').filter({ hasText: name });

// Accounts: add, edit, same balance on the home page and in Pro, archive and restore.
await go(page, '/en/banking');
await page.getByRole('button', { name: 'Add an account or cash desk' }).click();
await dialog.getByRole('button', { name: 'Save account' }).click();
await dialog.getByText('Name the account.').waitFor();
await dialog.getByLabel('Name', { exact: true }).fill('Petty cash');
await dialog.getByRole('radio', { name: 'Cash register' }).check();
await dialog.getByLabel(/How much is there now/).fill('1 250,50');
await dialog.getByText('Add details').click();
await dialog.getByLabel('Last 4 digits of the number').fill('2251000012345678');
await dialog.getByRole('button', { name: 'Save account' }).click();
await dialog.getByText('Enter only the last 4 digits.').waitFor();
assert.ok(!JSON.stringify(await finance(page)).includes('2251000012345678'));
await dialog.getByLabel('Last 4 digits of the number').fill('5678');
await dialog.getByRole('button', { name: 'Save account' }).click();
await dialog.getByRole('button', { name: 'Edit', exact: true }).waitFor();
let state = await finance(page);
const account = state.accounts.find((row) => row.name === 'Petty cash');
assert.deepEqual(
  [account.openingAmount, account.type, account.maskedNumber, account.currency],
  ['1250.50', 'cash', '••5678', 'PRB'],
);
await dialog.getByRole('button', { name: 'Edit', exact: true }).click();
await dialog.getByLabel('Name', { exact: true }).fill('Office cash');
await page.keyboard.press('Escape');
await dialog.getByText('Close without saving?', { exact: false }).waitFor();
await dialog.getByRole('button', { name: 'Keep editing' }).click();
await dialog.getByRole('button', { name: 'Save account' }).click();
await dialog.getByRole('button', { name: 'Edit', exact: true }).waitFor();
await page.keyboard.press('Escape');
assert.match(await rowNamed('Office cash').innerText(), /1,250\.50/);
await shot(page, 'accounts-desktop');
await go(page, '/en/dashboard');
const homeMoney = await page.getByRole('region', { name: 'Money in your accounts' }).innerText();
await go(page, '/en/banking');
const total = await main.locator('p.text-3xl').first().innerText();
assert.ok(homeMoney.includes(total), 'home and accounts show the same total');
await setMode(page, 'Pro');
await go(page, '/en/banking');
await page.getByRole('heading', { name: 'Office cash' }).waitFor();
await setMode(page, 'Lite');
await rowNamed('Office cash').click();
await dialog.getByRole('button', { name: 'Archive', exact: true }).click();
await dialog.getByRole('button', { name: 'Restore', exact: true }).waitFor();
await page.keyboard.press('Escape');
await main.getByText('Archived (1)').click();
await rowNamed('Office cash').click();
await dialog.getByRole('button', { name: 'Restore', exact: true }).click();
await dialog.getByRole('button', { name: 'Archive', exact: true }).waitFor();
await page.keyboard.press('Escape');
console.log('PASS accounts: add, edit, archive, restore, masked number, same total as home');

// Counterparties: add, duplicate warning, invoice from the card, debts.
await go(page, '/en/counterparties');
await page.getByRole('button', { name: 'Add a counterparty' }).click();
await dialog.getByLabel('Name', { exact: true }).fill('Green Garden');
await dialog.getByLabel(/Phone/).fill('+373 600 11 222');
await dialog.getByLabel(/Email/).fill('wrong');
await dialog.getByRole('button', { name: 'Save', exact: true }).click();
await dialog.getByText('Check the email address.').waitFor();
await dialog.getByLabel(/Email/).fill('hello@example.test');
await dialog.getByRole('button', { name: 'Save', exact: true }).click();
await dialog.getByRole('link', { name: '+373 600 11 222' }).waitFor();
await dialog.getByRole('button', { name: 'Invoice them' }).click();
assert.equal(await dialog.getByLabel('Who are you invoicing?').inputValue(), 'Green Garden');
await dialog.getByLabel(/Amount/).fill('75');
await dialog.getByRole('button', { name: 'Save invoice' }).click();
await dialog.getByRole('button', { name: 'Invoice them' }).waitFor();
await dialog.getByText('75.00 Transn. rub.').waitFor();
await shot(page, 'party-details');
await page.keyboard.press('Escape');
assert.match(await rowNamed('Green Garden').innerText(), /Owes you 75\.00/);
await shot(page, 'parties-desktop');
await page.getByRole('button', { name: 'Add a counterparty' }).click();
await dialog.getByLabel('Name', { exact: true }).fill('green garden');
await dialog.getByRole('button', { name: 'Save', exact: true }).click();
await dialog.getByText('already exists', { exact: false }).waitFor();
await page.keyboard.press('Escape');
await dialog.getByRole('button', { name: 'Close', exact: true }).last().click();
state = await finance(page);
assert.equal(state.parties.filter((row) => row.name.toLowerCase() === 'green garden').length, 1);
await setMode(page, 'Pro');
await go(page, '/en/counterparties');
await page.getByRole('link', { name: /Green Garden/ }).click();
await page.getByRole('heading', { name: 'Green Garden' }).waitFor();
await setMode(page, 'Lite');
console.log('PASS counterparties: add, validate, warn on duplicates, invoice, debts, Pro card');

// Calendar: the invoice appears on its due date; adding a bill creates an event.
await go(page, '/en/calendar');
await page.getByText('Tax deadlines are not calculated yet.', { exact: false }).waitFor();
await shot(page, 'calendar-desktop');
const garden = main.getByRole('link', { name: /Green Garden/ });
await garden.waitFor();
assert.match(await garden.first().innerText(), /Awaiting payment/);
await page.getByRole('button', { name: 'Add a bill with a due date' }).click();
await dialog.getByLabel('Who sent the bill?').fill('Water Co');
await dialog.getByLabel(/Amount/).fill('12,30');
await dialog.getByRole('radio', { name: 'Today' }).check();
await dialog.getByRole('button', { name: 'Save invoice' }).click();
await dialog.waitFor({ state: 'detached' });
const water = main.getByRole('link', { name: /Water Co/ });
assert.match(await water.innerText(), /To pay/);
await main.locator('button[aria-current=date]').click();
await water.waitFor();
assert.equal(await garden.count(), 0, 'the day filter hides other dates');
await page.getByRole('button', { name: 'Whole month' }).click();
await page.getByRole('button', { name: 'Next month' }).click();
await page.getByRole('heading', { name: 'January 2027' }).waitFor();
await page.getByRole('button', { name: 'Go to today' }).click();
await water.click();
await dialog.getByText('12.30 Transn. rub.').first().waitFor();
console.log('PASS calendar: real due dates only, day filter, months, bill opens');
await context.close();

// Roles.
const reader = await open({ stored: { 'demo-actor': 'auditor' } });
for (const path of ['/en/banking', '/en/counterparties', '/en/calendar']) {
  await go(reader.page, path);
  assert.equal(await reader.page.getByRole('button', { name: /^Add / }).count(), 0, path);
}
await reader.context.close();
const employee = await open({ stored: { 'demo-actor': 'employee' } });
for (const path of ['/en/banking', '/en/counterparties']) {
  await go(employee.page, path);
  await employee.page.getByRole('heading', { name: 'Access denied' }).waitFor();
}
await employee.context.close();
console.log('PASS auditors only read, and employees cannot open finance pages');

// Pro calendar keeps its placeholder.
const pro = await open({ mode: 'Pro' });
await go(pro.page, '/en/calendar');
assert.equal(await pro.page.getByRole('button', { name: 'Add a bill with a due date' }).count(), 0);
await pro.context.close();
console.log('PASS Pro calendar is unchanged');
await browser.close();
assert.deepEqual(failures, []);
console.log('PASS no console warnings or page errors');
