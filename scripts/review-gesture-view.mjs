import { recipeOutput } from "./recipe-output.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const out = process.argv[2] ?? recipeOutput("gesture-view");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: false });
const report = { cases: [], errors: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await page.goto("http://127.0.0.1:5273/scripts/review-view-return.html");
  await page.waitForSelector("#status[hidden]", { state: "attached", timeout: 90000 });
  const help = page.getByTestId("help-dismiss");
  if (await help.isVisible()) await help.click();
  await page.waitForTimeout(2500);
  const pause = page.getByRole("button", { name: "Pause", exact: true });
  if (await pause.isVisible()) await pause.click();
  for (const [i, name] of ["tool-move"].entries()) {
    await page.getByTestId(name).click();
    await page.mouse.move(640, 520);
    await page.mouse.wheel(0, -250);
    await page.waitForTimeout(600);
    const before = await page.evaluate(() => window.viewProbe);
    await page.mouse.move(...before.center);
    await page.mouse.down();
    await page.mouse.move(before.center[0] + 5, before.center[1] - 5, { steps: 3 });
    await page.waitForTimeout(250);
    const active = await page.locator("canvas[data-engine]").evaluate((c) => c.dataset.gesture);
    if (active !== "active") throw new Error("The probe must actually hold the mascot");
    await page.setViewportSize({ width: 1279 - i, height: 860 });
    await page.waitForTimeout(250);
    const after = await page.evaluate(() => window.viewProbe);
    await page.screenshot({ path: out + `/${i}-pendant.jpg`, type: "jpeg", quality: 75 });
    await page.mouse.up();
    const ratio = after.distance / before.distance;
    report.cases.push({ name, before, after, ratio, active });
    console.log(name, JSON.stringify({ ratio, before: before.distance, after: after.distance }));
  }
  const chosen = await page.evaluate(() => window.viewProbe);
  await page.getByRole("button", { name: "Tout cadrer", exact: true }).click();
  await page.waitForTimeout(400);
  report.explicitFrame = { before: chosen, after: await page.evaluate(() => window.viewProbe) };
  if (Math.abs(report.explicitFrame.after.distance - report.explicitFrame.before.distance) < 0.01)
    throw new Error("Tout cadrer doit rester disponible explicitement");
  if (report.cases.some((x) => Math.abs(x.ratio - 1) > 0.01)) throw new Error("La vue se recadre pendant le geste");
} catch (e) {
  report.failure = String(e);
  throw e;
} finally {
  await writeFile(out + "/review.json", JSON.stringify(report, null, 2));
  await browser.close();
}
