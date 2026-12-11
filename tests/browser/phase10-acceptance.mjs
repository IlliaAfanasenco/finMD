import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import en from '../../messages/en.json' with { type: 'json' };

const playwright = await import(process.env.FINMD_PLAYWRIGHT ?? 'playwright');
const engine = process.env.FINMD_ENGINE ?? 'chromium';
const base = process.env.FINMD_URL ?? 'http://127.0.0.1:32115';
const browser = await playwright[engine].launch({ executablePath: process.env.FINMD_EXECUTABLE });
const [A, C, D, F, R] = [en.Accounting, en.Companies, en.Documents, en.Finance, en.Reporting];
const root = '/en/';
const close = en.Shell.close;
const date = '2026-02-10';
const periodStart = '2026-02-01';
const periodEnd = '2026-02-28';
const evidence = process.env.FINMD_EVIDENCE;
const failures = [];
const checks = [];
const observations = [];

function button(parent, name) {
  return parent.getByRole('button', { name, exact: true });
}
function field(parent, name) {
  return parent.locator('[name="' + name + '"]');
}
function find(parent, value) {
  return parent.getByText(value, { exact: true });
}
function link(parent, name) {
  return parent.getByRole('link', { name, exact: true });
}
function tableRow(page, text) {
  return page.getByRole('row').filter({ hasText: text });
}
async function go(page, path) {
  if (engine !== 'chromium' && page.url().startsWith(base))
    await page.waitForLoadState('networkidle');
  const response = await page.goto(base + root + path, { waitUntil: 'domcontentloaded' });
  assert.ok(
    response && [200, 304].includes(response.status()),
    'Unexpected HTTP status for ' + path,
  );
  await page.getByRole('banner').waitFor();
  await page.locator('main :is(h1,h2,[role=alert])').first().waitFor();
  if (engine !== 'chromium') await page.waitForLoadState('networkidle');
}
function route(section, registration) {
  return section + '?registration=' + encodeURIComponent(registration);
}
async function download(page, parent, label) {
  const started = page.waitForEvent('download');
  await button(parent, label).click();
  const file = await started;
  return { name: file.suggestedFilename(), contents: await readFile(await file.path(), 'utf8') };
}
async function capture(page, label) {
  if (!evidence) return;
  await mkdir(evidence, { recursive: true });
  await page.screenshot({
    path: join(evidence, engine + '-' + label + '.png'),
    animations: 'disabled',
  });
}
function track(page, errors) {
  page.on('pageerror', (error) => {
    const message = error.message;
    if (
      engine === 'webkit' &&
      message.startsWith('/' + new URL(base).host + '/') &&
      message.includes('_rsc=') &&
      message.endsWith(' due to access control checks.')
    ) {
      observations.push({ path: page.url(), message });
      return;
    }
    errors.push(message);
  });
  page.on('response', (response) => {
    if (response.status() >= 500) errors.push(response.status() + ' ' + response.url());
  });
}

