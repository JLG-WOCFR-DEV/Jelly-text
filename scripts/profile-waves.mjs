import { recipeOutput } from "./recipe-output.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
const { chromium } = createRequire(import.meta.url)("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5278/";
const out = process.argv[3] ?? recipeOutput("profile-waves");
await mkdir(out, { recursive: true });
const report = { samples: [], errors: [] };
const browser = await chromium.launch({ channel: "chrome", headless: false });
try {
  for (const quality of (process.env.QUALITIES ?? "high,auto,eco").split(",")) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
    page.on("pageerror", (error) => report.errors.push(String(error)));
    await page.goto(new URL("scripts/review-waves.html?mode=storm&bodies=8&diagnostics=1", base).href);
    await page.waitForFunction(
      () => Number(document.querySelector("canvas[data-engine]")?.dataset.simulationTime) > 0.1,
      null,
      { timeout: 60000 },
    );
    if (await page.getByTestId("help-dismiss").isVisible()) await page.getByTestId("help-dismiss").click();
    await page.getByRole("button", { name: "Réglages", exact: true }).click();
    await page.getByRole("button", { name: "Lumière", exact: true }).click();
    await page.getByTestId("quality").selectOption(quality);
    await page.keyboard.press("Escape");
    await page.mouse.move(5, 200);
    await page.waitForTimeout(60000);
    const frames = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const samples = [],
            started = performance.now();
          let last = started;
          function frame(now) {
            samples.push(now - last);
            last = now;
            if (now - started < 20000) requestAnimationFrame(frame);
            else {
              samples.shift();
              samples.sort((a, b) => a - b);
              resolve({
                count: samples.length,
                medianMs: samples[Math.floor(samples.length * 0.5)],
                p95Ms: samples[Math.floor(samples.length * 0.95)],
              });
            }
          }
          requestAnimationFrame(frame);
        }),
    );
    const state = await page.locator("canvas[data-engine]").evaluate((canvas) => ({ ...canvas.dataset }));
    await page.screenshot({ path: `${out}/${quality}.png` });
    await page.getByRole("button", { name: "Réglages", exact: true }).click();
    await page.getByRole("button", { name: "Debug", exact: true }).click();
    await page.waitForTimeout(1000);
    const diagnostics = JSON.parse(await page.locator('pre[aria-label="Rapport diagnostic"]').textContent());
    report.samples.push({ quality, frames, state, diagnostics });
    await writeFile(`${out}/review.json`, JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ quality, frames, cpu: diagnostics.cpu, gpu: diagnostics.gpu }));
    await page.close();
  }
} catch (error) {
  report.blocked = String(error);
  process.exitCode = 1;
} finally {
  await writeFile(`${out}/review.json`, JSON.stringify(report, null, 2));
  await browser.close();
}
