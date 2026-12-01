import { recipeOutput } from "./recipe-output.mjs";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const out = process.argv[3] ?? recipeOutput("dive");
await mkdir(out, { recursive: true });
const report = { steps: [], errors: [], cycles: [] },
  browser = await chromium.launch({ channel: "chrome", headless: false });
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
page.on("pageerror", (e) => report.errors.push(String(e)));
const state = () =>
  page.evaluate(() => ({
    canvas: { ...document.querySelector("canvas[data-engine]").dataset },
    bubbles: window.freeProbe,
    memory: window.gpuMemory,
  }));
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
async function load(query = "") {
  await page.goto("http://127.0.0.1:5273/scripts/review-dive.html" + query);
  await page.waitForSelector("#status[hidden]", { state: "attached", timeout: 60000 });
  const close = page.getByTestId("help-dismiss");
  if (await close.isVisible()) await close.click();
  await page.waitForTimeout(1800);
}
async function resume() {
  const b = page.getByRole("button", { name: "Reprendre", exact: true });
  if (await b.isVisible()) await b.click();
}
async function pause() {
  const b = page.getByRole("button", { name: "Pause", exact: true });
  if (await b.isVisible()) await b.click();
  await page.waitForTimeout(100);
}
async function panel(name) {
  const tab = page.getByRole("button", { name, exact: true });
  if (!(await tab.isVisible())) await page.getByRole("button", { name: "Réglages", exact: true }).click();
  await tab.click();
}
async function shot(name) {
  const s = await state();
  await page.screenshot({ path: join(out, name + ".jpg"), type: "jpeg", quality: 90 });
  report.steps.push({ name, ...s });
  return s;
}
async function advance(seconds) {
  const target = Number((await state()).canvas.simulationTime) + seconds;
  await page.waitForFunction(
    (t) => Number(document.querySelector("canvas[data-engine]").dataset.simulationTime) >= t,
    target,
    { timeout: 30000 },
  );
}
try {
  await load();
  await panel("Export");
  await page.getByTestId("animation-record").click();
  await page.keyboard.press("Escape");
  for (let attempt = 0; attempt < 4; attempt++) {
    await resume();
    await page.waitForFunction(
      () => {
        const s = document.querySelector("canvas[data-engine]").dataset;
        return Number(s.freeBubbles) > 0 || s.paused === "1";
      },
      null,
      { timeout: 15000 },
    );
    if (Number((await state()).canvas.freeBubbles) > 0) break;
  }
  await pause();
  const first = await shot("01-sortie-du-corps");
  assert(first.bubbles.count > 0 && first.bubbles.count <= 12, "The dive must actually emit visible free bubbles");
  await resume();
  await advance(0.2);
  await pause();
  const rising = await shot("02-remontee");
  assert(
    rising.bubbles.states.some((b) => first.bubbles.states.some((a) => a.id === b.id && b.y > a.y)),
    "An emitted bubble must actually rise",
  );
  await resume();
  await page.waitForFunction(
    (before) => Number(document.querySelector("canvas[data-engine]").dataset.bubblePops) > before,
    Number(first.canvas.bubblePops),
  );
  await pause();
  await shot("03-eclatement");
  await resume();
  await page.waitForFunction(
    () => Number(document.querySelector("canvas[data-engine]").dataset.simulationTime) >= 10.05,
  );
  await panel("Export");
  const download = page.waitForEvent("download");
  await page.getByTestId("animation-stop-record").click();
  await (await download).saveAs(join(out, "plongee.jelly-clip.json"));
  report.replays = [];
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => {
      window.diveRuns.length = 0;
    });
    await page.getByTestId("animation-play").click();
    await page.waitForFunction(
      () => document.querySelector('[data-testid="animation-panel"]').dataset.mode === "playing",
    );
    await page.waitForFunction(
      () => document.querySelector('[data-testid="animation-panel"]').dataset.mode === "free",
      null,
      { timeout: 60000 },
    );
    const run = await page.evaluate(() =>
      window.diveRuns.reduce((best, r) => (r.length > best.length ? r : best), []).slice(0, 2400),
    );
    assert(
      run.length === 2400 && run.some((r) => r.bubbles.bubbles.length > 0) && run.some((r) => r.bubbles.pops > 0),
      "Replays must include emission and popping",
    );
    report.replays.push({
      samples: run.length,
      sha256: createHash("sha256").update(JSON.stringify(run)).digest("hex"),
      maxBubbles: Math.max(...run.map((r) => r.bubbles.bubbles.length)),
      pops: run.at(-1).bubbles.pops,
    });
  }
  assert(
    report.replays[0].sha256 === report.replays[1].sha256,
    "Two replays must reproduce bubbles, body positions and water energy exactly",
  );
  await load("?resource=1");
  await resume();
  await page.waitForTimeout(4500);
  await pause();
  await panel("Lumière");
  const change = async (floor) => {
    await page.getByTestId("floor").selectOption(floor);
    await page.waitForFunction((f) => document.querySelector("canvas[data-engine]").dataset.floor === f, floor);
    await page.waitForTimeout(70);
  };
  await change("wood");
  await change("pool");
  await page.waitForTimeout(400);
  const baseline = (await state()).memory;
  for (let i = 0; i < 50; i++) {
    await change("wood");
    await change("pool");
    report.cycles.push((await state()).memory);
  }
  report.resourceBaseline = baseline;
  const last = report.cycles.at(-1);
  assert(
    Object.keys(baseline).every((k) => baseline[k] === null || last[k] <= baseline[k]),
    "Fifty basin cycles must not grow GPU resource counts",
  );
  assert(
    report.cycles.every((m) => Object.keys(baseline).every((k) => baseline[k] === null || m[k] <= baseline[k])),
    "Resource counts must remain bounded during the cycles",
  );
  await shot("04-cinquante-cycles");
  assert(!report.errors.length, "No browser errors");
} catch (e) {
  report.failure = String(e);
  report.failureState = await state().catch(() => null);
  process.exitCode = 1;
  console.error(e);
  await page.screenshot({ path: join(out, "failure.jpg") }).catch(() => {});
} finally {
  await writeFile(join(out, "review.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
