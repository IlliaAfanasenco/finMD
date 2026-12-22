// Opens the sign-in page in Firefox and WebKit (and a phone-sized viewport) against a running app:
// the page must hydrate under its own CSP, without a policy violation, and not scroll sideways.
import assert from 'node:assert/strict';

const playwright = await import(process.env.FINMD_PLAYWRIGHT ?? 'playwright');
const base = process.env.FINMD_URL ?? 'http://localhost:3000';

for (const name of ['firefox', 'webkit']) {
  const browser = await playwright[name].launch();
  for (const [label, viewport] of [
    ['desktop', { width: 1280, height: 800 }],
    ['phone', { width: 360, height: 740 }],
  ]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.__violations = [];
      document.addEventListener('securitypolicyviolation', (event) =>
        window.__violations.push(event.violatedDirective + ' ' + event.blockedURI),
      );
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    for (const locale of ['ru', 'ro', 'en']) {
      await page.goto(`${base}/${locale}/auth/sign-in`);
      const email = page.locator('input[name="email"]');
      await email.fill('probe@example.invalid');
      // Typing is kept only after React hydrated, which needs the nonced scripts to run.
      await page.waitForTimeout(400);
      assert.equal(await email.inputValue(), 'probe@example.invalid', `${name} ${label} ${locale}`);
      assert.deepEqual(
        await page.evaluate(() => window.__violations),
        [],
        `${name} ${label} ${locale}`,
      );
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(width <= viewport.width, `${name} ${label} ${locale} is ${width}px wide`);
    }
    assert.deepEqual(errors, [], `${name} ${label}`);
    await context.close();
  }
  await browser.close();
  console.log(name + ': PASS');
}
// The error page for an unknown address is ours, in the language of the address.
const missing = await fetch(`${base}/ru/no-such-page`);
assert.equal(missing.status, 404);
assert.match(await missing.text(), /Страница не найдена/);
console.log('cross-browser: PASS');
