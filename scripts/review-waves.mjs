// Bounded browser recipe. Uses the existing Portly preview; never starts a server.
// node scripts/review-waves.mjs [url] [output-directory]
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/legoussejerome/.grok/tools/node_modules/playwright-core');
const base = process.argv[2] ?? 'http://127.0.0.1:5278/';
const out = process.argv[3] ?? new URL('../docs/verification/machine-vagues-2026-10-14/baseline/', import.meta.url).pathname;
await mkdir(out, { recursive: true });
const report = { date: new Date().toISOString(), base, steps: [], errors: [], mobile: 'Viewport simulé, pas un appareil réel.' };
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: false });
  for (const viewport of [{ width: 1280, height: 860 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport });
    page.on('pageerror', error => report.errors.push(String(error)));
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('canvas[data-engine]', { timeout: 60000 });
    const understood = page.getByRole('button', { name: 'Compris', exact: true });
    if (await understood.isVisible()) await understood.click();
    await page.getByRole('button', { name: 'Réglages', exact: true }).click();
    if (viewport.width <= 800) {
      await page.getByTestId('panel-section-menu').getByRole('button').click();
      await page.getByRole('menuitem', { name: 'Scènes', exact: true }).click();
    } else await page.getByRole('button', { name: 'Scènes', exact: true }).click();
    await page.locator('button.scene-card', { hasText: 'Au fil de l’eau' }).click();
    await page.waitForTimeout(1500); await page.keyboard.press('Escape');
    const resume = page.getByRole('button', { name: 'Reprendre', exact: true });
    if (await resume.isVisible()) await resume.click();
    await page.waitForTimeout(2500);
    const state = () => page.locator('canvas[data-engine]').evaluate(canvas => ({ ...canvas.dataset }));
    const shot = async name => {
      const filename = `${viewport.width}-${name}.png`;
      await page.screenshot({ path: join(out, filename) });
      report.steps.push({ filename, viewport, state: await state() });
    };
    await shot('face');
    const box = await page.locator('canvas[data-engine]').boundingBox();
    // Orbit in empty space; same gesture on both viewports.
    await page.mouse.move(box.x + box.width * .18, box.y + box.height * .82);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * .32, box.y + box.height * .80, { steps: 20 });
    await page.mouse.up(); await page.waitForTimeout(700);
    await shot('trois-quarts');
    let target = null;
    for (let y = .35; y <= .7 && !target; y += .045) for (let x = .25; x <= .75; x += .045) {
      const px = box.x + x * box.width, py = box.y + y * box.height;
      await page.mouse.move(px, py); await page.mouse.down();
      const hit = (await state()).hit; await page.mouse.up();
      if (hit && hit !== 'miss') { target = { x: px, y: py, hit }; break; }
    }
    report.steps.push({ viewport, target });
    if (!target) throw new Error(`Aucune gelée trouvée à ${viewport.width}px`);
    await page.mouse.move(target.x, target.y); await page.mouse.down();
    for (let i = 1; i <= 30; i++) {
      await page.mouse.move(target.x + box.width * .12 * i / 30, target.y);
      await page.waitForTimeout(25);
    }
    await shot('sillage-traine'); await page.mouse.up();
    for (const delay of [200, 700, 1200]) { await page.waitForTimeout(delay); await shot(`sillage-${delay}`); }
    await page.close();
  }
} catch (error) {
  report.blocked = String(error); process.exitCode = 1;
} finally {
  await writeFile(join(out, 'review.json'), JSON.stringify(report, null, 2));
  await browser?.close();
}
