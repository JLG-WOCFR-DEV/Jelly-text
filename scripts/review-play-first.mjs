import { recipeOutput } from "./recipe-output.mjs";
// Real pointer and keyboard check of the play-first controls: arrows embody at once, one touch tool, compact pad.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5273/",
  out = process.argv[3] ?? recipeOutput("play-first");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: false });
const report = { base, errors: [], steps: [] };
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
async function open(options) {
  const page = await browser.newPage(options);
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await page.goto(new URL("?decor=salon", base).href);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector("#status[hidden]", { state: "attached", timeout: 90000 });
  await page.waitForTimeout(1500);
  const resume = page.getByRole("button", { name: "Reprendre", exact: true });
  if (await resume.isVisible()) await resume.click();
  return page;
}
const state = (page) => page.locator("canvas[data-engine]").evaluate((c) => ({ ...c.dataset }));
const shot = async (page, name) => {
  await page.screenshot({ path: join(out, name + ".jpg"), type: "jpeg", quality: 82 });
  const s = await state(page);
  const undo = await page.getByTestId("undo").getAttribute("title");
  report.steps.push({ name, tool: s.tool, mascot: s.mascot, gesture: s.gesture, undo });
  console.log(name, s.tool, s.mascot, undo);
  return s;
};
/** Tap candidate points until one lands on a jelly shape (a tap only selects and pokes). */
async function findLetter(page) {
  for (const y of [560, 600, 640, 520])
    for (let x = 420; x <= 900; x += 30) {
      await page.mouse.move(x, y);
      await page.mouse.down();
      const hit = (await state(page)).hit;
      await page.mouse.up();
      if (hit && /^\d+$/.test(hit)) return { x, y, hit };
    }
  throw new Error("no letter under the probe grid");
}
try {
  const page = await open({ viewport: { width: 1280, height: 860 } });
  const welcome = await page.getByTestId("help-compact").textContent();
  assert(welcome.includes("Flèches") && welcome.includes("Appui long"), "welcome leads with playing and touching");
  await shot(page, "01-accueil");
  assert(!(await page.getByTestId("tool-deform").count()), "one touch tool in the toolbar");
  await page.getByTestId("help-dismiss").click();

  // Touch: a quick drag grabs and throws, a long press then drag places.
  const letter = await findLetter(page);
  report.letter = letter;
  await page.mouse.move(letter.x, letter.y);
  await page.mouse.down();
  await page.mouse.move(letter.x + 40, letter.y - 60, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(900);
  const grabbed = await shot(page, "02-glisser-lancer");
  assert(
    /Attraper la gelée/.test(grabbed.undo ?? (await page.getByTestId("undo").getAttribute("title"))),
    "a quick drag grabs the jelly",
  );
  const again = await findLetter(page);
  await page.mouse.move(again.x, again.y);
  await page.mouse.down();
  await page.waitForTimeout(520);
  assert((await state(page)).gesture === "lift", "a held press lifts before moving");
  await page.mouse.move(again.x - 50, again.y, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  const _placed = await shot(page, "03-appui-long-deplacer");
  assert(
    /Déplacer un objet/.test(await page.getByTestId("undo").getAttribute("title")),
    "a long press then drag places the shape",
  );

  // Keyboard plays at once: no click on Incarner.
  await page.mouse.click(40, 700);
  await page.waitForTimeout(300);
  const before = (await state(page)).mascot;
  await page.keyboard.down("ArrowUp");
  await page.waitForTimeout(1100);
  await page.keyboard.up("ArrowUp");
  await page.waitForTimeout(300);
  const walking = await shot(page, "04-fleche-sans-clic");
  assert(walking.tool === "explore" && walking.mascot !== before, "an arrow embodies the mascot and walks");
  const pad = page.getByTestId("explore-pad");
  const box = await pad.boundingBox();
  report.desktopPad = box;
  assert(
    box && box.height < 90 && !(await page.getByTestId("explore-forward").isVisible()),
    "desktop pad is a one-line reminder",
  );
  // Touching a shape leaves Incarner.
  const third = await findLetter(page).catch(() => null);
  if (third) {
    const s = await state(page);
    report.touchExit = s.tool;
    assert(s.tool === "move", "touching a shape returns to the touch tool");
  }
  await page.close();

  // Touch screen: the full pad appears.
  const phone = await open({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  });
  const dismiss = phone.getByTestId("help-dismiss");
  if (await dismiss.isVisible()) await dismiss.click();
  await phone.getByTestId("tool-explore").click();
  await phone.waitForFunction(() => document.querySelector("canvas[data-engine]").dataset.tool === "explore");
  await phone.waitForTimeout(400);
  await shot(phone, "05-mobile-commandes");
  assert(await phone.getByTestId("explore-forward").isVisible(), "touch screens get the direction pad");
  assert(
    !(await phone.evaluate(() => document.documentElement.scrollWidth > innerWidth)),
    "no horizontal scroll on the phone",
  );
  await phone.close();
  assert(!report.errors.length, "no browser error");
} catch (e) {
  report.failure = String(e);
  throw e;
} finally {
  await writeFile(join(out, "review.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
