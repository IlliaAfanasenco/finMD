// End to end against a local server: real account, company, accounts and journal in PostgreSQL.
// Needs AUTH_ORIGIN = FINMD_URL and the local test mail. Synthetic data only.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import ru from '../../messages/ru.json' with { type: 'json' };

const playwright = await import(process.env.FINMD_PLAYWRIGHT ?? 'playwright');
const base = process.env.FINMD_URL ?? 'http://localhost:3000';
const mailbox = process.env.MAILPIT_ORIGIN ?? 'http://127.0.0.1:8025';
for (const origin of [base, mailbox])
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
const evidence = process.env.FINMD_EVIDENCE;
// With FINMD_RESUME the script signs in again and checks that the saved figures survived.
const resume = process.env.FINMD_RESUME;
const browser = await playwright.chromium.launch({ executablePath: process.env.FINMD_EXECUTABLE });
const errors = [];
let stage = 'start';
const t = ru.ServerApp;
const auth = ru.Authentication;
const lite = ru.LiteOperations;
const figures = (text) => text.replace(/\s/g, '');

async function open(options = {}) {
  // The test helpers evaluate functions in the page, which the page's CSP forbids. Its own policy
  // is checked separately by checkPolicy.
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    bypassCSP: true,
    ...options,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // Expected refusals are asserted through the API, their console lines are not failures.
    if (message.type() === 'error' && !/status of (400|401|403|404|409|422)/.test(message.text()))
      errors.push(message.text());
  });
  return { context, page };
}
// With FINMD_AXE (path to axe.min.js) every checked page must have no serious accessibility problem.
async function accessible(page, name) {
  if (!process.env.FINMD_AXE) return;
  await page.addScriptTag({ path: process.env.FINMD_AXE });
  const found = await page.evaluate(async () => {
    const result = await globalThis.axe.run(document, {
      runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
    });
    return result.violations
      .filter((item) => item.impact === 'serious' || item.impact === 'critical')
      .map(
        (item) =>
          item.id +
          ': ' +
          item.nodes
            .map((node) => node.target.join(' '))
            .slice(0, 3)
            .join(' | '),
      );
  });
  assert.deepEqual(found, [], `accessibility on ${name}`);
}
async function shot(page, name) {
  if (!evidence) return;
  await mkdir(evidence, { recursive: true });
  await page.screenshot({
    fullPage: true,
    path: join(evidence, name + '.png'),
    animations: 'disabled',
  });
}
// Without bypass: the page must hydrate and trigger no CSP violation under its own policy.
async function checkPolicy() {
  const context = await browser.newContext();
  const page = await context.newPage();
  const violations = [];
  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text())) violations.push(message.text());
  });
  const response = await page.goto(base + '/ru/auth/sign-in');
  const policy = response.headers()['content-security-policy'] ?? '';
  assert.match(policy, /script-src 'self' 'nonce-[\w=+/-]+' 'strict-dynamic'/);
  assert.ok(!policy.includes("'unsafe-inline'") || !/script-src[^;]*'unsafe-inline'/.test(policy));
  // Typing works only when React has hydrated, which needs the nonced scripts to run.
  await page.locator('input[name="email"]').fill('probe@example.invalid');
  await page.waitForTimeout(500);
  assert.equal(await page.locator('input[name="email"]').inputValue(), 'probe@example.invalid');
  await context.close();
  assert.deepEqual(violations, []);
}
async function register(page, email, password) {
  await page.goto(base + '/ru/auth/sign-up');
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="name"]').fill('Тестовый предприниматель');
  await page.locator('input[name="password"]').fill(password);
  await page.locator('input[name="confirmation"]').fill(password);
  await page.getByRole('button', { name: auth['sign-up'], exact: true }).click();
  await page.getByText(auth.checkMail, { exact: true }).waitFor();
  let link;
  for (let i = 0; i < 60 && !link; i++) {
    const list = await (
      await fetch(mailbox + '/api/v1/search?query=' + encodeURIComponent('to:' + email))
    ).json();
    const found = list.messages?.[0];
    if (found) {
      const message = await (await fetch(mailbox + '/api/v1/message/' + found.ID)).json();
      link = message.Text.trim().split(/\s+/).at(-1);
    } else await new Promise((done) => setTimeout(done, 150));
  }
  assert.ok(link, 'verification letter');
  await page.goto(link);
  await page.getByRole('button', { name: auth['verify-email'], exact: true }).click();
  await page.getByText(auth.success).waitFor();
}
async function signIn(page, email, password) {
  await page.goto(base + '/ru/auth/sign-in');
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole('button', { name: auth['sign-in'], exact: true }).click();
  await page.waitForURL(base + '/ru/dashboard');
}
const sections = {
  home: 'dashboard',
  operations: 'liteOperations',
  accounts: 'banking',
  counterparties: 'counterparties',
  categories: 'financialCategories',
};
const nav = (page, name) =>
  page
    .getByRole('navigation', { name: t.navigation })
    .getByRole('link', { name: ru.Navigation[sections[name]], exact: true })
    .click();
