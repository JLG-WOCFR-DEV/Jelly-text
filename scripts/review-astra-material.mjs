// Bounded visual review; uses the already installed browser runtime, no app changes.
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/legoussejerome/.grok/tools/node_modules/playwright-core');
const out = new URL('../artifacts/astra-personnage-2026-09-26/', import.meta.url).pathname;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: false });
const report = { date: new Date().toISOString(), viewport: { width: 1440, height: 1000 }, observations: [] };
try {
  const page = await browser.newPage({ viewport: report.viewport });
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto('https://softie.520ai.site/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'English 英文', exact: true }).click();
  await page.getByRole('button', { name: 'Poke me', exact: true }).waitFor({ state: 'visible', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#poke')?.disabled, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out + 'softie-live.png' });
  await page.getByRole('button', { name: 'Poke me', exact: true }).click();
  await page.waitForTimeout(120);
  await page.screenshot({ path: out + 'softie-poke.png' });
  report.observations.push({ page: page.url(), loaded: true, errors: [...errors] });
  errors.length = 0;
  await page.goto('http://127.0.0.1:5273/scripts/review-mascot.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#metrics')?.textContent.includes('median'), { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out + 'jelly-open.png' });
  await page.locator('#eyes').selectOption('half');
  await page.waitForTimeout(300);
  await page.screenshot({ path: out + 'jelly-half.png' });
  await page.locator('#eyes').selectOption('closed');
  await page.waitForTimeout(300);
  await page.screenshot({ path: out + 'jelly-closed.png' });
  report.observations.push({ page: page.url(), loaded: true, errors: [...errors], metrics: await page.locator('#metrics').textContent() });
  report.browser = browser.version();
} finally {
  await writeFile(out + 'material-review.json', JSON.stringify(report, null, 2));
  await browser.close();
}
console.log(JSON.stringify(report));
