// Acceptance sweep over the whole Lite experience: every page, size, language and theme,
// keyboard access, data safety and agreement with Pro.
import assert from 'node:assert/strict';
import {
  browser,
  failures,
  finance,
  go,
  key,
  open,
  setMode,
  shot,
  watch,
} from './lite-helpers.mjs';

const pages = [
  'dashboard',
  'transactions',
  'income',
  'expenses',
  'documents',
  'invoices',
  'banking',
  'counterparties',
  'financial-categories',
  'calendar',
  'tasks',
  'profile/account',
];
const sizes = [
  [320, 640],
  [375, 812],
  [768, 1024],
  [1024, 768],
  [1440, 900],
];
const problems = [];

for (const locale of ['ru', 'ro', 'en']) {
  for (const colorScheme of ['light', 'dark']) {
    for (const [width, height] of sizes) {
      const view = await open({ viewport: { width, height }, colorScheme, deviceScaleFactor: 1 });
      for (const path of pages) {
        const label = [path, locale, width, colorScheme].join(' ');
        await go(view.page, '/' + locale + '/' + path);
        const found = await view.page.evaluate(() => {
          const visible = (node) => node.getClientRects().length > 0;
          const named = (node) =>
            node.getAttribute('aria-label') ||
            node.getAttribute('title') ||
            node.getAttribute('aria-labelledby') ||
            node.textContent.trim() ||
            node.labels?.length ||
            node.getAttribute('placeholder');
          return {
            width: document.documentElement.scrollWidth,
            headings: document.querySelectorAll('main h1').length,
            unnamed: [...document.querySelectorAll('button, a[href], input, select, textarea')]
              .filter((node) => visible(node) && node.type !== 'hidden' && !named(node))
              .map((node) => node.outerHTML.slice(0, 120)),
            // Untranslated keys show up as Namespace.key text.
            keys: document.body.innerText.match(/\bLite[A-Za-z]*\.[a-z][A-Za-z.]+/g) ?? [],
          };
        });
        if (found.width !== width) problems.push(label + ' scrolls to ' + found.width);
        if (found.headings !== 1) problems.push(label + ' has ' + found.headings + ' headings');
        if (found.unnamed.length) problems.push(label + ' unnamed ' + found.unnamed.join(' '));
        if (found.keys.length) problems.push(label + ' keys ' + found.keys.join(' '));
        if (locale === 'ru' && colorScheme === 'light' && [375, 1440].includes(width))
          await shot(view.page, [path.replace('/', '-'), width].join('-'));
      }
      await view.context.close();
    }
  }
}
assert.deepEqual(problems, []);
console.log('PASS 12 Lite pages x 5 widths x 3 languages x 2 themes: layout, names, texts');

// Keyboard only: skip link, open the expense form, save, and return.
const keys = await open();
await go(keys.page, '/en/dashboard');
await keys.page.keyboard.press('Tab');
assert.equal(await keys.page.locator(':focus').getAttribute('href'), '#main-content');
await keys.page.getByRole('button', { name: 'Record an expense' }).focus();
await keys.page.keyboard.press('Enter');
await keys.page.keyboard.type('5');
await keys.page.keyboard.press('Enter');
await keys.page.getByRole('heading', { name: 'Expense recorded' }).waitFor();
await keys.page.keyboard.press('Escape');
await keys.page.getByRole('dialog').waitFor({ state: 'detached' });
// Radix restores focus after the dialog has been removed.
await keys.page.waitForFunction(
  () => document.activeElement?.textContent?.trim() === 'Record an expense',
);
console.log('PASS keyboard path: skip link, form, save, focus return');

// Data survives reload and a second tab, and a second tab sees new records.
const saved = await finance(keys.page);
await keys.page.reload();
await keys.page.locator('main h1').waitFor();
assert.deepEqual(await finance(keys.page), saved);
const second = await keys.context.newPage();
watch(second);
await go(second, '/en/transactions');
const fresh = second.locator('main li button').filter({ hasText: /[^\d,]9\.00/ });
assert.equal(await fresh.count(), 0);
await keys.page.getByRole('button', { name: 'Record income' }).click();
await keys.page.keyboard.type('9');
await keys.page.keyboard.press('Enter');
await keys.page.getByRole('heading', { name: 'Income recorded' }).waitFor();
await fresh.waitFor();
console.log('PASS records survive a reload and reach a second tab');

// Switching modes back and forth changes no business data.
await keys.page.keyboard.press('Escape');
const before = await finance(keys.page);
for (const mode of ['Pro', 'Lite', 'Pro', 'Lite']) await setMode(keys.page, mode);
assert.deepEqual(await finance(keys.page), before);
console.log('PASS switching modes leaves business data untouched');

// Damaged storage is never overwritten.
const damaged = '{"version":1,"accounts":[';
await keys.page.evaluate(
  ([name, value]) => localStorage.setItem(name, value),
  [key('finance'), damaged],
);
await keys.page.reload();
await keys.page.locator('main h1').waitFor();
await keys.page.getByRole('button', { name: 'Record an expense' }).click();
await keys.page.keyboard.type('1');
await keys.page.keyboard.press('Enter');
await keys.page.getByRole('dialog').getByRole('alert').waitFor();
assert.equal(
  await keys.page.evaluate((name) => localStorage.getItem(name), key('finance')),
  damaged,
);
console.log('PASS damaged browser data is reported and left as it was');
await keys.context.close();

// Pro and Lite agree on money owed and account totals for the same seeded data.
const agree = await open();
await go(agree.page, '/en/dashboard');
const owedLite = await agree.page.getByRole('region', { name: 'To pay' }).locator('p').first();
const toPay = await owedLite.innerText();
await go(agree.page, '/en/invoices');
assert.ok((await agree.page.locator('main').innerText()).includes(toPay), 'invoices page total');
await setMode(agree.page, 'Pro');
await go(agree.page, '/en/dashboard');
assert.ok((await agree.page.locator('main').innerText()).includes(toPay), 'Pro payable total');
console.log('PASS the unpaid total is the same on Lite home, Lite invoices and Pro');
await agree.context.close();

await browser.close();
assert.deepEqual(failures, []);
console.log('PASS no console warnings or page errors');
