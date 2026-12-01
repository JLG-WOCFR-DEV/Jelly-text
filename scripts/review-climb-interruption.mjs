import { recipeOutput } from "./recipe-output.mjs";
// Listener integration test: simulate hidden-tab state explicitly; native movement remains UI-driven.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");
const out = process.argv[3] ?? recipeOutput("climb-interruption");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: false });
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
const report = { method: "Visibility state and event injected; movement through native keyboard input.", errors: [] };
page.on("pageerror", (e) => report.errors.push(String(e)));
const state = () => page.locator("canvas[data-engine]").evaluate((c) => ({ ...c.dataset }));
try {
  await page.goto("http://127.0.0.1:5273/scripts/review-climb.html?case=salon");
  await page.waitForSelector("#status[hidden]", { state: "attached", timeout: 60000 });
  const dismiss = page.getByTestId("help-dismiss");
  if (await dismiss.isVisible()) await dismiss.click();
  await page.getByRole("button", { name: "Incarner une mascotte", exact: true }).click();
  await page.keyboard.down("z");
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.climbing === "1");
  await page.keyboard.up("z");
  report.before = await state();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(350);
  report.after = await state();
  if (
    report.after.climbing !== "0" ||
    report.after.tool !== "move" ||
    Number(report.after.mascot.split(",")[1]) >= Number(report.before.mascot.split(",")[1])
  )
    throw new Error("Hidden-tab cleanup must release grip and resume gravity");
  if (report.errors.length) throw new Error("Browser errors");
} catch (e) {
  report.failure = String(e);
  process.exitCode = 1;
} finally {
  await writeFile(out + "/interruption.json", JSON.stringify(report, null, 2));
  await browser.close();
}
