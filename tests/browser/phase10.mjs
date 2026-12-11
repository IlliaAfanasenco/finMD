import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const playwright = await import(process.env.FINMD_PLAYWRIGHT ?? 'playwright');
const engine = process.env.FINMD_ENGINE ?? 'chromium';
const base = process.env.FINMD_URL ?? 'http://127.0.0.1:32111';
const screenshots = process.env.FINMD_EVIDENCE;
const browser = await playwright[engine].launch({
  executablePath: process.env.FINMD_EXECUTABLE,
  timeout: 15_000,
});
const wide = { width: 1440, height: 900 };
const widths = [320, 375, 390, 430, 768, 1024, 1440, 1920];
const routes = [
  'dashboard',
  'access',
  'assistant',
  'audit-log',
  'banking',
  'calendar',
  'companies',
  'counterparties',
  'counterparties/missing',
  'design-system',
  'documents',
  'documents/missing',
  'employees',
  'expenses',
  'finance',
  'financial-categories',
  'income',
  'invoices',
  'notifications',
  'platform-admin',
  'profile',
  'profile/account',
  'profile/security',
  'regulatory-library',
  'regulatory-library/templates',
  'reports',
  'roles',
  'settings',
  'support',
  'tasks',
  'transactions',
  'users',
  ...[
    '',
    '/chart',
    '/journal',
    '/ledger',
    '/trial-balance',
    '/periods',
    '/opening-balances',
    '/reconciliation',
    '/assets',
    '/balance-sheet',
    '/profit-and-loss',
    '/closing',
  ].map((suffix) => 'accounting' + suffix),
  ...[
    '',
    '/profile',
    '/regimes',
    '/obligations',
    '/catalog',
    '/calendar',
    '/builder',
    '/drafts',
    '/review',
    '/submission',
    '/archive',
    '/history',
  ].map((suffix) => 'taxes' + suffix),
];
const locales = ['en', 'ro', 'ru'];
const key = (name) => 'business-os:v1:' + name;
const failures = [];
let renders = 0;

async function navigate(page, path) {
  page.setDefaultTimeout(7_500);
  page.setDefaultNavigationTimeout(15_000);
  if (engine !== 'chromium' && page.url().startsWith(base))
    await page.waitForLoadState('networkidle');
  const response = await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, path);
  await page.getByRole('banner').waitFor();
  await page.locator('main :is(h1, h2, [role=alert])').first().waitFor();
  assert.ok(await page.title(), path + ' title');
  if (engine !== 'chromium') await page.waitForLoadState('networkidle');
}

async function screen(page, name) {
  if (!screenshots) return;
  await mkdir(screenshots, { recursive: true });
  await page.screenshot({
    path: join(screenshots, engine + '-' + name + '.png'),
    animations: 'disabled',
  });
}

function track(page, label) {
  page.on('pageerror', (error) => failures.push({ label, path: page.url(), error: error.message }));
  page.on('console', (message) => {
    if (
      engine === 'webkit' &&
      message.text() === 'Viewport argument key "interactive-widget" not recognized and ignored.'
    )
      return;
    if (message.type() === 'warning' || message.type() === 'error')
      failures.push({ label, path: page.url(), error: message.text() });
  });
}

async function upload(page, registration, button = 'Upload documents') {
  const submit = page.getByRole('button', { name: button, exact: true });
  await submit.click();
  const dialog = page.getByRole('dialog');
  if (registration) await dialog.getByRole('combobox').selectOption(registration);
  await dialog.getByRole('button', { name: 'Load a Mock OCR sample' }).click();
  const uploaded = dialog.getByRole('link', { name: 'Open document for review' });
  try {
    await uploaded.waitFor();
  } catch (error) {
    throw new Error(
      'Upload did not complete: ' + (await dialog.innerText()).replaceAll('\n', ' '),
      { cause: error },
    );
  }
  await screen(page, registration ? 'upload-' + registration : 'receipt-upload');
  await dialog.getByRole('button', { name: 'Close menu' }).click();
}

