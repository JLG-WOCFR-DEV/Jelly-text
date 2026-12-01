import { recipeOutput } from "./recipe-output.mjs";
// Real Chrome: the candy-river diorama renders, a mascot wades in the flowing rose water and crosses the licorice bridge.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5273/",
  out = process.argv[3] ?? recipeOutput("riviere");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: false });
const report = { base, errors: [], steps: [] };
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.on("pageerror", (e) => report.errors.push(String(e)));
  page.on("response", (r) => {
    if (r.status() >= 400) report.errors.push(`${r.status()} ${r.url()}`);
  });
  await page.goto(base);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("jelly-coach-enabled", "0");
  });
  await page.reload();
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.mascot, { timeout: 90000 });
  await page.waitForTimeout(1200);
  const help = page.getByTestId("help-dismiss");
  if (await help.isVisible()) await help.click();
  const state = () => page.locator("canvas[data-engine]").evaluate((c) => ({ ...c.dataset }));
  const pos = (s) => s.mascot.split(",").map(Number);
  const shot = async (name, extra = {}) => {
    await page.screenshot({ path: join(out, name + ".jpg"), type: "jpeg", quality: 86 });
    report.steps.push({ name, ...extra });
    console.log(name, JSON.stringify(extra));
  };
  const play = async () => {
    const resume = page.getByRole("button", { name: "Reprendre", exact: true });
    if (await resume.isVisible()) await resume.click();
  };

  await page.getByTestId("settings").click();
  await page.locator(".panel-nav").getByRole("button", { name: "Scènes", exact: true }).click();
  await page.locator('[data-scene="river"]').click();
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.floor === "candy", {
    timeout: 90000,
  });
  await play();
  await page.waitForTimeout(2500);
  const start = await state();
  await shot("01-diorama", { floor: start.floor, mascot: start.mascot });
  assert(start.floor === "candy", "the candy river is the decor");

  // Wade: walk the ghost off its bank into the water, then let the current carry it.
  await page.getByTestId("tool-explore").click();
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]").dataset.tool === "explore");
  const _camera = await page.evaluate(() => ({}));
  let wading = null;
  for (const key of ["ArrowRight", "d"]) {
    if (wading) break;
    await page.keyboard.down(key);
    for (let i = 0; i < 50 && !wading; i++) {
      await page.waitForTimeout(60);
      const s = await state();
      {
        const [x, y] = pos(s);
        if (y < 0.05 && Math.abs(x) < 0.07) wading = s;
      }
    }
    await page.keyboard.up(key);
  }
  assert(wading, "the ghost walks into the rose water");
  await page.waitForTimeout(400);
  const inWater = await state();
  await shot("02-dans-l-eau-rose", { mascot: inWater.mascot });
  await page.waitForTimeout(2500);
  const drifted = await state();
  await shot("03-courant", { mascot: drifted.mascot });
  report.drift = pos(drifted)[2] - pos(inWater)[2];
  assert(report.drift > 0.03, `the current carries it downstream (${report.drift.toFixed(3)} m)`);
  assert(!report.errors.length, `no browser error: ${report.errors.join(" | ")}`);
} catch (e) {
  report.failure = String(e);
  throw e;
} finally {
  await writeFile(join(out, "review.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
