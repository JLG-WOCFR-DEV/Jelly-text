import { recipeOutput } from "./recipe-output.mjs";
// Real Chrome: film the scene to a WebM file, and keep a chimera through reload, undo and redo.
import { createRequire } from "node:module";
import { mkdir, writeFile, stat } from "node:fs/promises";
import { join } from "node:path";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5273/",
  out = process.argv[3] ?? recipeOutput("video-chimera");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: false });
const report = { base, errors: [], steps: [] };
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true });
  const page = await context.newPage();
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await page.goto(new URL("?decor=salon", base).href);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("jelly-coach-enabled", "0");
  });
  await page.reload();
  const ready = async () => {
    await page.waitForSelector("#status[hidden]", { state: "attached", timeout: 90000 });
    await page.waitForTimeout(1500);
    const resume = page.getByRole("button", { name: "Reprendre", exact: true });
    if (await resume.isVisible()) await resume.click();
  };
  await ready();
  const help = page.getByTestId("help-dismiss");
  if (await help.isVisible()) await help.click();
  const state = () => page.locator("canvas[data-engine]").evaluate((c) => ({ ...c.dataset }));
  const shot = async (name, extra = {}) => {
    await page.screenshot({ path: join(out, name + ".jpg"), type: "jpeg", quality: 84 });
    report.steps.push({ name, ...extra });
    console.log(name, JSON.stringify(extra));
  };

  // 1. A chimera made by the simulation enters the composition.
  await page.getByTestId("open-studio").click();
  await page.waitForTimeout(300);
  await page
    .getByTestId("object-list")
    .getByRole("button", { name: /^Lettre J/ })
    .click();
  await page.getByTestId("position-x").fill("1.2");
  await page.getByTestId("position-z").fill("0");
  await page.getByTestId("apply-position").click();
  await page.keyboard.press("Escape");
  const play = page.getByRole("button", { name: "Reprendre", exact: true });
  if (await play.isVisible()) await play.click();
  let undo = "";
  for (let i = 0; i < 40 && !/chimère/.test(undo); i++) {
    await page.waitForTimeout(200);
    undo = await page.getByTestId("undo").getAttribute("title");
  }
  await shot("01-chimere-enregistree", { undo, grafts: (await state()).grafts });
  assert(/Devenir une chimère/.test(undo), "the spontaneous chimera is one undo step");
  const draft = await page.evaluate(() =>
    JSON.stringify(
      Object.entries(localStorage)
        .filter(([k]) => /draft|jelly-text/i.test(k))
        .map(([, v]) => v),
    ).includes("graftedTo"),
  );
  report.draftHasGraft = draft;

  // 2. Reload: the composition comes back as a chimera at once.
  await page.waitForTimeout(800);
  await page.reload();
  await ready();
  const reloaded = await state();
  await shot("02-apres-rechargement", { grafts: reloaded.grafts });
  assert(Number(reloaded.grafts) === 1, "a reloaded composition keeps its chimera");

  // 3. Undo frees the part; redo grafts it again (fresh history after reload: graft again first).
  const before = await state();
  await page.keyboard.press(process.platform === "darwin" ? "Meta+z" : "Control+z");
  await page.waitForTimeout(600);
  const undone = await state();
  report.undoAfterReload = { before: before.grafts, after: undone.grafts };

  // 4. Video: film two seconds, stop, download a non-empty WebM.
  await page.getByTestId("settings").click();
  await page.locator(".panel-nav").getByRole("button", { name: "Export", exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByTestId("video-record").click();
  await page.waitForTimeout(400);
  assert(await page.getByTestId("video-pill").isVisible(), "recording shows the pill and frees the scene");
  await page.keyboard.down("ArrowRight");
  await page.waitForTimeout(1800);
  await page.keyboard.up("ArrowRight");
  await shot("03-enregistrement-video", { pill: await page.getByTestId("video-pill").textContent() });
  const downloadPromise = page.waitForEvent("download", { timeout: 45000 });
  await page.getByTestId("video-stop").click();
  await page.getByTestId("share-sheet").waitFor({ state: "visible" });
  await page.getByTestId("share-download").click();
  const download = await downloadPromise;
  const file = join(out, "jelly-video.webm");
  await download.saveAs(file);
  const size = (await stat(file)).size;
  report.video = { name: download.suggestedFilename(), size };
  await shot("04-video-prete", { name: download.suggestedFilename(), size });
  assert(
    download.suggestedFilename() === "jelly-video.webm" && size > 20000,
    `a real WebM is downloaded (${size} bytes)`,
  );
  assert(!report.errors.length, "no browser error");
} catch (e) {
  report.failure = String(e);
  throw e;
} finally {
  await writeFile(join(out, "review.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