// A new account starts in Pro, which is still the demo. Lite holds the server data.
async function openLite(page) {
  await page.getByRole('button', { name: ru.AccountShell.openLite }).click();
  await page.getByRole('navigation', { name: t.navigation }).first().waitFor();
}
const main = async (page) => figures(await page.locator('main').innerText());
async function shows(page, text) {
  await page.waitForFunction(
    (value) => document.querySelector('main')?.innerText.replace(/\s/g, '').includes(value),
    figures(text),
  );
}
const dialog = (page) => page.getByRole('dialog');
async function closed(page) {
  await dialog(page).waitFor({ state: 'hidden' });
}
async function record(page, type, amount, description) {
  await page.getByRole('button', { name: t.add[type], exact: true }).click();
  const form = dialog(page);
  await form.locator('input[name="amount"]').fill(amount);
  await form.locator('input[name="description"]').fill(description);
  await form.getByRole('button', { name: lite.submit[type], exact: true }).click();
  await closed(page);
}

try {
  if (resume) {
    stage = 'after restart';
    const saved = JSON.parse(await readFile(resume, 'utf8'));
    const { page } = await open();
    await signIn(page, saved.email, saved.password);
    await page.goto(base + saved.path);
    await shows(page, saved.total);
    await nav(page, 'operations');
    await accessible(page, 'lite page');
    await shows(page, 'Оплата за услуги');
    await shot(page, 'after-restart');
    assert.deepEqual(errors, []);
    console.log('server-workspace resume: PASS');
  } else {
    const email = 'qa-' + randomUUID() + '@example.invalid';
    const password = randomUUID();
    const { context, page } = await open();

    stage = 'content security policy';
    await checkPolicy();

    stage = 'signed out';
    await page.goto(base + '/ru/app');
    await page.waitForURL(base + '/ru/auth/sign-in');
    assert.equal((await context.request.get(base + '/api/access/companies')).status(), 401);

    stage = 'registration';
    await register(page, email, password);
    await signIn(page, email, password);
    await page.goto(base + '/ru/account');
    await page.getByRole('link', { name: t.open }).click();
    await page.waitForURL(base + '/ru/dashboard');
    await openLite(page);

    stage = 'onboarding';
    await page.getByRole('heading', { name: t.onboarding.title }).waitFor();
    await shot(page, 'onboarding');
    await page.locator('input[name="company"]').fill('Тестовая компания');
    await page.getByLabel(ru.Companies.moldova).check();
    await page.getByRole('button', { name: t.onboarding.create }).click();
    await page.getByRole('heading', { name: 'Тестовая компания' }).waitFor();
    await shows(page, t.home.noAccount);
    const registrationBar = page.getByRole('group', { name: t.registration });
    await registrationBar.getByRole('button', { name: /PRB/ }).click();

    stage = 'account';
    await nav(page, 'accounts');
    await page.getByRole('button', { name: t.add.accounts }).click();
    await dialog(page).locator('input[name="name"]').fill('Основной счёт');
    await dialog(page).locator('input[name="openingAmount"]').fill('1000,50');
    await dialog(page).getByRole('button', { name: t.actions.save }).click();
    await closed(page);
    await shows(page, 'Основной счёт');
    await shows(page, '1000,50');

    stage = 'backdated entry';
    await nav(page, 'home');
    await accessible(page, 'lite page');
    await page.getByRole('button', { name: t.add.expense, exact: true }).click();
    await dialog(page).locator('input[name="amount"]').fill('1,00');
    await dialog(page).locator('input[name="description"]').fill('Вчерашний расход');
    await dialog(page).getByRole('radio', { name: lite.yesterday, exact: true }).check();
    await dialog(page).getByRole('button', { name: lite.submit.expense, exact: true }).click();
    await closed(page);
    await shows(page, '999,50');

    stage = 'archive warning';
    await nav(page, 'accounts');
    await page.getByRole('button', { name: /Основной счёт/ }).click();
    await dialog(page).getByRole('button', { name: ru.Finance.archive, exact: true }).click();
    await dialog(page).getByRole('alert').waitFor();
    await shot(page, 'archive-warning');
    await dialog(page).getByRole('button', { name: t.archiveHeld.keep }).click();
    await dialog(page).getByRole('alert').waitFor({ state: 'hidden' });
    await page.keyboard.press('Escape');
    await closed(page);
    await shows(page, '999,50');
    await page.getByRole('button', { name: t.add.accounts }).click();
    await dialog(page).locator('input[name="name"]').fill('Пустая касса');
    await dialog(page).locator('input[name="openingAmount"]').fill('0');
    await dialog(page).getByRole('button', { name: t.actions.save }).click();
    await closed(page);
    await page.getByRole('button', { name: /Пустая касса/ }).click();
    await dialog(page).getByRole('button', { name: ru.Finance.archive, exact: true }).click();
    await closed(page);

    stage = 'operations';
    await nav(page, 'home');
    await page.getByRole('button', { name: 'Lite', exact: true }).click();
    await record(page, 'income', '200,25', 'Оплата за услуги');
    await record(page, 'expense', '50,10', 'Канцтовары');
    await shows(page, '1149,65');
    await shows(page, 'Оплата за услуги');
    await shot(page, 'lite-home');

    stage = 'unsaved input';
    await page.getByRole('button', { name: t.add.expense, exact: true }).click();
    await dialog(page).locator('input[name="amount"]').fill('5');
    await page.keyboard.press('Escape');
    await dialog(page).getByRole('button', { name: lite.leave.close, exact: true }).last().click();
    await closed(page);
    await shows(page, '1149,65');

    stage = 'server rejects';
    const url = new URL(page.url());
    const company = url.searchParams.get('company');
    const registration = url.searchParams.get('registration');
    assert.ok(company && registration);
    const scope = `registrationId=${registration}&jurisdiction=PMR`;
    const finance = `${base}/api/companies/${company}/finance`;
    const read = async (path) => (await context.request.get(`${finance}/${path}?${scope}`)).json();
    const overview = await read('overview');
    assert.equal(overview.total, '1149.65');
    const command = {
      registrationId: registration,
      jurisdiction: 'PMR',
      data: {
        type: 'income',
        accountId: overview.accounts[0].id,
        date: overview.today,
        amount: '1.00',
        description: 'Повтор',
        comment: '',
        status: 'pending',
      },
    };
    const post = (key, data = command, origin = base) =>
      context.request.post(finance + '/transactions', {
        headers: { Origin: origin, 'Idempotency-Key': key },
        data,
      });
    assert.equal((await post(randomUUID(), command, 'https://example.invalid')).status(), 403);
    for (const amount of ['0', '-1', '1.005', 'abc'])
      assert.equal(
        (await post(randomUUID(), { ...command, data: { ...command.data, amount } })).status(),
        400,
        amount,
      );
    const key = randomUUID();
    const first = await post(key);
    assert.equal(first.status(), 200);
    assert.equal((await (await post(key)).json()).id, (await first.json()).id);

    stage = 'pending entry';
    await page.reload();
    await shows(page, '1149,65');
    await nav(page, 'operations');
    await page.getByRole('button', { name: /Повтор/ }).click();
    await dialog(page).getByRole('button', { name: t.actions.confirm }).click();
    await dialog(page).getByText(t.status.posted, { exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await closed(page);
    assert.equal((await read('overview')).total, '1150.65');

    stage = 'pro stays demo';
    await page.getByRole('button', { name: 'Pro', exact: true }).click();
    await page.getByRole('button', { name: ru.AccountShell.openLite }).waitFor();
    await page.getByRole('heading', { level: 1 }).waitFor();
    for (const text of ['Оплата за услуги', 'Тестовая компания'])
      assert.ok(!(await main(page)).includes(figures(text)), text);
    await shot(page, 'pro-demo');

    stage = 'pro bookkeeping on the server';
    const pro = ru.ServerAccounting;
    const tab = (name) => page.getByRole('button', { name, exact: true }).click();
    await page.goto(base + '/ru/accounting/chart');
    await page.getByRole('heading', { name: pro.title, level: 1 }).waitFor();
    for (const [code, name, type] of [
      ['1100', 'Касса', 'asset'],
      ['6100', 'Выручка', 'revenue'],
    ]) {
      await page.getByRole('button', { name: pro.chart.add, exact: true }).click();
      await page.getByLabel(pro.chart.code, { exact: true }).fill(code);
      await page.getByLabel(pro.chart.name, { exact: true }).fill(name);
      await page.getByLabel(pro.chart.type, { exact: true }).selectOption(type);
      await page.getByRole('button', { name: pro.chart.save, exact: true }).click();
      await shows(page, name);
    }
    await accessible(page, 'chart of accounts');
    await tab(pro.tabs.periods);
    await page.getByLabel(pro.periods.start, { exact: true }).fill('2026-01-01');
    await page.getByLabel(pro.periods.end, { exact: true }).fill('2026-12-31');
    await page.getByRole('button', { name: pro.periods.add, exact: true }).click();
    await shows(page, pro.periods.open);
    await tab(pro.tabs.journal);
    await page.getByRole('button', { name: pro.journal.add, exact: true }).click();
    await page.getByLabel(pro.journal.memo, { exact: true }).fill('Продажа за наличные');
    const accountsBox = page.getByLabel(pro.journal.account, { exact: true });
    await accountsBox.nth(0).selectOption({ label: '1100 Касса' });
    await accountsBox.nth(1).selectOption({ label: '6100 Выручка' });
    const amounts = page.getByLabel(pro.journal.amount, { exact: true });
    await amounts.nth(0).fill('100,50');
    await amounts.nth(1).fill('100,50');
    await page.getByLabel(pro.journal.postNow, { exact: true }).check();
    await page.getByRole('button', { name: pro.journal.save, exact: true }).click();
    await shows(page, pro.journal.status.posted);
    await accessible(page, 'journal');
    await tab(pro.tabs['trial-balance']);
    await shows(page, '100,50');
    await shows(page, pro.journal.balanced);
    await accessible(page, 'trial balance');
    await shot(page, 'pro-bookkeeping');
    await page.goto(base + '/ru/dashboard');
    await page.getByRole('button', { name: ru.AccountShell.openLite }).click();
    await page.getByRole('navigation', { name: t.navigation }).first().waitFor();
    // A reload forgets the chosen registration, so the PMR books are chosen again.
    await registrationBar.getByRole('button', { name: /PRB/ }).click();

    stage = 'documents, invoices and deadlines';
    for (const [name, text] of [
      [ru.Navigation.documents, t.documents.empty],
      [ru.Navigation.liteInvoices, t.invoices.empty],
      [ru.Navigation.calendar, t.calendar.empty],
    ]) {
      await page
        .getByRole('navigation', { name: t.navigation })
        .getByRole('link', { name: new RegExp(name) })
        .click();
      await shows(page, text);
      await accessible(page, name);
    }
    await shot(page, 'lite-sections');
    await page
      .getByRole('navigation', { name: t.navigation })
      .getByRole('link', { name: ru.Navigation.income, exact: true })
      .click();
    await shows(page, 'Оплата за услуги');
    assert.ok(!(await main(page)).includes(figures('Канцтовары')));

    stage = 'reversal';
    await nav(page, 'operations');
    await page.getByRole('button', { name: /Канцтовары/ }).click();
    await dialog(page).getByRole('button', { name: t.actions.reverse }).click();
    await dialog(page).locator('form input').fill('Ошибочная запись');
    await dialog(page).getByRole('button', { name: t.actions.reverseConfirm }).click();
    await dialog(page).getByText(t.status.reversed, { exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await closed(page);
    assert.equal((await read('overview')).total, '1200.75');

    stage = 'jurisdiction isolation';
    await registrationBar.getByRole('button', { name: /MDL/ }).click();
    await nav(page, 'operations');
    await shows(page, t.empty.operations);
    assert.ok(!(await main(page)).includes(figures('Оплата за услуги')));
    await nav(page, 'accounts');
    await shows(page, t.empty.accounts);
    const moldova = new URL(page.url()).searchParams.get('registration');
    assert.notEqual(moldova, registration);
    const crossed = await context.request.get(
      `${finance}/overview?registrationId=${moldova}&jurisdiction=PMR`,
    );
    assert.equal(crossed.status(), 404);
    await registrationBar.getByRole('button', { name: /PRB/ }).click();

    stage = 'directories';
    await nav(page, 'counterparties');
    await page.getByRole('button', { name: t.add.counterparties }).click();
    await dialog(page).locator('input[name="name"]').fill('Покупатель Тест');
    await dialog(page).getByRole('button', { name: t.actions.save }).click();
    await closed(page);
    await shows(page, 'Покупатель Тест');
    await nav(page, 'categories');
    await page.getByRole('button', { name: t.add.categories }).click();
    await dialog(page).locator('input[name="name"]').fill('Реклама');
    await dialog(page).getByRole('button', { name: t.actions.save }).click();
    await closed(page);
    await shows(page, 'Реклама');

    stage = 'invoice, payment, receipt and transfer';
    const sidebar = page.getByRole('navigation', { name: t.navigation });
    await sidebar.getByRole('link', { name: new RegExp(ru.Navigation.liteInvoices) }).click();
    await page.getByRole('button', { name: t.invoices.add.outgoing, exact: true }).click();
    await dialog(page).locator('input[name="amount"]').fill('300');
    await dialog(page).locator('input[name="description"]').fill('Услуги декабря');
    await dialog(page).getByRole('button', { name: t.invoices.save, exact: true }).click();
    await closed(page);
    await shows(page, 'Покупатель Тест');
    await page.getByRole('button', { name: /Покупатель Тест/ }).click();
    await dialog(page).locator('input[name="amount"]').fill('100');
    await dialog(page).getByRole('button', { name: t.invoices.paySubmit, exact: true }).click();
    await closed(page);
    const invoices = await (await context.request.get(`${finance}/invoices?${scope}`)).json();
    assert.equal(invoices.items.length, 1);
    assert.deepEqual(
      [invoices.items[0].paid, invoices.items[0].remaining, invoices.items[0].state],
      ['100.00', '200.00', 'partial'],
    );
    assert.equal(invoices.items[0].number, 'INV-' + invoices.today.slice(0, 4) + '-0001');
    await sidebar.getByRole('link', { name: new RegExp(ru.Navigation.calendar) }).click();
    await shows(page, 'Покупатель Тест');
    await shot(page, 'deadlines');

    await sidebar.getByRole('link', { name: new RegExp(ru.Navigation.documents) }).click();
    await page.locator('#document-file').setInputFiles({
      name: 'чек.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\nтестовый чек'),
    });
    await shows(page, 'чек.pdf');
    await page.getByRole('button', { name: /чек\.pdf/ }).click();
    const href = await dialog(page)
      .getByRole('link', { name: t.documents.download })
      .getAttribute('href');
    const file = await context.request.get(base + href);
    assert.equal(file.status(), 200);
    assert.equal(file.headers()['content-type'], 'application/pdf');
    assert.match(file.headers()['content-disposition'], /^attachment/);
    assert.equal(file.headers()['x-content-type-options'], 'nosniff');
    await page.keyboard.press('Escape');
    await closed(page);
    await page.locator('#document-file').setInputFiles({
      name: 'виртуальный.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('MZ not a document'),
    });
    await page.getByRole('alert').waitFor();

    await nav(page, 'accounts');
    await page.getByRole('button', { name: t.add.accounts }).click();
    await dialog(page).locator('input[name="name"]').fill('Сейф');
    await dialog(page).locator('input[name="openingAmount"]').fill('50');
    await dialog(page).getByRole('button', { name: t.actions.save }).click();
    await closed(page);
    const before = await read('overview');
    await nav(page, 'home');
    await page.getByRole('button', { name: t.add.transfer, exact: true }).click();
    await dialog(page).locator('input[name="amount"]').fill('100');
    await dialog(page).getByRole('button', { name: t.entry.transferSubmit, exact: true }).click();
    await closed(page);
    const after = await read('overview');
    assert.equal(after.total, before.total);
    assert.equal(after.accounts.find((row) => row.name === 'Сейф').balance, '150.00');
    assert.deepEqual(after.month, before.month);

    stage = 'another user';
    const stranger = await open();
    const otherEmail = 'qa-' + randomUUID() + '@example.invalid';
    await register(stranger.page, otherEmail, password);
    await signIn(stranger.page, otherEmail, password);
    await openLite(stranger.page);
    for (const path of [
      `/api/access/companies/${company}/registrations`,
      `/api/companies/${company}/finance/overview?${scope}`,
      `/api/companies/${company}/finance/transactions?${scope}`,
    ])
      assert.equal((await stranger.context.request.get(base + path)).status(), 404, path);
    await stranger.page.goto(`${base}/ru/app?company=${company}&registration=${registration}`);
    await stranger.page.getByRole('heading', { name: t.onboarding.title }).waitFor();
    assert.ok(!(await main(stranger.page)).includes(figures('Тестовая компания')));

    stage = 'demo data';
    const demo = stranger.page;
    await demo.locator('input[name="company"]').fill('Компания для демо');
    await demo.getByLabel(ru.Companies.moldova).check();
    await demo.getByRole('button', { name: t.onboarding.create }).click();
    await demo.getByRole('heading', { name: 'Компания для демо' }).waitFor();
    const demoBar = demo.getByRole('group', { name: t.registration });
    await demoBar.getByRole('button', { name: /PRB/ }).click();
    const fill = demo.getByRole('button', { name: t.sample.fill, exact: true });
    await fill.waitFor();
    await shot(demo, 'demo-empty');
    await fill.dblclick();
    await shows(demo, '57838,85');
    await fill.waitFor({ state: 'hidden' });
    assert.equal(await demo.getByRole('table').count(), 0);
    await shot(demo, 'demo-lite-home');
    const demoUrl = new URL(demo.url());
    const demoRead = async (path) =>
      (
        await stranger.context.request.get(
          `${base}/api/companies/${demoUrl.searchParams.get('company')}/finance/${path}registrationId=${demoUrl.searchParams.get('registration')}&jurisdiction=PMR`,
        )
      ).json();
    assert.equal((await demoRead('transactions?limit=100&')).items.length, 21);
    assert.equal((await demoRead('overview?')).accounts.length, 2);
    await demoBar.getByRole('button', { name: /MDL/ }).click();
    await fill.waitFor();
    await shows(demo, t.home.noAccount);
    await fill.click();
    await shows(demo, '57838,85');
    assert.ok((await main(demo)).includes('MDL'));

    stage = 'browser keeps no server data';
    const stored = await page.evaluate(() =>
      JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]),
    );
    for (const text of ['Оплата за услуги', 'Покупатель Тест', 'Тестовая компания'])
      assert.ok(!stored.includes(text), text);

    stage = 'no demo substitution';
    await nav(page, 'categories');
    await page.route('**/finance/**', (route) => route.abort());
    await nav(page, 'home');
    await shows(page, t.errors.network);
    assert.ok(!(await main(page)).includes('1350,75'));
    await page.unroute('**/finance/**');
    errors.splice(0, errors.length, ...errors.filter((item) => !item.includes('ERR_FAILED')));
    await page.getByRole('button', { name: t.retry }).click();
    await shows(page, '1350,75');

    stage = 'responsive and languages';
    const path = new URL(page.url()).search;
    await page.setViewportSize({ width: 360, height: 780 });
    for (const locale of ['ru', 'ro', 'en']) {
      for (const section of [
        'dashboard',
        'transactions',
        'income',
        'expenses',
        'banking',
        'counterparties',
        'financial-categories',
        'documents',
        'invoices',
        'calendar',
      ]) {
        await page.goto(`${base}/${locale}/${section}${path}`);
        await page.locator('main h1').filter({ hasText: 'Тестовая компания' }).waitFor();
        await page.waitForFunction(() => !document.querySelector('main [role="status"]'));
        const width = await page.evaluate(() => document.documentElement.scrollWidth);
        assert.ok(width <= 360, `${locale} ${section} is ${width}px wide`);
        await shot(page, `mobile-${locale}-${section}`);
      }
    }
    await page.goto(base + '/ru/app' + path);
    await page.waitForURL((url) => url.pathname === '/ru/dashboard');
    await page.getByRole('button', { name: t.add.income, exact: true }).click();
    await dialog(page).locator('input[name="amount"]').waitFor();
    await shot(page, 'mobile-entry-form');
    await page.keyboard.press('Escape');
    await closed(page);

    stage = 'sign out';
    await page.getByRole('button', { name: t.signOut }).click();
    await page.waitForURL(base + '/ru/auth/sign-in');
    assert.equal((await context.request.get(`${finance}/overview?${scope}`)).status(), 401);

    if (process.env.FINMD_STATE)
      await writeFile(
        process.env.FINMD_STATE,
        JSON.stringify({ email, password, path: '/ru/dashboard' + path, total: '1350,75' }),
      );
    assert.deepEqual(errors, []);
    console.log('server-workspace: PASS');
  }
} catch (error) {
  console.error('FAILED at stage:', stage, errors);
  for (const context of browser.contexts())
    for (const page of context.pages()) await shot(page, 'failure-' + Math.random());
  throw error;
} finally {
  await browser.close();
}
