import { recipeOutput } from "./recipe-output.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5278/";
const out = process.argv[3] ?? recipeOutput("wave-controls");
await mkdir(out, { recursive: true });
const report = { steps: [], errors: [] };
const browser = await chromium.launch({ channel: "chrome", headless: false });
try {
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 860 }, reducedMotion: "no-preference" });
    page.on("pageerror", (e) => report.errors.push(String(e)));
    await page.goto(new URL("scripts/review-waves.html?mode=off", base).href);
    const canvas = page.locator("canvas[data-engine]");
    await page.waitForFunction(
      () => Number(document.querySelector("canvas[data-engine]")?.dataset.simulationTime) > 0.1,
    );
    if (await page.getByTestId("help-dismiss").isVisible()) await page.getByTestId("help-dismiss").click();
    await page.getByRole("button", { name: "Réglages", exact: true }).click();
    if (width <= 800) {
      await page.getByTestId("panel-section-menu").getByRole("button").click();
      await page.getByRole("menuitem", { name: "Lumière", exact: true }).click();
    } else await page.getByRole("button", { name: "Lumière", exact: true }).click();
    const group = page.getByRole("radiogroup", { name: "Machine à vagues" });
    const swell = group.getByRole("radio", { name: "Houle", exact: true });
    await swell.click();
    await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.waveMode === "swell");
    if ((await swell.getAttribute("aria-checked")) !== "true") throw new Error("Houle non annoncée");
    await page.screenshot({ path: join(out, `${width}-houle.png`) });
    await page.getByRole("button", { name: /^Annuler/ }).click();
    await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.waveMode === "off");
    const off = group.getByRole("radio", { name: "Arrêt", exact: true });
    await off.focus();
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.waveMode === "gentle");
    await group.getByRole("radio", { name: "Tempête", exact: true }).click();
    await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.waveMode === "storm");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.waveMode === "gentle");
    await page.waitForFunction(
      () =>
        document.querySelector('[data-testid="wave-mode-swell"]')?.disabled &&
        document.querySelector('[data-testid="wave-mode-storm"]')?.disabled,
    );
    await page.screenshot({ path: join(out, `${width}-mouvement-reduit.png`) });
    report.steps.push({
      width,
      undo: true,
      keyboard: true,
      reduced: true,
      state: await canvas.evaluate((c) => ({ ...c.dataset })),
    });
    await page.close();
  }
  if (report.errors.length) throw new Error("Erreurs navigateur");
} catch (error) {
  report.blocked = String(error);
  process.exitCode = 1;
} finally {
  await writeFile(join(out, "review.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
