import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = createRequire(import.meta.url)('/Users/legoussejerome/.grok/tools/node_modules/playwright-core');
const base = process.argv[2] ?? 'http://127.0.0.1:5278/';
const out = 'docs/verification/machine-vagues-2026-10-14/sound';
await mkdir(out, { recursive: true });
const report = { errors: [], note: 'Appels Web Audio mesurés ; timbre à écouter par une personne.' };
const browser = await chromium.launch({ channel: 'chrome', headless: false });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.on('pageerror', e => report.errors.push(String(e)));
  await page.addInitScript(() => {
    window.waveAudioStarts = [];
    const Native = window.AudioContext;
    window.AudioContext = class extends Native {
      createOscillator() {
        const node = super.createOscillator(), start = node.start.bind(node);
        node.start = (...args) => { window.waveAudioStarts.push({ time: this.currentTime, frequency: node.frequency.value }); return start(...args); };
        return node;
      }
    };
  });
  await page.goto(new URL('scripts/review-waves.html?mode=storm', base).href);
  await page.waitForFunction(() => Number(document.querySelector('canvas[data-engine]')?.dataset.simulationTime) > .1);
  if (await page.getByTestId('help-dismiss').isVisible()) await page.getByTestId('help-dismiss').click();
  await page.getByRole('button', { name: 'Réglages', exact: true }).click();
  await page.getByRole('button', { name: 'Mascotte', exact: true }).click();
  await page.waitForTimeout(6000);
  report.active = await page.evaluate(() => window.waveAudioStarts.length);
  if (!report.active) throw new Error('Aucun son pendant les vagues actives');
  await page.getByTestId('mascot-sound').click();
  await page.waitForTimeout(250);
  const mutedStart = await page.evaluate(() => window.waveAudioStarts.length);
  await page.waitForTimeout(2500);
  report.muted = await page.evaluate(() => window.waveAudioStarts.length);
  if (report.muted !== mutedStart) throw new Error('Un son démarre malgré la coupure');
  await page.getByTestId('mascot-sound').click(); await page.waitForTimeout(2500);
  report.resumed = await page.evaluate(() => window.waveAudioStarts.length);
  if (report.resumed <= report.muted) throw new Error('Les sons ne reprennent pas');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.waitForTimeout(100);
  const state = () => page.locator('canvas[data-engine]').evaluate(c => ({ phase: c.dataset.wavePhase, energy: c.dataset.waterEnergy, time: c.dataset.simulationTime }));
  const paused = await state(), pausedAudio = await page.evaluate(() => window.waveAudioStarts.length);
  await page.waitForTimeout(1000);
  report.pause = JSON.stringify(paused) === JSON.stringify(await state()) && pausedAudio === await page.evaluate(() => window.waveAudioStarts.length);
  if (!report.pause) throw new Error('Eau ou son évolue pendant la pause');
  await page.getByRole('button', { name: 'Reprendre', exact: true }).click();
  const blank = await page.context().newPage(); await blank.goto('about:blank'); await blank.bringToFront();
  await page.waitForTimeout(250);
  report.hidden = await page.evaluate(() => document.hidden);
  const hiddenAudio = await page.evaluate(() => window.waveAudioStarts.length);
  await page.waitForTimeout(1000);
  report.hiddenSilent = hiddenAudio === await page.evaluate(() => window.waveAudioStarts.length);
  if (report.hidden && !report.hiddenSilent) throw new Error('Son dans un onglet masqué');
  if (!report.hidden) report.hiddenReview = 'Chrome automatisé conserve document.hidden=false après le changement d’onglet ; vérifier le masquage réel manuellement.';
  report.starts = await page.evaluate(() => window.waveAudioStarts);
  if (report.errors.length) throw new Error('Erreurs navigateur');
} catch (error) { report.blocked = String(error); process.exitCode = 1; }
finally { await writeFile(`${out}/review.json`, JSON.stringify(report, null, 2)); await browser.close(); }
