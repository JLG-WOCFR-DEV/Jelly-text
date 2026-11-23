import { chromium, assert } from './review-012-helpers.mjs';
import { checkGpu, requireFreeGpu } from './review-gpu.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createVillageDocument } from '../src/app/scene.ts';

const [url, out, mode = 'blocked', countText = '10'] = process.argv.slice(2);
if (!url || !out) throw new Error('Usage: review-game-startup.mjs <HTTPS game URL> <output directory> [blocked|cold|tabs] [count]');
const count = Number(countText);
if (!['blocked', 'cold', 'tabs'].includes(mode) || !Number.isSafeInteger(count) || count < 1) throw new Error('Invalid startup scenario');

const report = { url, mode, gpu: checkGpu(), visits: [], errors: [] };
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: false });
const newContext = async () => {
  const context = await browser.newContext({
    // Public hosting needs its own certificate check.
    ignoreHTTPSErrors: new URL(url).hostname === '127.0.0.1',
    viewport: { width: 1280, height: 860 },
  });
  // A returning player goes through the GPU startup this recipe measures, with a fresh browser context.
  await context.addInitScript(draft => {
    if (!localStorage.getItem('jelly-text-draft-v1')) localStorage.setItem('jelly-text-draft-v1', draft);
  }, JSON.stringify(createVillageDocument()));
  return context;
};
const watch = page => {
  page.on('pageerror', error => report.errors.push(String(error)));
  page.on('console', message => {
    if (message.type() === 'error' && /shader|WebGPU|validation/i.test(message.text())) report.errors.push(message.text());
  });
};
async function gpuBeforeVisit() {
  if (mode !== 'cold') return checkGpu();
  // The GPU counter can still include a previous context that has just closed.
  for (let attempt = 0; attempt < 20; attempt++) {
    const reading = checkGpu();
    if (reading.status === 'ready') return reading;
    if (reading.status === 'unavailable') throw new Error(reading.reason);
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  return requireFreeGpu();
}
async function measure(page, visit) {
  const gpu = await gpuBeforeVisit();
  const start = Date.now();
  watch(page);
  await page.goto(url, { waitUntil: 'commit', timeout: 15000 });
  try {
    const status = page.locator('#status');
    await page.locator('#status[hidden], #status[data-testid="error"]').waitFor({ state: 'attached', timeout: 65000 });
    const error = await status.getAttribute('data-testid') === 'error';
    report.visits.push({ visit, ready: !error, ms: Date.now() - start, status: await status.textContent(), gpu: gpu.percent });
    if (error) {
      assert(mode === 'tabs', 'startup failed in a fresh context');
      await reload(page);
    } else {
      await page.locator('canvas[data-engine]').waitFor({ state: 'visible' });
    }
  } catch (error) {
    report.visits.push({ visit, ms: Date.now() - start, failure: String(error).split('\n')[0] });
    throw error;
  }
}

async function reload(page) {
  await page.getByRole('button', { name: 'Relancer le village' }).click();
  await page.locator('#status[hidden]').waitFor({ state: 'attached', timeout: 65000 });
  assert(await page.locator('#viewport canvas').count() === 1, 'retry leaves exactly one canvas');
}

try {
  if (mode === 'blocked') {
    const context = await newContext();
    const page = await context.newPage();
    watch(page);
    await page.addInitScript(() => {
      if (!navigator.gpu || sessionStorage.getItem('startup-adapter-held')) return;
      const request = navigator.gpu.requestAdapter.bind(navigator.gpu);
      navigator.gpu.requestAdapter = options => {
        if (sessionStorage.getItem('startup-adapter-held')) return request(options);
        sessionStorage.setItem('startup-adapter-held', 'yes');
        return new Promise(() => {});
      };
    });
    await page.goto(url, { waitUntil: 'commit', timeout: 15000 });
    await page.waitForFunction(() => sessionStorage.getItem('startup-adapter-held') === 'yes');
    const start = Date.now();
    try {
      const status = page.getByTestId('error');
      await status.waitFor({ timeout: 35000 });
      const message = await status.innerText();
      assert(/WebGPU/.test(message) && /30 s/.test(message), `timeout names the stalled stage and its budget: ${message}`);
      const stage = await status.getAttribute('data-startup-stage');
      const elapsed = Number(await status.getAttribute('data-startup-elapsed-ms'));
      assert(stage === 'Initialisation WebGPU' && elapsed >= 30000, 'timeout preserves its stage and elapsed time');
      assert(await page.locator('#viewport canvas').count() === 0, 'a pending adapter has no attached canvas');
      report.visits.push({ visit: 'blocked', status: message, stage, elapsed, ms: Date.now() - start });
      await reload(page);
      report.visits.push({ visit: 'retry', ready: true });
    } catch (error) {
      report.status = await page.locator('#status').textContent({ timeout: 5000 });
      throw error;
    }
    await context.close();
  } else {
    for (let i = 1; i <= count; i++) {
      const context = await newContext();
      try {
        await measure(await context.newPage(), i);
        if (mode === 'tabs') await measure(await context.newPage(), `${i}-second`);
      } finally {
        await context.close();
      }
    }
  }
  assert(report.errors.length === 0, `Unexpected browser errors: ${report.errors.join(' | ')}`);
} catch (error) {
  report.failure = String(error).split('\n')[0];
  throw error;
} finally {
  await browser.close();
  await writeFile(join(out, 'review.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report));
}
