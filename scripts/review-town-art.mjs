import { recipeOutput } from "./recipe-output.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { canvasState, focusTownPoint } from "./town-review-kit.mjs";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5281/",
  out = process.argv[3] ?? recipeOutput("town-art"),
  group = process.argv[4] ?? "houses";
const layout = JSON.parse(await readFile(new URL("../assets/town/layout.json", import.meta.url), "utf8"));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
    channel: "chrome",
    headless: false,
    args: [
      "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding",
      "--disable-background-timer-throttling",
    ],
  }),
  report = { base, group, errors: [], steps: [] };
let page;
try {
  page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.on("pageerror", (e) => report.errors.push(String(e)));
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().includes("favicon")) report.errors.push(`${r.status()} ${r.url()}`);
  });
  await page.goto(base);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("jelly-coach-enabled", "0");
  });
  await page.reload();
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.p95, null, {
    timeout: 120000,
  });
  const help = page.getByTestId("help-dismiss");
  if (await help.isVisible()) await help.click();
  await page.getByTestId("settings").click();
  await page.locator(".panel-nav").getByRole("button", { name: "Scènes", exact: true }).click();
  await page.locator('[data-scene="town"]').click();
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () => {
      const s = document.querySelector("canvas[data-engine]")?.dataset;
      return s?.floor === "town" && s.p95;
    },
    null,
    { timeout: 120000 },
  );
  const resume = page.getByRole("button", { name: "Reprendre", exact: true });
  if (await resume.isVisible()) await resume.click();
  await page.waitForTimeout(4500);
  const shot = async (name) => {
    await page.screenshot({ path: join(out, `chrome-${name}.jpg`), type: "jpeg", quality: 88 });
    const state = await canvasState(page);
    report.steps.push({ name, state });
    console.log(name, state.p95, state.mascot);
  };
  await shot("ensemble");
  const s = await canvasState(page);
  report.perf = { p95: s.p95, median: s.median, frameSamples: s.frameSamples };
  const ids =
    group === "houses"
      ? ["house-8", "house-6", "house-1"]
      : group === "signatures"
        ? ["bakery", "patisserie", "tea", "hall", "tower"]
        : [];
  for (const id of ids) {
    const b = layout.buildings.find((b) => b.id === id);
    await focusTownPoint(
      page,
      [b.x, layout.base.top + b.h + layout.roofRise + 0.045, b.z],
      b.kind === "tower" ? -1800 : -2400,
    );
    await shot(id);
  }
  if (report.errors.length) throw new Error(report.errors.join(" | "));
} catch (e) {
  report.failure = String(e);
  if (page) {
    report.dom = await page.locator("body").innerText();
    await page.screenshot({ path: join(out, "chrome-failure.jpg"), type: "jpeg", quality: 85 });
  }
  throw e;
} finally {
  await writeFile(join(out, "art-review.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
