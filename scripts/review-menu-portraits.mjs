import { recipeOutput } from "./recipe-output.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const phase = process.argv[2] ?? "after",
  base = process.argv[3] ?? "http://127.0.0.1:5273/";
const out = process.argv[4] ?? recipeOutput("menu-portraits");
await mkdir(out, { recursive: true });
const report = { phase, base, errors: [] },
  browser = await chromium.launch({ channel: "chrome", headless: false });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await page.goto(new URL("?decor=salon", base).href);
  await page.waitForSelector("#status[hidden]", { state: "attached", timeout: 90000 });
  const help = page.getByTestId("help-dismiss");
  if (await help.isVisible()) await help.click();
  await page.getByRole("button", { name: "Réglages", exact: true }).click();
  await page.getByRole("button", { name: "Scènes", exact: true }).click();
  await page.locator("button.scene-card", { hasText: "Un visage à déplacer" }).click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${out}/scenes.jpg`, type: "jpeg", quality: 88 });
  await page.getByRole("button", { name: "Mascotte", exact: true }).click();
  await page.locator(".mascot-panel details > summary").click();
  await page.locator(".expression-board").scrollIntoViewIfNeeded();
  await page.locator(".expression-board").screenshot({ path: `${out}/expressions.png` });
  await page.locator(".mascot-reaction").scrollIntoViewIfNeeded();
  await page.locator(".mascot-reaction").screenshot({ path: `${out}/reaction.png` });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await page.screenshot({ path: `${out}/ajouter.jpg`, type: "jpeg", quality: 88 });
  if (phase !== "before") {
    const shape = page.getByTestId("add-mascot-shape");
    for (const value of ["drop", "mochi", "cloud", "bunny", "star", "ghost"]) {
      await shape.selectOption(value);
      const icon = page.getByTestId("add-mascot").locator("svg");
      if ((await icon.getAttribute("data-shape")) !== value) throw new Error("add portrait must follow shape");
      await icon.screenshot({ path: `${out}/forme-${value}.png` });
    }
    await page.getByTestId("add-mascot").click();
    await page.getByTestId("mascot-shape").selectOption("bunny");
    await page.waitForFunction(() => document.querySelector(".mascot-reaction svg")?.dataset.shape === "bunny");
    await page.screenshot({ path: `${out}/mascotte-lapin.jpg`, type: "jpeg", quality: 88 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator(".mascot-reaction").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/mobile.jpg`, type: "jpeg", quality: 88 });
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
      throw new Error("mobile overflow");
  }
  report.asset = await page.locator('script[type="module"]').last().getAttribute("src");
  if (report.errors.length) throw new Error("browser errors");
} catch (e) {
  report.failure = String(e);
  throw e;
} finally {
  await writeFile(`${out}/review.json`, JSON.stringify(report, null, 2));
  await browser.close();
}
