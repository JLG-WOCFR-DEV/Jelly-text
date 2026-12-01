import { recipeOutput } from "./recipe-output.mjs";
// Real Chrome check: liquid-glass menus stay readable, and the ghost walks into J until it becomes a chimera.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5273/",
  out = process.argv[3] ?? recipeOutput("chimere");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: false });
const report = { base, errors: [], steps: [] };
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await page.goto(new URL("?decor=salon", base).href);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("jelly-coach-enabled", "0");
  });
  await page.reload();
  await page.waitForSelector("#status[hidden]", { state: "attached", timeout: 90000 });
  await page.waitForTimeout(1500);
  const resume = page.getByRole("button", { name: "Reprendre", exact: true });
  if (await resume.isVisible()) await resume.click();
  const state = () => page.locator("canvas[data-engine]").evaluate((c) => ({ ...c.dataset }));
  const shot = async (name, extra = {}) => {
    await page.screenshot({ path: join(out, name + ".jpg"), type: "jpeg", quality: 84 });
    report.steps.push({ name, ...extra });
    console.log(name, JSON.stringify(extra));
  };

  // Glass: computed styles and contrast of the text over the tint.
  const glass = await page.locator(".shell .toolbar").evaluate((node) => {
    const s = getComputedStyle(node);
    return {
      backdrop: s.backdropFilter || s.webkitBackdropFilter,
      background: s.backgroundImage.slice(0, 40),
      color: s.color,
    };
  });
  report.glass = glass;
  assert(/blur/.test(glass.backdrop), "the toolbar is frosted glass");
  await shot("01-barre-verre-accueil", glass);
  {
    const dismiss = page.getByTestId("help-dismiss");
    if (await dismiss.isVisible()) await dismiss.click();
  }
  await page.getByTestId("open-add").click();
  await page.waitForTimeout(140);
  await shot("02-ajouter-rebond");
  await page.waitForTimeout(400);
  await shot("03-ajouter-verre");
  await page.keyboard.press("Escape");
  await page.getByTestId("settings").click();
  await page.locator(".panel-nav").getByRole("button", { name: "Mascotte", exact: true }).click();
  await page.waitForTimeout(500);
  await shot("04-panneau-verre");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // Chimera: set J five centimetres to the ghost's right (Studio → Position), then let them stick.
  await page.getByTestId("open-studio").click();
  await page.waitForTimeout(300);
  await page
    .getByTestId("object-list")
    .getByRole("button", { name: /^Lettre J/ })
    .click();
  await page.waitForTimeout(200);
  await page.getByTestId("position-x").fill("1.2");
  await page.getByTestId("position-z").fill("0");
  await page.getByTestId("apply-position").click();
  await page.waitForTimeout(300);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  const play = page.getByRole("button", { name: "Reprendre", exact: true });
  if (await play.isVisible()) await play.click();
  let grafted = null;
  for (let i = 0; i < 30 && !grafted; i++) {
    await page.waitForTimeout(200);
    const s = await state();
    if (Number(s.grafts) > 0) grafted = s;
  }
  if (!grafted) {
    const s = await state();
    await shot("05-echec", {
      tool: s.tool,
      tethers: s.tethers,
      grafts: s.grafts,
      undo: await page.getByTestId("undo").getAttribute("title"),
    });
  }
  assert(grafted, "J laid against the ghost becomes part of it");
  await page.waitForTimeout(300);
  // Walk the chimera away: the J comes along.
  await page.keyboard.down("ArrowLeft");
  await page.waitForTimeout(400);
  await page.keyboard.up("ArrowLeft");
  await shot("05-chimere", { grafts: grafted.grafts });
  await page.keyboard.down("ArrowLeft");
  await page.waitForTimeout(1600);
  await page.keyboard.up("ArrowLeft");
  await page.waitForTimeout(500);
  const carried = await state();
  await shot("06-chimere-promenade", { grafts: carried.grafts, mascot: carried.mascot });
  assert(Number(carried.grafts) === 1, "the grafted J follows the ghost the other way");
  assert(!report.errors.length, "no browser error");
} catch (e) {
  report.failure = String(e);
  throw e;
} finally {
  await writeFile(join(out, "review.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
