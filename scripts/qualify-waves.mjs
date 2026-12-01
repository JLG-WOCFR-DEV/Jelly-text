import { recipeOutput } from "./recipe-output.mjs";
// Real-time desktop soak on the existing preview. No server and no app test hooks.
// SECONDS=600 node scripts/qualify-waves.mjs [url] [output-directory]
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5278/";
const out = process.argv[3] ?? recipeOutput("qualify-waves");
const seconds = Number(process.env.SECONDS ?? 600);
if (!Number.isFinite(seconds) || seconds < 10 || seconds > 900) throw new Error("Durée hors limites");
await mkdir(out, { recursive: true });
const report = { date: new Date().toISOString(), seconds, errors: [], samples: [], cycles: [] };
const save = () => writeFile(join(out, "review.json"), JSON.stringify(report, null, 2));
const browser = await chromium.launch({ channel: "chrome", headless: false });
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => report.errors.push(String(error)));
  await page.goto(new URL("scripts/review-waves.html?mode=storm&bodies=8", base).href);
  await page.waitForFunction(
    () => Number(document.querySelector("canvas[data-engine]")?.dataset.simulationTime) > 0.1,
    null,
    { timeout: 60000 },
  );
  if (await page.getByTestId("help-dismiss").isVisible()) await page.getByTestId("help-dismiss").click();
  await page.waitForTimeout(5000);
  const state = () => page.locator("canvas[data-engine]").evaluate((canvas) => ({ ...canvas.dataset }));
  report.environment = await page.evaluate(() => ({
    userAgent: navigator.userAgent,
    cores: navigator.hardwareConcurrency,
    dpr: devicePixelRatio,
  }));
  report.browser = browser.version();
  report.start = await state();
  await page.screenshot({ path: join(out, "eight-storm-start.png") });
  await page.evaluate(() => {
    window.waveFrames = [];
    window.waveCollect = true;
    let previous = performance.now();
    function frame(now) {
      if (!window.waveCollect) return;
      window.waveFrames.push(now - previous);
      previous = now;
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  for (let elapsed = 0; elapsed < seconds; elapsed += 10) {
    await page.waitForTimeout(Math.min(10, seconds - elapsed) * 1000);
    const sample = await state();
    report.samples.push(sample);
    if (sample.paused === "1") throw new Error("Simulation interrompue pendant la tenue");
    if (!Number.isFinite(Number(sample.waterEnergy))) throw new Error("Énergie non finie");
    if ((elapsed + 10) % 60 === 0) {
      console.log(
        JSON.stringify({
          minute: (elapsed + 10) / 60,
          p95: sample.p95,
          geometries: sample.geometries,
          textures: sample.textures,
          energy: sample.waterEnergy,
        }),
      );
      await save();
    }
  }
  report.frames = await page.evaluate(() => {
    window.waveCollect = false;
    const frames = window.waveFrames.slice(2).sort((a, b) => a - b);
    return {
      count: frames.length,
      medianMs: frames[Math.floor(frames.length * 0.5)],
      p95Ms: frames[Math.floor(frames.length * 0.95)],
      maxMs: frames.at(-1),
    };
  });
  report.end = await state();
  await page.screenshot({ path: join(out, "eight-storm-end.png") });
  await page.getByRole("button", { name: "Réglages", exact: true }).click();
  await page.getByRole("button", { name: "Lumière", exact: true }).click();
  const floor = page.getByTestId("floor");
  for (let cycle = 0; cycle < 20; cycle++) {
    await floor.selectOption("plain");
    await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.floor === "plain");
    await page.waitForTimeout(150);
    const removed = await state();
    await floor.selectOption("pool");
    await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.floor === "pool");
    await page.getByTestId("wave-mode-storm").click();
    await page.waitForTimeout(500);
    report.cycles.push({ cycle, removed, restored: await state() });
  }
  await page.keyboard.press("Escape");
  await page.screenshot({ path: join(out, "after-twenty-pool-cycles.png") });
  const last = report.cycles.slice(-5).map((cycle) => cycle.restored),
    first = report.cycles.slice(1, 6).map((cycle) => cycle.restored);
  const max = (values, key) => Math.max(...values.map((value) => Number(value[key])));
  report.acceptance = {
    tenMinutes: seconds >= 600 && Number(report.end.simulationTime) - Number(report.start.simulationTime) >= 590,
    p95: report.frames.p95Ms <= 20,
    geometryStable: max(last, "geometries") <= max(first, "geometries") + 2,
    textureStable: max(last, "textures") <= max(first, "textures") + 2,
    gpuBytesStable: max(last, "allocated") <= max(first, "allocated") * 1.15,
    noErrors: report.errors.length === 0,
  };
  if (Object.values(report.acceptance).some((value) => !value)) process.exitCode = 1;
} catch (error) {
  report.blocked = String(error);
  process.exitCode = 1;
} finally {
  await save();
  await browser.close();
}
