import { recipeOutput } from "./recipe-output.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const out = process.argv[2] ?? recipeOutput("furniture");
await mkdir(out, { recursive: true });
const report = { errors: [], steps: [] };
const browser = await chromium.launch({ channel: "chrome", headless: false });
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
try {
  for (const kind of ["seat", "table", "mobile"]) {
    const page = await browser.newPage({
      viewport: kind === "mobile" ? { width: 390, height: 844 } : { width: 1280, height: 860 },
      deviceScaleFactor: kind === "mobile" ? 2 : 1,
      hasTouch: kind === "mobile",
    });
    page.on("pageerror", (e) => report.errors.push(String(e)));
    await page.goto(`http://127.0.0.1:5273/scripts/review-furniture.html?case=${kind}`);
    await page.waitForSelector("#status[hidden]", { state: "attached", timeout: 90000 });
    const help = page.getByTestId("help-dismiss");
    if (await help.isVisible()) await help.click();
    await page.waitForTimeout(1800);
    const state = () => page.locator("canvas[data-engine]").evaluate((c) => ({ ...c.dataset }));
    const shot = async (name) => {
      await page.screenshot({ path: join(out, name + ".jpg"), type: "jpeg", quality: 80 });
      const value = await state();
      report.steps.push({ name, canvas: value });
      console.log(name, value.mascot);
      return value;
    };
    const advance = async (seconds) => {
      const start = Number((await state()).simulationTime);
      await page.waitForFunction(
        (target) => Number(document.querySelector("canvas[data-engine]").dataset.simulationTime) >= target,
        start + seconds,
        { timeout: 30000 },
      );
    };
    const point = await page.evaluate(() => window.furnitureCenter);
    await page.mouse.click(...point);
    const control = page.getByTestId("mascot-selection-explore");
    await control.waitFor({ state: "visible" });
    await shot(`${kind}-01-selection`);
    assert(
      (await control.textContent()) === "Incarner" && !(await control.isDisabled()),
      "selection must reveal a ready control action",
    );
    if (kind === "mobile") {
      assert(
        !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)),
        "mobile selection must fit",
      );
      await page.mouse.click(20, 250);
      assert(!(await control.isVisible()), "deselection hides the contextual action");
      await page.close();
      continue;
    }
    await control.click();
    await page.waitForFunction(() => document.querySelector("canvas[data-engine]").dataset.tool === "explore");
    assert(!(await control.isVisible()), "action hides while controlling");
    await page.keyboard.down("Shift");
    await page.keyboard.down("z");
    await advance(0.25);
    await page.keyboard.press(" ");
    await advance(0.45);
    await page.keyboard.up("z");
    await page.keyboard.up("Shift");
    await advance(1.2);
    const landed = await shot(`${kind}-02-atterrissage`),
      trace = await page.evaluate(() => window.furnitureTrace);
    const y = Number(landed.mascot.split(",")[1]);
    assert(y > (kind === "table" ? 0.115 : 0.12) && landed.grounded === "1", "native jump must land on furniture");
    assert(
      trace.some((x) => x[2] > 0.15) && trace.every((x) => x[5] === 0),
      "pure jump must reach furniture without climbing",
    );
    if (kind === "seat") {
      const before = await page.evaluate(() => window.furnitureTrace.length);
      await page.keyboard.press(" ");
      await advance(1.5);
      const again = await shot("seat-03-second-saut"),
        second = await page.evaluate((index) => window.furnitureTrace.slice(index), before);
      assert(
        second.some((x) => x[2] > 0.22) && Number(again.mascot.split(",")[1]) > 0.12 && again.grounded === "1",
        "a second jump starts on the seat and lands back on it",
      );
      report.secondJump = second;
    }
    await page.keyboard.press("Escape");
    await control.waitFor({ state: "visible" });
    report[kind + "Trace"] = trace;
    await page.close();
  }
  if (report.errors.length) throw new Error("browser error");
} catch (e) {
  report.failure = String(e);
  throw e;
} finally {
  await writeFile(join(out, "review.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
