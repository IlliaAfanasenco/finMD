import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const playwright = await import(process.env.FINMD_PLAYWRIGHT ?? 'playwright');
export const base = process.env.FINMD_URL ?? 'http://127.0.0.1:32111';
const evidence = process.env.FINMD_EVIDENCE;
export const browser = await playwright[process.env.FINMD_ENGINE ?? 'chromium'].launch({
  executablePath: process.env.FINMD_EXECUTABLE,
});
// Windows can run out of sockets after many local page loads. Only that failure is retried.
const exhausted = 'net::ERR_NO_BUFFER_SPACE';
export const failures = [];
export const key = (name) => 'business-os:v1:' + name;

export function watch(page) {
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
  page.on('dialog', (dialog) => void dialog.accept());
}

export async function open({ stored = {}, mode = 'Lite', ...options } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
    ...options,
  });
  const page = await context.newPage();
  watch(page);
  const modes = Object.fromEntries(
    ['owner', 'entrepreneur', 'employee', 'auditor'].map((id) => [id, mode]),
  );
  // Seed once, so later writes in the same context survive navigation.
  await context.addInitScript(
    (entries) => {
      for (const [name, value] of entries)
        if (localStorage.getItem(name) === null) localStorage.setItem(name, JSON.stringify(value));
    },
    Object.entries({ 'display-mode': modes, ...stored }).map(([name, value]) => [key(name), value]),
  );
  return { context, page };
}

export async function go(page, path) {
  await page.goto(base + path);
  try {
    await page.locator('main h1').first().waitFor();
  } catch (error) {
    if (!page.socketsExhausted) throw error;
    console.log('RETRY ' + exhausted);
    await page.reload();
    await page.locator('main h1').first().waitFor();
  }
}

export async function shot(page, name, options) {
  if (!evidence) return;
  await mkdir(evidence, { recursive: true });
  await page.screenshot({
    path: join(evidence, name + '.png'),
    animations: 'disabled',
    ...options,
  });
}

export const finance = (page) =>
  page.evaluate((name) => JSON.parse(localStorage.getItem(name) ?? '{}'), key('finance'));

export async function setMode(page, mode) {
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByRole('menuitem', { name: 'Switch to ' + mode, exact: true }).click();
}
