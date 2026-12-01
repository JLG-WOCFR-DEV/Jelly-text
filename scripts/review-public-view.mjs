import { recipeOutput } from "./recipe-output.mjs";
// Black-box check of the deployed build. Pair with verify-public-view.py for image evidence.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const base = process.argv[2] ?? "https://jelly-text-playground.jewoc.chatgpt.site/";
const out = process.argv[3] ?? recipeOutput("public-view");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: false });
const report = { base, errors: [], states: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await page.goto(new URL("?decor=salon", base).href);
  await page.waitForSelector("#status[hidden]", { state: "attached", timeout: 90000 });
  const help = page.getByTestId("help-dismiss");
  if (await help.isVisible()) await help.click();
  await page.getByRole("button", { name: "Réglages", exact: true }).click();
  await page.getByRole("button", { name: "Scènes", exact: true }).click();
  await page.locator("button.scene-card", { hasText: "Un visage à déplacer" }).click();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(2500);
  const pause = page.getByRole("button", { name: "Pause", exact: true });
  if (await pause.isVisible()) await pause.click();
  await page.mouse.move(640, 520);
  await page.mouse.wheel(0, -300);
  await page.waitForTimeout(700);
  for (const [name, width] of [
    ["avant", 1280],
    ["apres", 1279],
  ]) {
    if (width !== 1280) {
      await page.setViewportSize({ width, height: 860 });
      await page.waitForTimeout(400);
    }
    await page.screenshot({ path: `${out}/${name}.png` });
    report.states.push({ name, canvas: await page.locator("canvas[data-engine]").evaluate((c) => ({ ...c.dataset })) });
  }
  report.script = await page.locator('script[type="module"]').getAttribute("src");
  if (report.errors.length) throw new Error("public browser error");
} catch (e) {
  report.failure = String(e);
  throw e;
} finally {
  await writeFile(out + "/review.json", JSON.stringify(report, null, 2));
  await browser.close();
}
