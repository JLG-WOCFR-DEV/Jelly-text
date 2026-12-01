import { recipeOutput } from "./recipe-output.mjs";
// Bounded visual review of R3: the letter bath, paddling and swimming in Explorer.
// Usage: node scripts/review-bath.mjs [baseUrl] [outDir]
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5273/";
const out = process.argv[3] ?? recipeOutput("bath");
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
  await page.locator("button.scene-card", { hasText: "les lettres qui l’effleurent" }).click();
  await page.waitForTimeout(1500);
  await page.keyboard.press("Escape");
  const resume = page.getByRole("button", { name: "Reprendre" });
  if (await resume.isVisible().catch(() => false)) await resume.click();
  const state = () =>
    page.evaluate(() => {
      const c = document.querySelector("canvas[data-engine]");
      return {
        time: c.dataset.simulationTime,
        face: c.dataset.face ?? null,
        eaten: c.dataset.eaten ?? null,
        bodies: c.dataset.bodyCount,
        floating: c.dataset.floating ?? null,
        ripples: c.dataset.waterRipples ?? null,
        event: c.dataset.bodyEvent ?? null,
      };
    });
  const shot = async (name) => {
    await page.screenshot({ path: out + name + ".jpg", type: "jpeg", quality: 72 });
    report.steps.push({ name, ...(await state()) });
  };
  await page.mouse.move(5, 300);
  await page.waitForTimeout(1500);
  await shot("01-bain");
  await page.waitForTimeout(7000);
  await shot("02-apres-8s");
  await page.waitForTimeout(8000);
  await shot("03-apres-16s");
  // Swim: Explorer, hold D (right) then Space.
  await page.getByRole("button", { name: "Explorer" }).first().click();
  await page.waitForTimeout(800);
  await page.keyboard.down("d");
  await page.waitForTimeout(1800);
  await shot("04-nage");
  await page.keyboard.up("d");
  await page.keyboard.press(" ");
  await page.waitForTimeout(220);
  await shot("05-bond");
  await page.waitForTimeout(1500);
  await shot("06-retombee");
  report.errors = errors;
} finally {
  await writeFile(out + "review.json", JSON.stringify(report, null, 2));
  await browser.close();
}
