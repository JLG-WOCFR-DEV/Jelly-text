import { recipeOutput } from "./recipe-output.mjs";
// Diagnostic loop: detect an unrequested rewind/replaced canvas through the public UI.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const base = process.argv[2] ?? "https://jelly-text-playground.jewoc.chatgpt.site/";
const out = process.argv[3] ?? recipeOutput("scene-return");
await mkdir(out, { recursive: true });
const report = { base, errors: [], steps: [], navigations: 0 };
const browser = await chromium.launch({ channel: "chrome", headless: false });
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
page.on("pageerror", (e) => report.errors.push(String(e)));
page.on("framenavigated", (frame) => {
  if (frame === page.mainFrame()) report.navigations++;
});
const state = () => page.locator("canvas[data-engine]").evaluate((c) => ({ ...c.dataset }));
const shot = async (name) => {
  const canvas = await state();
  await page.screenshot({ path: join(out, name + ".jpg"), type: "jpeg", quality: 75 });
  report.steps.push({ name, canvas });
  console.log(
    name,
    JSON.stringify({
      time: canvas.simulationTime,
      pose: canvas.mascot,
      paused: canvas.paused,
      gesture: canvas.gesture,
    }),
  );
  return canvas;
};
try {
  await page.goto(new URL("?decor=salon", base).href);
  await page.waitForSelector("canvas[data-engine]", { timeout: 60000 });
  await page.waitForSelector("#status[hidden]", { state: "attached", timeout: 60000 });
  const help = page.getByTestId("help-dismiss");
  if (await help.isVisible()) await help.click();
  await page.getByRole("button", { name: "Réglages", exact: true }).click();
  await page.getByRole("button", { name: "Scènes", exact: true }).click();
  await page.locator("button.scene-card", { hasText: "Un visage à déplacer" }).click();
  await page.keyboard.press("Escape");
  const resume = page.getByRole("button", { name: "Reprendre", exact: true });
  if (await resume.isVisible()) await resume.click();
  await page.waitForTimeout(2500);
  await shot("00-mascotte");
  let last = Number((await state()).simulationTime),
    moved = false;
  for (const [x, y] of [
    [640, 430],
    [640, 490],
    [640, 540],
    [640, 590],
    [590, 490],
    [690, 490],
  ]) {
    const before = await state();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y - 70, { steps: 12 });
    await page.waitForTimeout(100);
    const held = await state();
    await page.mouse.up();
    await page.waitForTimeout(300);
    const after = await shot(`01-glisser-${x}-${y}`);
    report.steps.at(-1).before = before;
    report.steps.at(-1).held = held;
    if (Number(after.simulationTime) + 0.01 < last) throw new Error("Unrequested simulation rewind after drag");
    last = Number(after.simulationTime);
    if (before.mascot !== after.mascot && held.tool === "move") {
      moved = true;
      break;
    }
  }
  report.moved = moved;
  await page.getByTestId("tool-move").click();
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(640, 500);
    await page.mouse.down();
    await page.mouse.move(700, 430, { steps: 15 });
    await page.waitForTimeout(250);
    await page.mouse.up();
    await page.waitForTimeout(500);
    const after = await shot(`02-malaxer-${i}`);
    if (Number(after.simulationTime) + 0.01 < last) throw new Error("Unrequested simulation rewind after kneading");
    last = Number(after.simulationTime);
  }
  for (let i = 0; i < 4; i++) {
    await page.setViewportSize({ width: 1280 - i * 10, height: 860 - i * 10 });
    await page.waitForTimeout(500);
    const after = await shot(`03-redimensionner-${i}`);
    if (Number(after.simulationTime) + 0.01 < last) throw new Error("Unrequested simulation rewind after resize");
    last = Number(after.simulationTime);
  }
  await page.waitForTimeout(5000);
  await shot("04-repos");
  if (report.errors.length) throw new Error("browser error");
} catch (e) {
  report.failure = String(e);
  throw e;
} finally {
  await writeFile(join(out, "review.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
