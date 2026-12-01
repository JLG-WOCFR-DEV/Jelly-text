import { recipeOutput } from "./recipe-output.mjs";
// Real pointer and keyboard check: furniture hops, the living-room basin, the plunge and the haul out.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5273/",
  out = process.argv[3] ?? recipeOutput("salon-basin");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: false });
const report = { base, errors: [], steps: [] };
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
const feet = (state) => Number(state.mascot.split(",")[1]);
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await page.goto(new URL("?decor=salon", base).href);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.mascot, { timeout: 90000 });
  const help = page.getByTestId("help-dismiss");
  if (await help.isVisible()) await help.click();
  await page.waitForTimeout(2000);
  const state = () => page.locator("canvas[data-engine]").evaluate((c) => ({ ...c.dataset }));
  const shot = async (name) => {
    await page.screenshot({ path: join(out, name + ".jpg"), type: "jpeg", quality: 82 });
    const value = await state();
    report.steps.push({
      name,
      mascot: value.mascot,
      floor: value.floor,
      grounded: value.grounded,
      floating: value.floating,
      paused: value.paused,
      tool: value.tool,
    });
    console.log(name, value.floor, value.mascot, value.floating);
    return value;
  };
  const hold = async (key, ms) => {
    await page.keyboard.down(key);
    await page.waitForTimeout(ms);
    await page.keyboard.up(key);
  };
  const play = async () => {
    const resume = page.getByRole("button", { name: "Reprendre", exact: true });
    if (await resume.isVisible()) await resume.click();
  };

  // 1. Default living room: walking into the sofa hops onto the seat.
  await play();
  await shot("01-salon");
  await page.getByTestId("tool-explore").click();
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]").dataset.tool === "explore");
  await hold("z", 1500);
  await page.waitForTimeout(600);
  const seat = await shot("02-bond-sur-assise");
  assert(feet(seat) > 0.12, "walking into the sofa lands the mascot on it");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);

  // 2. Add → Water basin keeps the living room.
  await page.getByTestId("open-add").click();
  await page.getByTestId("add-basin").click();
  await page.waitForTimeout(2500);
  const basin = await shot("03-salon-avec-bassin");
  assert(basin.floor === "salon-pool", "the basin settles in the living room");

  // 3. The plunge scene: the ghost waits on the sofa, hops into the water, then swims out.
  await page.getByRole("button", { name: "Réglages", exact: true }).click();
  await page.getByRole("button", { name: "Scènes", exact: true }).click();
  await page.locator('[data-scene="plunge"]').click();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(2500);
  await play();
  await page.waitForTimeout(800);
  const waiting = await shot("04-plongeon-attente");
  assert(waiting.floor === "salon-pool" && feet(waiting) > 0.12, "the ghost starts on the sofa seat");
  await page.getByTestId("tool-explore").click();
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]").dataset.tool === "explore");
  await hold("s", 1400);
  await page.waitForTimeout(1000);
  const splash = await shot("05-plouf");
  {
    const [sx, , sz] = splash.mascot.split(",").map(Number);
    assert(Math.hypot(sx / 0.3, sz / 0.215) < 1, "stepping off the seat lands the ghost in the water");
  }
  await hold("s", 6000);
  await page.waitForTimeout(800);
  const out1 = await shot("06-sortie-du-bassin");
  const [x, , z] = out1.mascot.split(",").map(Number);
  assert(Math.hypot(x / 0.3, z / 0.215) > 1, "swimming to the edge hauls the ghost out of the water");
  assert(!report.errors.length, "no browser error");
} catch (e) {
  report.failure = String(e);
  throw e;
} finally {
  await writeFile(join(out, "review.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
