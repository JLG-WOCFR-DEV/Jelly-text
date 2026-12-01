import { recipeOutput } from "./recipe-output.mjs";
// Bounded visual review of touch reactions and mood; same runtime as review-astra-material.mjs.
// Usage: node scripts/review-mood.mjs [baseUrl] [outDir]
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5273/";
const out = process.argv[3] ?? recipeOutput("mood");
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
  const resume = page.getByRole("button", { name: "Reprendre" });
  if (await resume.isVisible().catch(() => false)) await resume.click();
  await page.waitForTimeout(2500);
  const canvas = page.locator("canvas[data-engine]");
  const box = await canvas.boundingBox();
  const cx = box.x + box.width / 2,
    cy = box.y + box.height * 0.5;
  const state = () =>
    page.evaluate(() => {
      const c = document.querySelector("canvas[data-engine]");
      return {
        time: c.dataset.simulationTime,
        event: c.dataset.bodyEvent ?? null,
        face: c.dataset.face ?? null,
        taps: c.dataset.taps ?? null,
        caress: c.dataset.caress ?? null,
        reach: c.dataset.reach ?? null,
        p95: c.dataset.p95 ?? null,
      };
    });
  const shot = async (name) => {
    await page.screenshot({ path: out + name + ".png" });
    report.steps.push({ name, ...(await state()) });
  };
  await shot("01-calme");
  // Locate the mascot: the canvas reports the body under the pointer as data-reach.
  let target = null;
  for (const dy of [0, -0.08, 0.08, -0.16, 0.16])
    for (const dx of [0, -0.1, 0.1, -0.2, 0.2]) {
      if (target) break;
      await page.mouse.move(cx + dx * box.width, cy + dy * box.height);
      await page.waitForTimeout(120);
      if ((await state()).reach) target = { x: cx + dx * box.width, y: cy + dy * box.height };
    }
  report.target = target;
  // data-reach is the lean halo around a body; taps need the body itself.
  const tap = { x: cx, y: cy + box.height * 0.04 };
  report.tap = tap;
  if (target) {
    // Petting: slow passes across the body for about eight seconds.
    for (let pass = 0; pass < 16; pass++) {
      for (let k = 0; k <= 12; k++) {
        await page.mouse.move(target.x - 60 + (pass % 2 ? 120 - k * 10 : k * 10), target.y - 25 + Math.sin(k) * 4);
        await page.waitForTimeout(35);
        if (pass === 6 && k === 6) await shot("02-caresse");
      }
    }
    await shot("03-apres-caresse");
    // Boop, then a tickle.
    await page.mouse.click(tap.x, tap.y);
    await page.waitForTimeout(150);
    await shot("04-boop");
    await page.waitForTimeout(700);
    for (let i = 0; i < 3; i++) {
      await page.mouse.click(tap.x + i * 4, tap.y);
      report.steps.push({ name: `tap-${i}`, ...(await state()) });
      await page.waitForTimeout(140);
    }
    await shot("05-chatouille");
    await page.mouse.move(box.x + 30, box.y + box.height - 30);
  }
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Faire rebondir" }).first().click();
  await page.waitForTimeout(70);
  await shot("06-tassement");
  await page.waitForTimeout(260);
  await shot("07-envol");
  await page.waitForTimeout(2500);
  await shot("08-apres-rebond");
  const idle = Number(process.env.IDLE ?? 75000);
  await page.waitForTimeout(idle);
  await shot(`09-ennui-${Math.round(idle / 1000)}s`);
  report.errors = errors;
} finally {
  await writeFile(out + "review.json", JSON.stringify(report, null, 2));
  await browser.close();
}
