import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import en from '../../messages/en.json' with { type: 'json' };
import ru from '../../messages/ru.json' with { type: 'json' };
import ro from '../../messages/ro.json' with { type: 'json' };

const playwright = await import(process.env.FINMD_PLAYWRIGHT ?? 'playwright');
const engine = process.env.FINMD_ENGINE ?? 'chromium';
const base = process.env.FINMD_URL ?? 'http://localhost:3000';
const mailbox = process.env.MAILPIT_ORIGIN ?? 'http://127.0.0.1:8025';
for (const origin of [base, mailbox])
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
const browser = await playwright[engine].launch({ executablePath: process.env.FINMD_EXECUTABLE });
const first = await browser.newContext(),
  second = await browser.newContext();
const page = await first.newPage(),
  other = await second.newPage();
const locale = { chromium: 'ru', firefox: 'ro', webkit: 'en' }[engine];
const copy = { en, ru, ro }[locale].Authentication;
const email = 'qa-' + randomUUID() + '@example.invalid';
const password = randomUUID(),
  next = randomUUID();
const errors = [];
for (const p of [page, other]) {
  p.setDefaultTimeout(10000);
  p.on('pageerror', (error) => errors.push(error.message));
  p.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('401')) errors.push(message.text());
  });
}
const account = base + '/' + locale + '/account';
const auth = base + '/' + locale + '/auth/';
const field = (p, name) => p.locator('input[name="' + name + '"]');
const submit = (p, action) => p.getByRole('button', { name: copy[action], exact: true }).click();
async function screenshot(name, target = page) {
  if (!process.env.FINMD_EVIDENCE) return;
  await mkdir(process.env.FINMD_EVIDENCE, { recursive: true });
  await target.screenshot({
    fullPage: true,
    path: join(process.env.FINMD_EVIDENCE, engine + '-' + name + '.png'),
  });
}
async function mailLink(action) {
  for (let i = 0; i < 60; i++) {
    const list = await (
      await fetch(mailbox + '/api/v1/search?query=' + encodeURIComponent('to:' + email))
    ).json();
    const found = list.messages?.find((m) => m.Subject === copy[action]);
    if (found) {
      const message = await (await fetch(mailbox + '/api/v1/message/' + found.ID)).json();
      const url = new URL(message.Text.trim().split(/\s+/).at(-1));
      assert.ok(
        url.origin === base &&
          url.pathname === '/' + locale + '/auth/' + action &&
          url.hash.length === 44,
      );
      return url.href;
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error('Local message missing');
}
async function signIn(p, pwd) {
  await p.goto(auth + 'sign-in');
  await field(p, 'email').fill(email);
  await field(p, 'password').fill(pwd);
  await submit(p, 'sign-in');
  await p.waitForURL(base + '/' + locale + '/dashboard');
  await p.goto(account);
  await p.getByText(email, { exact: true }).waitFor();
}
let stage = 'http boundaries';
try {
  assert.equal((await first.request.get(base + '/api/account/current')).status(), 401);
  const post = (action, data, origin = base) =>
    first.request.post(base + '/api/account/' + action, { headers: { Origin: origin }, data });
  assert.equal(
    (await post('settings', { name: 'Anonymous', displayMode: 'Lite', language: locale })).status(),
    401,
  );
  assert.equal((await post('forgot-password', { email }, 'https://example.invalid')).status(), 403);
  assert.equal(
    (await post('sign-in', { email, password, callbackURL: 'https://example.invalid' })).status(),
    400,
  );
  const missing = await post('forgot-password', { email });
  stage = 'registration and local email';
  await page.goto(auth + 'sign-up');
  await page.getByRole('heading', { name: copy['sign-up'] }).waitFor();
  assert.ok(await page.title());
  await screenshot('registration');
  await field(page, 'email').fill(email);
  await field(page, 'name').fill('Alex Demo');
  await field(page, 'password').fill(password);
  await field(page, 'confirmation').fill(password);
  await submit(page, 'sign-up');
  await page.getByText(copy.checkMail, { exact: true }).waitFor();
  assert.equal((await post('sign-in', { email, password })).status(), 401);
  const verification = await mailLink('verify-email');
  await page.goto(verification);
  await page.getByRole('button', { name: copy['verify-email'] }).waitFor();
  await screenshot('verify-email');
  await submit(page, 'verify-email');
  await page.getByText(copy.success).waitFor();
  stage = 'login and settings';
  await signIn(page, password);
  assert.ok(
    (await first.cookies()).some(
      (c) => c.name.includes('finmd') && c.httpOnly && c.sameSite === 'Lax',
    ),
  );
  await screenshot('account');
  const current = await first.request.get(base + '/api/account/current');
  assert.match(current.headers()['cache-control'], /no-store/);
  const dto = await current.json();
  assert.deepEqual(Object.keys(dto.sessions[0]).sort(), [
    'active',
    'created',
    'current',
    'device',
    'expires',
    'id',
  ]);
  await page.evaluate(() =>
    localStorage.setItem('business-os:v1:demo-actor', JSON.stringify('platformAdmin')),
  );
  assert.equal(
    (await (await first.request.get(base + '/api/account/current')).json()).email,
    email,
  );
  assert.equal((await second.request.get(base + '/api/account/current')).status(), 401);
  stage = 'second device and revocation';
  await signIn(other, password);
  await page.goto(account + '/sessions');
  await page.getByRole('button', { name: copy.revoke }).nth(1).waitFor();
  await screenshot('sessions');
  const foreign = page
    .locator('main section')
    .filter({ has: page.getByRole('button', { name: copy.revoke }) })
    .filter({ hasNotText: copy.current });
  await foreign.getByRole('button').click();
  await page.waitForFunction(() => document.querySelectorAll('main dl').length === 1);
  assert.equal((await second.request.get(base + '/api/account/current')).status(), 401);
  await other.goto(account);
  await other.waitForURL(auth + 'sign-in');
  stage = 'recovery and old session invalidation';
  const existing = await post('forgot-password', { email });
  assert.equal(existing.status(), missing.status());
  assert.deepEqual(await existing.json(), await missing.json());
  await other.goto(auth + 'forgot-password');
  await screenshot('forgot-password', other);
  await field(other, 'email').fill(email);
  await submit(other, 'forgot-password');
  await other.getByText(copy.checkMail).waitFor();
  // Resends replace the earlier link. Wait for the second message before choosing the newest.
  for (let i = 0; i < 60; i++) {
    const list = await (
      await fetch(mailbox + '/api/v1/search?query=' + encodeURIComponent('to:' + email))
    ).json();
    if (list.messages?.filter((m) => m.Subject === copy['reset-password']).length >= 2) break;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  await other.goto(await mailLink('reset-password'));
  await field(other, 'password').waitFor();
  await screenshot('reset-password', other);
  await field(other, 'password').fill(next);
  await field(other, 'confirmation').fill(next);
  await submit(other, 'reset-password');
  await other.getByText(copy.success).waitFor();
  assert.equal((await first.request.get(base + '/api/account/current')).status(), 401);
  assert.equal((await second.request.get(base + '/api/account/current')).status(), 401);
  stage = 'new password and multi-tab logout';
  await signIn(page, next);
  const tab = await first.newPage();
  await tab.goto(account);
  await tab.getByText(email).waitFor();
  await submit(page, 'logout');
  await page.waitForURL(auth + 'sign-in');
  await tab.waitForURL(auth + 'sign-in');
  assert.equal((await first.request.get(base + '/api/account/current')).status(), 401);
  stage = 'mobile languages and themes';
  await page.setViewportSize({ width: 375, height: 812 });
  for (const [lang, messages] of Object.entries({ ru, ro, en })) {
    for (const theme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto(base + '/' + lang + '/auth/sign-in');
      await page.getByRole('heading', { name: messages.Authentication['sign-in'] }).waitFor();
      await page.waitForFunction(
        (theme) => document.documentElement.classList.contains(theme),
        theme,
      );
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (lang === locale && theme === 'dark') await screenshot('mobile-dark');
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    engine +
      ' passed registration, verification, two devices, recovery, cross-tab logout and six mobile variants.',
  );
} catch (error) {
  console.error(
    engine +
      ' failed at ' +
      stage +
      ': ' +
      String(error.message).replace(/#[\w-]{30,}/g, '#[redacted]'),
  );
  process.exitCode = 1;
} finally {
  await browser.close();
}
