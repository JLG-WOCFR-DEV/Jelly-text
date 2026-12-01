import { recipeOutput } from "./recipe-output.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");
const out = process.argv[3] ?? recipeOutput("ground-light");
await mkdir(out, { recursive: true });
const report = {
  steps: [],
  errors: [],
  phaseMethod:
    "Controlled BreathStyle cycle shared by skin and light; live clock, pause and reduced motion checked separately.",
};
const browser = await chromium.launch({ channel: "chrome", headless: false });
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
page.on("pageerror", (e) => report.errors.push(String(e)));
const state = () =>
  page.evaluate(() => ({
    canvas: { ...document.querySelector("canvas[data-engine]").dataset },
    light: window.groundProbe,
  }));
const assert = (ok, text) => {
  if (!ok) throw new Error(text);
};
async function load(query) {
  await page.goto("http://127.0.0.1:5273/scripts/review-ground-light.html?" + query);
  await page.waitForSelector("#status[hidden]", { state: "attached", timeout: 60000 });
  const close = page.getByTestId("help-dismiss");
  if (await close.isVisible()) await close.click();
  await page.waitForTimeout(2600);
  const resume = page.getByRole("button", { name: "Reprendre", exact: true });
  if (await resume.isVisible()) await resume.click();
  await page.waitForTimeout(500);
}
async function pause() {
  const b = page.getByRole("button", { name: "Pause", exact: true });
  if (await b.isVisible()) await b.click();
  await page.waitForTimeout(100);
}
async function shot(name) {
  const s = await state();
  await page.screenshot({ path: join(out, name + ".jpg"), type: "jpeg", quality: 85 });
  report.steps.push({ name, ...s });
  console.log(name, s.light?.lights);
  return s;
}
try {
  for (const phase of [0, 1.7, 3.4]) {
    await load("floor=wood&phase=" + phase);
    await pause();
    await shot("bois-" + phase);
  }
  for (const floor of ["salon", "ceramic", "plain", "pool"]) {
    await load("floor=" + floor + "&phase=1.7");
    await pause();
    await shot(floor);
  }
  await load("floor=wood");
  const pulses = [];
  for (let i = 0; i < 20; i++) {
    pulses.push((await state()).light.lights[0].scale);
    await page.waitForTimeout(200);
  }
  report.pulseRange = [Math.min(...pulses), Math.max(...pulses)];
  assert(report.pulseRange[1] - report.pulseRange[0] > 0.08, "Live breath must visibly modulate the light");
  await pause();
  const before = (await state()).light;
  await page.waitForTimeout(600);
  assert(
    JSON.stringify((await state()).light) === JSON.stringify(before),
    "Pause must freeze light uniforms and contact attributes",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Reprendre", exact: true }).click();
  await page.waitForTimeout(1200);
  const reduced = await shot("mouvement-reduit");
  assert(
    reduced.light.lights.every((l) => l.scale === 1 && l.intensity === 1),
    "Reduced motion must remove light pulsing",
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await load("floor=pool&crowd=8");
  await page.waitForTimeout(8000);
  assert(
    (await state()).canvas.waveMode === "storm" && (await state()).canvas.paused === "0",
    "Performance scenario must actually run eight mascots in a storm",
  );
  report.performance = await page.evaluate(async () => {
    const frames = [];
    let previous;
    await new Promise((resolve) => {
      const end = performance.now() + 20000;
      function frame(now) {
        if (previous !== undefined) frames.push(now - previous);
        previous = now;
        if (now >= end) resolve();
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
    const sorted = [...frames].sort((a, b) => a - b),
      adapter = await navigator.gpu.requestAdapter();
    return {
      durationMs: 20000,
      frames: frames.length,
      median: sorted[Math.floor(sorted.length / 2)],
      p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
      max: sorted.at(-1),
      adapter: adapter
        ? {
            vendor: adapter.info.vendor,
            architecture: adapter.info.architecture,
            device: adapter.info.device,
            description: adapter.info.description,
          }
        : null,
      dpr: devicePixelRatio,
      viewport: [innerWidth, innerHeight],
      quality: document.querySelector("canvas[data-engine]").dataset.quality,
    };
  });
  await shot("huit-tempete");
  assert(report.performance.p95 <= 20, "Eight storm mascots must remain at or below 20 ms p95");
  assert(!report.errors.length, "No browser errors");
} catch (e) {
  report.failure = String(e);
  process.exitCode = 1;
  console.error(e);
  await page.screenshot({ path: join(out, "failure.jpg") }).catch(() => {});
} finally {
  await writeFile(join(out, "review.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