async function accountingFlow(jurisdiction) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 980 },
    acceptDownloads: true,
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  const errors = [];
  track(page, errors);
  page.setDefaultTimeout(9500);
  let stage = 'company and registration';
  const currency = jurisdiction === 'pmr' ? 'PRB' : 'MDL';
  const company = 'Acceptance ' + currency;
  const party = 'Synthetic client ' + currency;
  const account = 'Synthetic bank ' + currency;
  const invoice = 'DEMO-INV-' + currency;
  const payment = 'DEMO-PAY-' + currency;
  const title = 'Synthetic part payment ' + currency;
  const filename = 'receipt-' + currency + '.csv';
  const reportExplanation = 'Synthetic turnover ' + currency;
  const chart = jurisdiction === 'pmr' ? 'DEMO-P' : 'DEMO-M';
  const dialog = page.getByRole('dialog');
  const mark = (value) => {
    checks.push({ jurisdiction, stage });
    stage = value;
  };
  try {
    await go(page, 'companies');
    await button(page, C.add).click();
    await field(dialog, 'name').fill(company);
    await field(dialog, 'jurisdiction').selectOption(jurisdiction);
    await button(dialog, C.add).click();
    await button(page.getByRole('banner'), company).waitFor();
    await go(page, 'banking');
    await button(page, F.newAccount).click();
    const registration = await field(dialog, 'registrationId')
      .locator('option')
      .evaluateAll(
        (options, suffix) => options.find((option) => option.value.endsWith('-' + suffix))?.value,
        jurisdiction,
      );
    assert.ok(registration);
    await field(dialog, 'registrationId').selectOption(registration);
    await field(dialog, 'name').fill(account);
    await field(dialog, 'currency').selectOption(currency);
    await field(dialog, 'openingDate').fill(periodStart);
    await button(dialog, F.save).click();
    await find(page, account).first().waitFor();

    mark('counterparty');
    await go(page, 'counterparties');
    await button(page, F.newCounterparty).click();
    await field(dialog, 'registrationId').selectOption(registration);
    await field(dialog, 'jurisdiction').selectOption(jurisdiction);
    await field(dialog, 'name').fill(party);
    await button(dialog, F.save).click();
    await link(page, new RegExp(party)).waitFor();

    mark('commercial invoice');
    await go(page, 'invoices');
    await button(page, F.newInvoice).click();
    await field(dialog, 'registration').selectOption(registration);
    await field(dialog, 'currency').selectOption(currency);
    await field(dialog, 'direction').selectOption('outgoing');
    await field(dialog, 'party').selectOption({ label: party });
    await field(dialog, 'date').fill(date);
    await field(dialog, 'due').fill('2099-12-31');
    await field(dialog, 'number').fill(invoice);
    await field(dialog, 'description-0').fill('Synthetic service');
    await field(dialog, 'price-0').fill('100.00');
    await button(dialog, F.issue).click();

    mark('partial payment');
    await button(dialog, F.addPayment).click();
    await field(dialog, 'date').fill(date);
    await field(dialog, 'number').fill(payment);
    await field(dialog, 'description').fill(title);
    await field(dialog, 'amount').fill('40.00');
    await button(dialog, F.confirm).click();
    await find(dialog, F.partial).waitFor();
    assert.match(await dialog.innerText(), /60\.00/);
    const transactionHref = await dialog
      .getByRole('link', { name: new RegExp(payment) })
      .getAttribute('href');
    assert.match(transactionHref, /record=/);
    const transactionId = new URL(transactionHref, base).searchParams.get('record');
    assert.ok(transactionId);
    await button(dialog, close).click();

    mark('document upload');
    await go(page, 'documents');
    await button(page, D.upload).click();
    await dialog.getByRole('combobox').selectOption(registration);
    await dialog
      .locator('input[type=file]')
      .first()
      .setInputFiles({
        name: filename,
        mimeType: 'text/csv',
        buffer: Buffer.from('synthetic,partial payment,40.00,' + currency + '\n'),
      });
    await link(dialog, D.openDocument).click();
    await page.waitForURL(/\/en\/documents\//);
    const documentPath = new URL(page.url()).pathname.slice(root.length);
    const documentId = documentPath.split('/').at(-1);

    mark('document review');
    await field(page, 'date').fill(date);
    await field(page, 'amount').fill('40.00');
    await field(page, 'currency').selectOption(currency);
    await button(page, D.confirm).click();
    await find(page, D.processed).first().waitFor();

    mark('link to transaction');
    const transactionSelect = page.getByRole('combobox', {
      name: D.chooseTransaction,
      exact: true,
    });
    await transactionSelect.selectOption(transactionId);
    await button(transactionSelect.locator('xpath=ancestor::form'), D.link).click();
    await link(page, payment).waitFor();

    mark('period and draft journal entry');
    await go(page, route('accounting/periods', registration));
    const registrationSelector = page.getByRole('combobox', { name: A.registration, exact: true });
    assert.equal(await registrationSelector.inputValue(), registration);
    await field(page, 'start').fill(periodStart);
    await field(page, 'end').fill(periodEnd);
    await button(page, A.createPeriod).click();
    await tableRow(page, periodStart).waitFor();
    await go(page, route('accounting/journal', registration));
    await button(tableRow(page, payment), A.newDraft).click();
    const entry = page.locator('main form').filter({ has: button(page, A.saveDraft) });
    await entry
      .getByRole('combobox', { name: A.rowAccount.replace('{index}', '1'), exact: true })
      .selectOption(chart + '-A-CASH');
    await entry
      .getByRole('combobox', { name: A.rowAccount.replace('{index}', '2'), exact: true })
      .selectOption(chart + '-R');
    await entry
      .getByRole('textbox', { name: A.rowAmount.replace('{index}', '1'), exact: true })
      .fill('40.00');
    await entry
      .getByRole('textbox', { name: A.rowAmount.replace('{index}', '2'), exact: true })
      .fill('40.00');
    await button(entry, A.saveDraft).click();
    const postingRow = page.getByRole('row').filter({ has: button(page, title) });
    await button(postingRow, title).click();

    mark('journal confirmation');
    await button(page, A.checkEntry).click();
    await button(page, A.postEntry).click();
    await find(postingRow, A.entryStatuses.posted).waitFor();

    mark('general ledger');
    await go(page, route('accounting/ledger', registration));
    await page
      .getByRole('combobox', { name: A.account, exact: true })
      .selectOption(chart + '-A-CASH');
    await tableRow(page, title).waitFor();
    assert.match(await tableRow(page, title).innerText(), /40\.00/);

    mark('trial balance');
    await go(page, route('accounting/trial-balance', registration));
    const cash = tableRow(page, chart + '-A-CASH');
    await cash.waitFor();
    assert.match(await cash.innerText(), /40\.00/);

    mark('reconciliation');
    await go(page, route('accounting/reconciliation', registration));
    await button(tableRow(page, payment), A.reconcile).click();
    const reconcile = page.locator('main form').filter({ has: field(page, 'note') });
    await field(reconcile, 'status').selectOption('matched');
    await field(reconcile, 'entry').selectOption({ label: date + ' · ' + title });
    await field(reconcile, 'document').selectOption(documentId);
    await field(reconcile, 'note').fill('Synthetic bank statement and source receipt');
    await button(reconcile, A.save).click();
    await find(tableRow(page, payment), A.reconciliation.matched).waitFor();

    mark('period closing');
    await go(page, route('accounting/closing', registration));
    await button(page, A.beginReview).click();
    for (const name of [A.checks.balancesReviewed, A.checks.questionsReviewed]) {
      const checkbox = page.getByRole('checkbox', { name, exact: true });
      await checkbox.click();
      await checkbox.and(page.locator(':checked')).waitFor();
    }
    await button(page, A.markReady).click();
    await button(page, A.closePeriod).click();
    await find(page, A.periodStatuses.closed).first().waitFor();
    await capture(page, currency + '-closed');

    mark('demo report');
    await go(page, route('taxes/builder', registration));
    await button(page, R.autofill).click();
    await page.locator('#report-field-explanation').fill(reportExplanation);
    assert.equal(await page.locator('#report-field-debit').inputValue(), '40.00');
    assert.equal(await page.locator('#report-field-credit').inputValue(), '40.00');
    await button(page, R.saveDraft).click();

    mark('validation and internal approval');
    await button(page, R.validate).click();
    await button(page, R.requestReview).click();
    await button(page, R.approve).click();

    mark('CSV and JSON export');
    for (const format of ['CSV', 'JSON']) {
      const file = await download(page, page, R.exportFormat.replace('{format}', format));
      assert.ok(file.name.endsWith('.' + format.toLowerCase()));
      assert.match(file.contents, /DEMO — NOT FOR OFFICIAL SUBMISSION/);
      assert.match(file.contents, /40\.00/);
      if (format === 'JSON') {
        const { context: reportContext, snapshot } = JSON.parse(file.contents);
        assert.equal(reportContext.registrationId, registration);
        assert.equal(reportContext.jurisdiction, jurisdiction);
        assert.equal(reportContext.currency, currency);
        assert.equal(snapshot.values.debit, '40.00');
        assert.equal(snapshot.values.credit, '40.00');
      } else {
        for (const value of [registration, jurisdiction, currency])
          assert.ok(file.contents.includes(value));
      }
    }
    const history = page
      .locator('section, article, div')
      .filter({
        has: page.getByRole('heading', { name: R.sections.history, exact: true }),
      })
      .filter({ has: find(page, R.status.internallyApproved) });
    await history
      .last()
      .getByRole('listitem')
      .filter({ hasText: R.status.exported })
      .filter({ hasText: 'CSV' })
      .waitFor();
    await history
      .last()
      .getByRole('listitem')
      .filter({ hasText: R.status.exported })
      .filter({ hasText: 'JSON' })
      .waitFor();
    await capture(page, currency + '-report');

    mark('archive and history');
    await button(page, R.archiveReport).click();
    await find(page, R.status.archived).filter({ visible: true }).first().waitFor();
    assert.equal(await button(page, R.saveVersion).count(), 0);
    await go(page, route('taxes/archive', registration));
    await find(page, R.demoTitle).first().waitFor();
    const archivedReport = page.getByRole('listitem').filter({ has: link(page, R.demoTitle) });
    await find(archivedReport, R.status.archived).waitFor();
    await capture(page, currency + '-archive');
    await go(page, documentPath);
    await button(page, D.archive).click();
    await button(page, D.restore).waitFor();
    await find(page, D.activity.archived).first().waitFor();
    await go(page, route('taxes/submission', registration));
    await find(page, R.integrationUnavailable).waitFor();

    mark('role restrictions');
    await go(page, 'dashboard');
    const roles = page.getByRole('combobox', { name: en.Access.switcher, exact: true });
    for (const actor of ['employee', 'platformAdmin']) {
      await roles.selectOption(actor);
      const title = actor === 'employee' ? en.Access.role.employee : en.Access.platformTitle;
      await page.getByRole('heading', { name: title, exact: true }).waitFor();
      const deniedTab = await context.newPage();
      track(deniedTab, errors);
      try {
        await go(deniedTab, 'transactions?record=' + encodeURIComponent(transactionId));
        await deniedTab.getByRole('heading', { name: en.Access.denied }).waitFor();
      } finally {
        await deniedTab.close();
      }
    }
    assert.deepEqual(errors, []);
    mark('complete');
  } catch (error) {
    await capture(page, currency + '-failure');
    failures.push({ jurisdiction, stage, error: error.message, path: page.url() });
  } finally {
    await context.close();
  }
}

