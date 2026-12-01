import { recipeOutput } from "./recipe-output.mjs";
// Bounded visual review: drop a letter on the hero mascot and watch it being eaten.
// Usage: node scripts/review-eat.mjs [baseUrl] [outDir]
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5273/";
const out = process.argv[3] ?? recipeOutput("eat");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: false });
const report = { date: new Date().toISOString(), base, steps: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto(new URL("?decor=salon", base).href, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("canvas[data-engine]", { timeout: 60000 });
  await page.getByRole("button", { name: "Réglages" }).click();
  await page.getByRole("button", { name: "Scènes", exact: true }).click();
  await page.locator("button.scene-card", { hasText: "Un visage à déplacer" }).click();
  await page.waitForTimeout(1500);
  await page.keyboard.press("Escape");
  const state = () =>
    page.evaluate(() => {
      const c = document.querySelector("canvas[data-engine]");
      return {
        time: c.dataset.simulationTime,
        face: c.dataset.face ?? null,
        eaten: c.dataset.eaten ?? null,
        event: c.dataset.bodyEvent ?? null,
        hit: c.dataset.hit ?? null,
        bodies: c.dataset.bodyCount,
      };
    });
  const shot = async (name) => {
    await page.screenshot({ path: out + name + ".png" });
    report.steps.push({ name, ...(await state()) });
  };
  // Add one letter beside the mascot.
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await page.getByLabel("Texte à ajouter").fill("A");
  await page.getByTestId("add-text").click();
  await page.waitForTimeout(400);
  const resume = page.getByRole("button", { name: "Reprendre" });
  if (await resume.isVisible().catch(() => false)) await resume.click();
  await page.waitForTimeout(2500);
  await shot("01-lettre-a-cote");
  // Find the letter and the mascot by probing the canvas (press without moving: a tap).
  const box = await page.locator("canvas[data-engine]").boundingBox();
  const found = {};
  for (let gy = 0.25; gy <= 0.85 && Object.keys(found).length < 2; gy += 0.05)
    for (let gx = 0.1; gx <= 0.9; gx += 0.04) {
      const x = box.x + gx * box.width,
        y = box.y + gy * box.height;
      await page.mouse.move(x, y);
      await page.mouse.down();
      const hit = (await state()).hit;
      await page.mouse.up();
      if (hit && hit !== "miss" && !found[hit]) found[hit] = { x, y };
      if (Object.keys(found).length >= 2) break;
    }
  report.found = found;
  const ids = Object.keys(found)
    .map(Number)
    .sort((a, b) => a - b);
  if (ids.length >= 2) {
    const mascot = found[ids[0]],
      letter = found[ids[ids.length - 1]];
    // Lift the letter above the mascot and let go.
    await page.mouse.move(letter.x, letter.y);
    await page.mouse.down();
    const steps = 24;
    for (let k = 1; k <= steps; k++) {
      await page.mouse.move(
        letter.x + ((mascot.x - letter.x) * k) / steps,
        letter.y + ((mascot.y - 150 - letter.y) * k) / steps,
      );
      await page.waitForTimeout(25);
    }
    await page.waitForTimeout(150);
    await shot("02-au-dessus");
    await page.mouse.up();
    for (const [delay, name] of [
      [180, "03-chute"],
      [180, "04-miam"],
      [250, "05-avale"],
      [1200, "06-repue"],
    ]) {
      await page.waitForTimeout(delay);
      await shot(name);
    }
    // Close-up on the full mascot to read what it ate.
    await page.getByRole("button", { name: "Tout cadrer" }).click();
    await page.waitForTimeout(500);
    const frame = await page.locator("canvas[data-engine]").boundingBox();
    await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height / 2);
    for (let i = 0; i < 3; i++) {
      await page.mouse.wheel(0, -200);
      await page.waitForTimeout(60);
    }
    await page.waitForTimeout(800);
    await shot("07-gros-plan");
  }
  report.errors = errors;
} finally {
  await writeFile(out + "review.json", JSON.stringify(report, null, 2));
  await browser.close();
}