function syntheticPdf() {
  const commands = '0.1 0.3 0.8 rg 40 95 120 25 re f\n';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >>',
    '<< /Length ' + commands.length + ' >>\nstream\n' + commands + 'endstream',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  for (const [index, object] of objects.entries()) {
    offsets.push(pdf.length);
    pdf += index + 1 + ' 0 obj\n' + object + '\nendobj\n';
  }
  const xref = pdf.length;
  pdf += 'xref\n0 5\n0000000000 65535 f \n';
  for (const offset of offsets) pdf += String(offset).padStart(10, '0') + ' 00000 n \n';
  return Buffer.from(pdf + 'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
}

async function interaction() {
  const context = await browser.newContext({
    viewport: wide,
    acceptDownloads: true,
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  track(page, 'interaction');
  await navigate(page, '/en/dashboard');
  await screen(page, 'dashboard');
  if (engine === 'webkit') await page.locator('a[href="#main-content"]').focus();
  else await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus').getAttribute('href'), '#main-content');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator(':focus').getAttribute('id'), 'main-content');
  await page.keyboard.press('Control+k');
  const search = page.getByRole('combobox', { name: 'Global search' });
  await search.fill('transactions');
  await page.getByRole('option', { name: 'All transactions', exact: true }).waitFor();
  await search.press('ArrowDown');
  await search.press('Enter');
  await page.waitForURL('**/en/transactions');
  await page.locator('main h1').waitFor();
  await screen(page, 'transactions');

  await page.getByRole('button', { name: /^(IS )?IT Studio$/ }).click();
  await page.getByRole('button', { name: /Beauty Studio/ }).click();
  await page.getByRole('button', { name: /^(BS )?Beauty Studio$/ }).waitFor();
  await navigate(page, '/en/documents');
  await screen(page, 'documents');
  await upload(page);
  await page.getByRole('link', { name: 'demo-receipt-MDL.csv' }).click();
  const waitDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const download = await waitDownload;
  assert.equal(download.suggestedFilename(), 'demo-receipt-MDL.csv');
  assert.equal(
    await readFile(await download.path(), 'utf8'),
    'Business OS DEMO,DEMO-MDL-001,2026-01-15,125.40,MDL\n',
  );
  await screen(page, 'document-review');
  await navigate(page, '/en/documents');
  await page.getByRole('button', { name: 'Upload documents', exact: true }).click();
  const pdfDialog = page.getByRole('dialog');
  await pdfDialog.locator('input[type=file]').first().setInputFiles({
    name: 'phase-10-preview.pdf',
    mimeType: 'application/pdf',
    buffer: syntheticPdf(),
  });
  await pdfDialog.getByRole('link', { name: 'Open document for review' }).click();
  const canvas = page.getByRole('img', { name: 'Page 1 of 1' });
  await canvas.waitFor();
  await page.waitForFunction(() => {
    const canvas = document.querySelector('main canvas');
    return (
      canvas instanceof HTMLCanvasElement &&
      (canvas.getContext('2d')?.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[2] ??
        0) > 160
    );
  });
  await screen(page, 'pdf-preview');

  await page.getByRole('button', { name: /^(BS )?Beauty Studio$/ }).click();
  await page.getByRole('button', { name: /IT Studio/ }).click();
  await navigate(page, '/en/documents');
  await upload(page, 'it-studio-pmr');
  await page.getByRole('button', { name: 'Upload documents', exact: true }).click();
  const duplicate = page.getByRole('dialog');
  await duplicate.getByRole('combobox').selectOption('it-studio-pmr');
  await duplicate.getByRole('button', { name: 'Load a Mock OCR sample' }).click();
  await duplicate.getByRole('link', { name: 'Open existing document' }).waitFor();
  await duplicate.getByRole('button', { name: 'Close menu' }).click();
  await upload(page, 'it-studio-moldova');
  await navigate(page, '/en/accounting/journal');
  await screen(page, 'accounting');
  await navigate(page, '/en/taxes/builder');
  await screen(page, 'reporting');

  const tab = await context.newPage();
  await navigate(tab, '/en/finance');
  await navigate(page, '/en/access');
  await page.getByRole('combobox', { name: 'Demo Role Switcher' }).selectOption('employee');
  await page.waitForURL('**/en/dashboard');
  await tab.getByRole('heading', { name: 'Access denied' }).waitFor();
  await page.setViewportSize({ width: 320, height: 800 });
  await screen(page, 'employee-mobile');
  await page.getByRole('button', { name: 'Add a receipt' }).click();
  const receipt = page.getByRole('dialog');
  const bytes = Buffer.from('synthetic,phase-10,0.01');
  await receipt.locator('input[type=file]').first().setInputFiles({
    name: 'phase-10-mobile-receipt.csv',
    mimeType: 'text/csv',
    buffer: bytes,
  });
  await receipt.getByRole('link', { name: 'Open document for review' }).waitFor();
  await screen(page, 'employee-mobile-receipt');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  if (engine !== 'chromium') await page.waitForLoadState('networkidle');
  await context.close();
}

async function matrix() {
  const configurations =
    process.env.FINMD_MATRIX === 'full'
      ? widths.map((width, index) => ({
          width,
          locale: locales[index % locales.length],
          dark: index % 2 === 0,
        }))
      : [
          { width: 390, locale: 'ro', dark: true },
          { width: 1440, locale: 'en', dark: false },
        ];
  const activeRoutes =
    process.env.FINMD_MATRIX === 'full'
      ? routes
      : ['dashboard', 'transactions', 'documents', 'accounting/journal', 'taxes/builder', 'access'];
  let cursor = 0;
  async function worker() {
    for (let index = cursor++; index < configurations.length; index = cursor++) {
      const { locale, width, dark } = configurations[index];
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        colorScheme: dark ? 'dark' : 'light',
        reducedMotion: 'reduce',
      });
      const page = await context.newPage();
      track(page, 'matrix');
      for (const route of activeRoutes) {
        try {
          await navigate(page, '/' + locale + '/' + route);
          const layout = await page.evaluate(() => ({
            inner: innerWidth,
            scroll: document.documentElement.scrollWidth,
            lang: document.documentElement.lang,
          }));
          if (layout.scroll > layout.inner + 1 || layout.lang !== locale)
            failures.push({ route, locale, width, dark, ...layout });
          renders++;
        } catch (error) {
          failures.push({ route, locale, width, error: error.message });
        }
      }
      await context.close();
      console.error(JSON.stringify({ locale, width, dark, routes: activeRoutes.length }));
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
}

async function storageFailures() {
  for (const scenario of ['unavailable', 'quota']) {
    const page = await browser.newPage({ viewport: wide });
    try {
      await page.addInitScript((scenario) => {
        if (scenario === 'unavailable') {
          Object.defineProperty(globalThis, 'indexedDB', {
            get() {
              throw new Error('Unavailable for QA');
            },
          });
          return;
        }
        const add = IDBObjectStore.prototype.add;
        IDBObjectStore.prototype.add = function (value, key) {
          if (this.name === 'originals')
            throw new DOMException('Simulated quota', 'QuotaExceededError');
          return add.call(this, value, key);
        };
      }, scenario);
      await navigate(page, '/en/documents');
      const message = 'Document storage is unavailable. Check your browser storage and retry.';
      if (scenario === 'unavailable') {
        await page.getByText(message, { exact: true }).first().waitFor();
      } else {
        await page.getByRole('button', { name: 'Upload documents', exact: true }).click();
        const dialog = page.getByRole('dialog');
        await dialog.getByRole('button', { name: 'Load a Mock OCR sample' }).click();
        await dialog.getByText(message, { exact: true }).waitFor();
        const count = await page.evaluate(
          () =>
            new Promise((resolve, reject) => {
              const db = indexedDB.open('business-os-documents', 1);
              db.onerror = reject;
              db.onsuccess = () => {
                const query = db.result.transaction('documents').objectStore('documents').count();
                query.onsuccess = () => {
                  resolve(query.result);
                  db.result.close();
                };
                query.onerror = reject;
              };
            }),
        );
        assert.equal(count, 0, 'quota error must not persist document metadata without original');
      }
    } catch (error) {
      failures.push({ scenario, error: error.message });
    } finally {
      await page.close();
    }
  }
}

async function tableScale() {
  for (const count of [1000, 10000]) {
    const page = await browser.newPage({ viewport: wide });
    try {
      await page.addInitScript(
        ({ count, storageKey }) => {
          const transactions = Array.from({ length: count }, (_, index) => ({
            id: 'scale-' + index,
            number: 'SYN-' + index,
            description: 'Synthetic transaction ' + index,
            companyId: 'it-studio',
            registrationId: 'it-studio-pmr',
            date: '2026-01-15',
            type: 'income',
            status: 'posted',
            direction: 'income',
            amount: index + 1 + '.01',
            currency: 'PRB',
            accountId: 'bank',
            documentIds: [],
            comment: '',
            purpose: '',
          }));
          localStorage.setItem(
            storageKey,
            JSON.stringify({
              version: 1,
              resetLegacyCompanies: ['it-studio'],
              registrations: [],
              accounts: [],
              parties: [],
              categories: [],
              transactions,
              invoices: [],
              payments: [],
              audit: [],
            }),
          );
        },
        { count, storageKey: key('finance') },
      );
      const opened = performance.now();
      await navigate(page, '/en/transactions');
      const table = page.locator('main table');
      await table.locator('tbody tr').first().waitFor();
      const mounted = performance.now() - opened;
      assert.equal(await table.locator('tbody tr').count(), 10);
      const search = page.getByRole('searchbox', { name: 'Search', exact: true });
      await search.fill('Synthetic transaction');
      await page.getByText('Page 1 of ' + (count / 10).toLocaleString('en')).waitFor();
      await page.getByRole('button', { name: 'Next page' }).click();
      await page.getByText('Page 2 of ' + (count / 10).toLocaleString('en')).waitFor();
      const filtering = performance.now();
      await search.fill('Synthetic transaction ' + (count - 1));
      await table.getByText('Synthetic transaction ' + (count - 1), { exact: true }).waitFor();
      assert.equal(await table.locator('tbody tr').count(), 1);
      const filtered = performance.now() - filtering;
      await search.fill('Synthetic transaction');
      await page.getByText('Page 1 of ' + (count / 10).toLocaleString('en')).waitFor();
      const header = table.getByRole('columnheader', { name: 'Amount', exact: true });
      const amount = header.getByRole('button', { name: 'Amount', exact: true });
      const directions = [];
      for (let toggle = 0; toggle < 2; toggle++) {
        await amount.click();
        const direction = await header.getAttribute('aria-sort');
        directions.push(direction);
        const first = direction === 'ascending' ? 0 : count - 1;
        await table
          .locator('tbody tr')
          .first()
          .getByText('Synthetic transaction ' + first, { exact: true })
          .waitFor();
      }
      assert.deepEqual(directions.sort(), ['ascending', 'descending']);
      console.log(
        JSON.stringify({ count, mountedMs: Math.round(mounted), filterMs: Math.round(filtered) }),
      );
    } catch (error) {
      failures.push({ count, error: error.message });
    } finally {
      await page.close();
    }
  }
}

async function profiles() {
  const expectAccess = {
    owner: true,
    entrepreneur: true,
    companyAdmin: true,
    accountant: true,
    externalAccountant: true,
    employee: false,
    auditor: true,
    platformAdmin: false,
  };
  for (const [actor, allowed] of Object.entries(expectAccess)) {
    const page = await browser.newPage({ viewport: wide });
    await page.addInitScript(({ key, actor }) => localStorage.setItem(key, JSON.stringify(actor)), {
      key: key('demo-actor'),
      actor,
    });
    try {
      await navigate(page, '/en/finance');
      assert.equal(
        await page.getByRole('heading', { name: 'Access denied' }).isVisible(),
        !allowed,
        actor,
      );
      if (actor === 'owner') {
        const missing = await page.request.get(base + '/regulatory-original/missing');
        assert.equal(missing.status(), 404);
      }
    } catch (error) {
      failures.push({ actor, error: error.message });
    } finally {
      await page.close();
    }
  }
}

try {
  if (process.env.FINMD_MODE === 'matrix') {
    await matrix();
  } else if (process.env.FINMD_MODE === 'scale') {
    await tableScale();
  } else {
    await profiles();
    await storageFailures();
    try {
      await interaction();
    } catch (error) {
      failures.push({ interaction: error.message });
    }
  }
  console.log(JSON.stringify({ engine, renders, failures }, null, 2));
  if (failures.length) process.exitCode = 1;
} finally {
  await browser.close();
}
