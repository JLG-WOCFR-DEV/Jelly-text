import { recipeOutput } from "./recipe-output.mjs";
// Bounded browser recipe. Uses the existing Portly preview; never starts a server.
// node scripts/review-waves.mjs [url] [output-directory]
// SCENE="Grosses vagues" reviews the delivered demo; WAVES=swell uses the controlled fixture.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5278/";
const out = process.argv[3] ?? recipeOutput("waves");
await mkdir(out, { recursive: true });
const report = {
  date: new Date().toISOString(),
  base,
  steps: [],
  errors: [],
  mobile: "Viewport simulé, pas un appareil réel.",
};
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: false });
  for (const viewport of [
    { width: 1280, height: 860 },
    { width: 390, height: 844 },
  ]) {
    const page = await browser.newPage({ viewport });
    page.on("pageerror", (error) => report.errors.push(String(error)));
    const fixture = process.env.WAVES
      ? new URL(
          `scripts/review-waves.html?mode=${process.env.WAVES}&bodies=${process.env.BODIES ?? "3"}&view=${process.env.VIEW ?? "front"}`,
          base,
        ).href
      : base;
    await page.goto(fixture, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("canvas[data-engine]", { timeout: 60000 });
    const understood = page.getByRole("button", { name: "Compris", exact: true });
    if (await understood.isVisible()) await understood.click();
    if (!process.env.WAVES) {
      await page.getByRole("button", { name: "Réglages", exact: true }).click();
      if (viewport.width <= 800) {
        await page.getByTestId("panel-section-menu").getByRole("button").click();
        await page.getByRole("menuitem", { name: "Scènes", exact: true }).click();
      } else await page.getByRole("button", { name: "Scènes", exact: true }).click();
      await page.locator("button.scene-card", { hasText: process.env.SCENE ?? "Au fil de l’eau" }).click();
      await page.waitForTimeout(1500);
      await page.keyboard.press("Escape");
    }
    const resume = page.getByRole("button", { name: "Reprendre", exact: true });
    if (await resume.isVisible()) await resume.click();
    await page.waitForFunction(
      () => Number(document.querySelector("canvas[data-engine]")?.dataset.simulationTime ?? 0) > 0.1,
      null,
      { timeout: 60000 },
    );
    const quickClose = page.getByTestId("help-dismiss");
    if (await quickClose.isVisible()) await quickClose.click();
    await page.waitForTimeout(2500);
    const state = () => page.locator("canvas[data-engine]").evaluate((canvas) => ({ ...canvas.dataset }));
    const shot = async (name) => {
      const filename = `${viewport.width}-${name}.png`;
      await page.screenshot({ path: join(out, filename) });
      report.steps.push({ filename, viewport, state: await state() });
    };
    await shot("face");
    if (process.env.WAVES)
      for (let i = 0; i < 6; i++) {
        await page.waitForTimeout(450);
        await shot(`propagation-${i}`);
      }
    const box = await page.locator("canvas[data-engine]").boundingBox();
    // Orbit in empty space; same gesture on both viewports.
    await page.mouse.move(box.x + box.width * 0.18, box.y + box.height * 0.82);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.23, box.y + box.height * 0.8, { steps: 20 });
    await page.mouse.up();
    await page.waitForTimeout(700);
    await shot("trois-quarts");
    await page.getByTestId("tool-move").click();
    let target = null;
    for (let y = 0.35; y <= 0.7 && !target; y += 0.045)
      for (let x = 0.25; x <= 0.75; x += 0.045) {
        const px = box.x + x * box.width,
          py = box.y + y * box.height;
        await page.mouse.move(px, py);
        await page.mouse.down();
        const hit = (await state()).hit;
        await page.mouse.up();
        if (hit && /^\d+$/.test(hit)) {
          target = { x: px, y: py, hit };
          break;
        }
      }
    report.steps.push({ viewport, target });
    if (!target) throw new Error(`Aucune gelée trouvée à ${viewport.width}px`);
    await page.mouse.move(target.x, target.y);
    await page.mouse.down();
    for (let i = 1; i <= 30; i++) {
      await page.mouse.move(target.x + (box.width * 0.12 * i) / 30, target.y);
      await page.waitForTimeout(25);
    }
    await shot("sillage-traine");
    await page.mouse.up();
    for (const delay of [200, 700, 1200]) {
      await page.waitForTimeout(delay);
      await shot(`sillage-${delay}`);
    }
    if (process.env.WAVES) {
      // The device can be on any side after orbit: probe only non-jelly hits.
      let machine = null;
      for (let y = 0.35; y < 0.9 && !machine; y += 0.035)
        for (let x = 0.04; x < 0.96; x += 0.035) {
          const px = box.x + x * box.width,
            py = box.y + y * box.height;
          await page.mouse.move(px, py);
          await page.mouse.down();
          const hit = (await state()).hit;
          // Cancel all probes; only the identified device gets a real tap below.
          await page.keyboard.press("Escape");
          await page.mouse.up();
          if (hit === "wave-machine") {
            machine = { x: px, y: py };
            break;
          }
        }
      if (!machine) throw new Error("Caisson introuvable pour le test du tap");
      const before = (await state()).waveMode;
      await page.mouse.click(machine.x, machine.y);
      await page.waitForTimeout(250);
      const changed = (await state()).waveMode;
      if (changed === before) throw new Error("Le tap ne change pas le mode");
      await page.getByRole("button", { name: /^Annuler/ }).click();
      await page.waitForTimeout(250);
      if ((await state()).waveMode !== before) throw new Error("Annuler ne restaure pas le mode");
      report.steps.push({ machineTap: { before, changed, undone: true }, viewport });
    }
    await page.close();
  }
} catch (error) {
  report.blocked = String(error);
  process.exitCode = 1;
} finally {
  await writeFile(join(out, "review.json"), JSON.stringify(report, null, 2));
  await browser?.close();
}
