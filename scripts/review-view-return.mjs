import { recipeOutput } from "./recipe-output.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const out = process.argv[2] ?? recipeOutput("view-return");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: false });
const report = { errors: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await page.goto("http://127.0.0.1:5273/scripts/review-view-return.html");
  await page.waitForSelector("#status[hidden]", { state: "attached", timeout: 90000 });
  const help = page.getByTestId("help-dismiss");
  if (await help.isVisible()) await help.click();
  await page.waitForTimeout(2500);
  await page.mouse.move(640, 520);
  await page.mouse.wheel(0, -520);
  await page.waitForTimeout(800);
  report.before = await page.evaluate(() => ({
    view: window.viewProbe,
    canvas: { ...document.querySelector("canvas[data-engine]").dataset },
  }));
  await page.screenshot({ path: out + "/01-zoom.jpg", type: "jpeg", quality: 75 });
  await page.setViewportSize({ width: 1279, height: 860 });
  await page.waitForTimeout(500);
  report.after = await page.evaluate(() => ({
    view: window.viewProbe,
    canvas: { ...document.querySelector("canvas[data-engine]").dataset },
  }));
  await page.screenshot({ path: out + "/02-apres-un-pixel.jpg", type: "jpeg", quality: 75 });
  report.ratio = report.after.view.distance / report.before.view.distance;
  console.log(JSON.stringify({ before: report.before.view, after: report.after.view, ratio: report.ratio }));
  if (Math.abs(report.ratio - 1) > 0.01)
    throw new Error("Le zoom choisi est perdu après une variation de largeur de 1 px");
} catch (e) {
  report.failure = String(e);
  throw e;
} finally {
  await writeFile(out + "/review.json", JSON.stringify(report, null, 2));
  await browser.close();
}