const transferId = 'synthetic-interregistration-transfer';
const pmrId = 'it-studio-pmr';
const mdId = 'it-studio-moldova';
const prefix = 'business-os:v1:';

function transferFixture(registrations) {
  const companyId = 'it-studio';
  const date = new Date().toISOString().slice(0, 10);
  const scope = [
    {
      side: 'PMR',
      registrationId: pmrId,
      jurisdiction: 'pmr',
      currency: 'PRB',
      accountId: 'acceptance-pmr-bank',
    },
    {
      side: 'MOLDOVA',
      registrationId: mdId,
      jurisdiction: 'moldova',
      currency: 'MDL',
      accountId: 'acceptance-md-bank',
    },
  ];
  const accounts = scope.map(({ side, registrationId, currency, accountId }) => ({
    id: accountId,
    companyId,
    registrationId,
    currency,
    name: side + ' confidential bank',
    type: 'bank',
    bank: '',
    maskedNumber: '',
    openingAmount: '100.00',
    openingDate: date,
    note: '',
    archived: false,
  }));
  const parties = scope.map(({ side, registrationId, jurisdiction }) => ({
    id: 'acceptance-party-' + side,
    companyId,
    registrationId,
    jurisdiction,
    name: side + ' confidential client',
    role: 'customer',
    type: 'organization',
    registration: '',
    taxId: '',
    address: '',
    email: '',
    phone: '',
    contact: '',
    bankDetails: '',
    note: '',
    archived: false,
    documentIds: [],
  }));
  const documents = scope.map(({ side, registrationId, jurisdiction }) => ({
    id: 'acceptance-document-' + side,
    companyId,
    registrationId,
    jurisdiction,
    ownerId: 'owner',
    metadata: {
      title: side + ' confidential receipt',
      category: 'receipt',
      folder: '',
      tags: [],
      number: '',
      date,
      partyId: '',
      amount: '',
      currency: '',
      comments: '',
    },
    uploadedAt: new Date().toISOString(),
    status: 'processed',
    processing: 'manual',
    favorite: false,
    archived: false,
    versions: [],
    activity: [
      { id: 'event-' + side, type: 'confirmed', at: new Date().toISOString(), actor: 'owner' },
    ],
  }));
  const finance = {
    version: 1,
    resetLegacyCompanies: [],
    registrations: [],
    categories: [],
    audit: [],
    invoices: [],
    payments: [],
    accounts,
    parties,
    transactions: [
      {
        id: transferId,
        companyId,
        registrationId: pmrId,
        currency: 'PRB',
        accountId: accounts[0].id,
        number: 'PRIVATE-TRANSFER-NUMBER',
        description: 'Private transfer title',
        status: 'posted',
        date,
        type: 'transfer',
        direction: 'expense',
        amount: '20.00',
        documentIds: [documents[0].id],
        comment: 'Private transfer memo',
        purpose: 'Private purpose',
        transfer: {
          destinationId: accounts[1].id,
          destinationAmount: '15.00',
          rate: '0.75',
          source: 'Private exchange quote',
        },
      },
    ],
  };
  const access = {
    invitedUsers: [],
    roles: [],
    invitations: [],
    audit: [],
    requests: [],
    disabledModules: [],
    hostedAssignments: [],
    memberships: [
      {
        id: 'transfer-acceptance-owner',
        userId: 'owner',
        companyId,
        status: 'active',
        assignments: registrations.map((registrationId) => ({
          roleId: 'owner',
          extra: [],
          scope: { kind: 'registration', companyId, registrationId },
        })),
      },
    ],
  };
  return { finance, access, documents };
}
async function seedTransfer(context, registrations) {
  await context.addInitScript(
    ({ prefix, sample }) => {
      if (localStorage.getItem(prefix + 'acceptance-transfer-seeded')) return;
      localStorage.setItem(prefix + 'finance', JSON.stringify(sample.finance));
      localStorage.setItem(prefix + 'access', JSON.stringify(sample.access));
      localStorage.setItem(prefix + 'acceptance-transfer-seeded', 'true');
    },
    { prefix, sample: transferFixture(registrations) },
  );
}
async function seedDocuments(page, documents) {
  await page.evaluate(
    (documents) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('business-os-documents', 1);
        open.onerror = () => reject(open.error);
        open.onupgradeneeded = () => {
          open.result.createObjectStore('documents', { keyPath: 'id' });
          open.result.createObjectStore('originals');
        };
        open.onsuccess = () => {
          const session = open.result;
          const tx = session.transaction('documents', 'readwrite');
          tx.oncomplete = () => {
            session.close();
            resolve();
          };
          tx.onerror = () => {
            session.close();
            reject(tx.error);
          };
          for (const doc of documents) tx.objectStore('documents').put(doc);
        };
      }),
    documents,
  );
}

