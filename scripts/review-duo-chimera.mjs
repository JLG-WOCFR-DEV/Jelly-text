import { recipeOutput } from "./recipe-output.mjs";
// Real Chrome: in Duo, the candy pressed against the jelly becomes a second head; both faces stay, and the pair walks as one.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5273/",
  out = process.argv[3] ?? recipeOutput("duo-chimera");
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
  await page.waitForTimeout(1200);
  const help = page.getByTestId("help-dismiss");
  if (await help.isVisible()) await help.click();
  const state = () => page.locator("canvas[data-engine]").evaluate((c) => ({ ...c.dataset }));
  const shot = async (name, extra = {}) => {
    await page.screenshot({ path: join(out, name + ".jpg"), type: "jpeg", quality: 84 });
    report.steps.push({ name, ...extra });
    console.log(name, JSON.stringify(extra));
  };
  const play = async () => {
    const resume = page.getByRole("button", { name: "Reprendre", exact: true });
    if (await resume.isVisible()) await resume.click();
  };

  await page.getByTestId("settings").click();
  await page.locator(".panel-nav").getByRole("button", { name: "Scènes", exact: true }).click();
  await page.locator('[data-scene="duo"]').click();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1500);
  await play();
  await shot("01-duo");
  // Press the candy against the jelly (Studio → Position), then wait.
  await page.getByTestId("open-studio").click();
  await page.waitForTimeout(300);
  const rows = page.getByTestId("object-list").getByRole("button");
  const names = await rows.allTextContents();
  report.objects = names;
  await page.getByTestId("object-list").getByRole("button", { name: /· 2$/ }).click();
  await page.getByTestId("position-x").fill("0.6");
  await page.getByTestId("position-z").fill("0");
  await page.getByTestId("apply-position").click();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  await play();
  let grafted = null;
  for (let i = 0; i < 40 && !grafted; i++) {
    await page.waitForTimeout(200);
    const s = await state();
    if (Number(s.grafts) > 0) grafted = s;
  }
  await page.waitForTimeout(900);
  await shot("02-chimere-deux-visages", {
    grafts: grafted?.grafts,
    undo: await page.getByTestId("undo").getAttribute("title"),
  });
  assert(grafted, "the candy pressed against the jelly becomes its second head");
  // Walk the two-headed creature.
  const before = (await state()).mascot;
  await page.keyboard.down("ArrowDown");
  await page.waitForTimeout(1400);
  await page.keyboard.up("ArrowDown");
  await page.waitForTimeout(500);
  const after = await state();
  await shot("03-chimere-promenade", { grafts: after.grafts, before, after: after.mascot, tool: after.tool });
  assert(
    after.tool === "explore" && after.mascot !== before && Number(after.grafts) === 1,
    "the two-headed chimera walks as one",
  );
  assert(!report.errors.length, "no browser error");
} catch (e) {
  report.failure = String(e);
  throw e;
} finally {
  await writeFile(join(out, "review.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