async function transferFlow(mode, registrations) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 980 },
    acceptDownloads: true,
  });
  await seedTransfer(context, registrations);
  const page = await context.newPage();
  const dialog = page.getByRole('dialog');
  const main = page.locator('main');
  const errors = [];
  track(page, errors);
  page.setDefaultTimeout(7500);
  let stage = 'direct transaction URL';
  const transactionalURL = 'transactions?record=' + transferId;
  const absent = async (container, text) =>
    assert.equal(await container.getByText(text, { exact: false }).count(), 0, text);
  try {
    await go(page, transactionalURL);
    if (!registrations.length) {
      await page.getByRole('heading', { name: en.Access.denied }).waitFor();
      assert.equal(await dialog.count(), 0);
      checks.push({ transfer: mode, stage });
      return;
    }
    await seedDocuments(page, transferFixture(registrations).documents);
    if (mode === 'revoked') {
      await button(dialog, F.edit).click();
      await field(dialog, 'description').waitFor();
      assert.equal(await field(dialog, 'description').inputValue(), 'Private transfer title');
      const other = await context.newPage();
      await go(other, 'dashboard');
      await other.evaluate(
        ({ prefix, access }) => localStorage.setItem(prefix + 'access', JSON.stringify(access)),
        {
          prefix,
          access: transferFixture([pmrId]).access,
        },
      );
      await dialog.waitFor({ state: 'hidden' });
      await other.close();
      await absent(main, 'Private transfer title');
      await go(page, transactionalURL);
    }
    if (mode === 'both') {
      await find(dialog, 'Private transfer title').waitFor();
      await find(dialog, 'MOLDOVA confidential bank').waitFor();
      await button(dialog, F.edit).waitFor();
      await button(dialog, F.void).waitFor();
      await button(dialog, close).click();
      await go(page, 'banking');
      await find(main, 'PMR confidential bank').first().waitFor();
      await find(main, 'MOLDOVA confidential bank').first().waitFor();
      assert.match(await main.innerText(), /80\.00/);
      assert.match(await main.innerText(), /115\.00/);
      checks.push({ transfer: mode, stage: 'both sides and exact balances' });
      return;
    }
    const isPmr = mode !== 'moldova';
    const own = isPmr ? 'PMR' : 'MOLDOVA';
    const other = isPmr ? 'MOLDOVA' : 'PMR';
    await find(dialog, F.partialTransfer).waitFor();
    await find(dialog, own + ' confidential bank').waitFor();
    for (const text of [
      'Private transfer',
      'Private exchange quote',
      'PRIVATE-TRANSFER-NUMBER',
      other + ' confidential',
    ])
      await absent(dialog, text);
    for (const action of [F.edit, F.void, F.duplicate, F.confirm])
      assert.equal(await button(dialog, action).count(), 0);
    assert.match(await dialog.innerText(), isPmr ? /-20\.00|−20\.00/ : /15\.00/);

    stage = 'journal and scoped CSV';
    await button(dialog, close).click();
    await page.getByRole('searchbox', { name: F.search, exact: true }).fill(F.partialTransfer);
    const item = tableRow(page, F.partialTransfer);
    await item.getByRole('checkbox').check();
    const exportButton = F.exportSelected.replace(/\{count[^}]*\}/, '1');
    const file = await download(page, page, exportButton);
    assert.match(file.contents, /DEMO — NOT FOR OFFICIAL SUBMISSION/);
    assert.ok(file.contents.includes(own + ' confidential bank'));
    assert.ok(file.contents.includes(isPmr ? '-20.00,"PRB"' : '15.00,"MDL"'));
    assert.doesNotMatch(
      file.contents,
      new RegExp(other + ' confidential|Private transfer|PRIVATE-TRANSFER|Private exchange quote'),
    );

    stage = 'banking and finance overview';
    await go(page, 'banking');
    await find(main, own + ' confidential bank')
      .first()
      .waitFor();
    await absent(main, other + ' confidential bank');
    assert.match(await main.innerText(), isPmr ? /80\.00/ : /115\.00/);
    await go(page, 'finance');
    await button(main, F.partialTransfer).first().waitFor();
    await absent(main, 'Private transfer title');
    await absent(main, other + ' confidential bank');

    stage = 'dashboard';
    await go(page, 'dashboard');
    const movement = tableRow(page, F.partialTransfer);
    await movement.waitFor();
    assert.match(await movement.innerText(), isPmr ? /-20\.00|−20\.00/ : /15\.00/);
    await absent(main, 'Private transfer title');
    await absent(main, other + ' confidential bank');
    assert.equal(await button(main, en.Dashboard.export).isVisible(), false);

    stage = 'global search, notifications, documents and counterparty URLs';
    await go(page, 'transactions');
    await page.keyboard.press('Control+k');
    const search = dialog.getByRole('combobox', { name: en.Search.title, exact: true });
    await search.fill('Private transfer title');
    assert.equal(await dialog.getByRole('option').count(), 0);
    await search.fill(F.partialTransfer);
    await dialog.getByRole('option', { name: F.partialTransfer, exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await go(page, 'notifications');
    await main
      .getByText(own + ' confidential receipt')
      .first()
      .waitFor();
    await absent(main, other + ' confidential receipt');
    await go(page, 'documents/acceptance-document-' + other);
    await page.getByRole('heading', { name: D.errors.missing }).waitFor();
    await go(page, 'counterparties/acceptance-party-' + other);
    await page.getByRole('heading', { name: F.empty }).waitFor();
    assert.deepEqual(errors, []);
    checks.push({ transfer: mode, stage: 'complete' });
  } catch (error) {
    await capture(page, 'transfer-' + mode + '-failure');
    failures.push({ transfer: mode, stage, error: error.message, path: page.url() });
  } finally {
    await context.close();
  }
}

try {
  const jurisdictions = process.env.FINMD_JURISDICTION
    ? [process.env.FINMD_JURISDICTION]
    : ['pmr', 'moldova'];
  if (process.env.FINMD_MODE !== 'transfers')
    for (const jurisdiction of jurisdictions) await accountingFlow(jurisdiction);
  if (!process.env.FINMD_JURISDICTION)
    for (const [mode, registrations] of [
      ['both', [pmrId, mdId]],
      ['pmr', [pmrId]],
      ['moldova', [mdId]],
      ['none', []],
      ['revoked', [pmrId, mdId]],
    ])
      await transferFlow(mode, registrations);
  console.log(JSON.stringify({ engine, checks, failures, observations }, null, 2));
  if (failures.length) process.exitCode = 1;
} finally {
  await browser.close();
}
