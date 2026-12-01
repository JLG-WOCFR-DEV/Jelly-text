import { recipeOutput } from "./recipe-output.mjs";
// Bounded recipe against Portly's existing server. Native UI input; production runtime.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5273/";
const out = process.argv[3] ?? recipeOutput("climb");
await mkdir(out, { recursive: true });
const report = { base, steps: [], errors: [] };
const browser = await chromium.launch({ channel: "chrome", headless: false });
const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
const page = await context.newPage();
page.on("pageerror", (error) => report.errors.push(String(error)));
const state = () => page.locator("canvas[data-engine]").evaluate((c) => ({ ...c.dataset }));
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
const shot = async (name) => {
  const s = await state();
  await page.screenshot({ path: join(out, name + ".jpg"), type: "jpeg", quality: 80 });
  report.steps.push({ name, state: s });
  console.log(name, s.mascot, "climbing", s.climbing);
  return s;
};
async function load(kind) {
  await page.goto(new URL(`scripts/review-climb.html?case=${kind}`, base).href);
  await page.waitForSelector("canvas[data-engine]", { timeout: 60000 });
  await page.waitForSelector("#status[hidden]", { state: "attached", timeout: 60000 });
  const dismiss = page.getByTestId("help-dismiss");
  if (await dismiss.isVisible()) await dismiss.click();
  await page.waitForTimeout(2200);
  const resume = page.getByRole("button", { name: "Reprendre", exact: true });
  if (await resume.isVisible()) await resume.click();
}
async function advance(seconds) {
  const start = Number((await state()).simulationTime);
  await page.waitForFunction(
    (target) => Number(document.querySelector("canvas[data-engine]")?.dataset.simulationTime) >= target,
    start + seconds,
    { timeout: 30000 },
  );
}
async function enter() {
  await page.getByRole("button", { name: "Incarner une mascotte", exact: true }).click();
  await page.waitForTimeout(250);
}
async function panel() {
  await page.getByRole("button", { name: "Réglages", exact: true }).click();
  await page.getByRole("button", { name: "Export", exact: true }).click();
}
try {
  if (!process.env.CLIP_ONLY) {
    await load("salon");
    await enter();
    await page.keyboard.down("z");
    await advance(1.3);
    await page.keyboard.up("z");
    assert((await shot("01-mur-montee")).climbing === "1", "Salon wall must climb");
    const held = (await state()).mascot;
    await advance(0.3);
    assert((await state()).mascot === held, "Releasing direction must hold the wall");
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    const paused = await state();
    await page.waitForTimeout(500);
    assert(
      (await state()).simulationTime === paused.simulationTime && (await state()).mascot === paused.mascot,
      "Pause must freeze position",
    );
    await page.getByRole("button", { name: "Reprendre", exact: true }).click();
    // Focus remains on a toolbar button: refocus canvas through an ordinary click in empty space.
    await page.locator("canvas").focus();
    await page.keyboard.press(" ");
    await advance(0.08);
    assert((await shot("02-saut-mural")).climbing === "0", "Space must detach");
    await page.keyboard.press("Escape");
    await advance(0.3);
    assert((await state()).tool === "move" && (await state()).climbing === "0", "Escape must exit");

    await load("block");
    await enter();
    await page.keyboard.down("z");
    await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.climbing === "1");
    await page.keyboard.up("z");
    await shot("03-bloc-montee");
    await page.keyboard.down("z");
    await page.waitForFunction(() => {
      const s = document.querySelector("canvas[data-engine]")?.dataset;
      return s?.grounded === "1" && s.climbing === "0" && Number(s.mascot?.split(",")[1]) > 0.08;
    });
    await page.keyboard.up("z");
    const lip = await shot("04-rebord");
    assert(Number(lip.mascot.split(",")[1]) > 0.08, "Block lip must be cleared");

    await load("post");
    await enter();
    await page.keyboard.down("z");
    await advance(0.9);
    await page.keyboard.up("z");
    assert((await shot("05-poteau")).climbing === "1", "Posts must climb");
    // Record the native tab result; automation may keep background pages visible.
    const other = await page.context().newPage();
    await other.bringToFront();
    await page.waitForTimeout(250);
    await other.close();
    await page.bringToFront();
    await advance(0.3);
    report.nativeTabState = await state();
    // Edge-case listener integration test. This is explicitly separate from native input QA.
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await advance(0.3);
    assert((await state()).climbing === "0" && (await state()).tool === "move", "Window blur must release grip");

    await load("squeeze");
    await enter();
    await page.keyboard.down("z");
    await advance(0.8);
    await page.keyboard.up("z");
    await shot("06-passage-etroit");
    await page.keyboard.press("Escape");
    for (const kind of ["ramp", "water", "dry"]) {
      await load(kind);
      await enter();
      await page.keyboard.down("z");
      await advance(1.2);
      await page.keyboard.up("z");
      assert((await shot("07-exclusion-" + kind)).climbing === "0", `${kind} must exclude climbing`);
    }
    // Compare real keyboard and pointer-pad running on an unobstructed lateral axis.
    const distances = [];
    for (const mode of ["walk", "run", "pad"]) {
      await load("block");
      await enter();
      const _start = Number((await state()).mascot.split(",")[0]);
      if (mode === "pad") {
        // Keyboard activation of the same hold button used by touch.
        await page.getByTestId("explore-run").focus();
        await page.keyboard.down("Enter");
        await page.keyboard.down("d");
      } else {
        if (mode === "run") await page.keyboard.down("Shift");
        await page.keyboard.down("d");
      }
      await advance(1.2);
      const end = await shot("08-vitesse-" + mode);
      assert(end.running === (mode === "walk" ? "0" : "1"), "The requested running control must reach the body");
      const distance = await page.evaluate(() => {
        const samples = window.climbTraces.at(-1).filter((p) => p[5] > 0.5),
          first = samples[0];
        const last = samples.find((p) => p[0] >= first[0] + 0.8 - 1e-6);
        return Math.abs(last[1] - first[1]);
      });
      distances.push(distance);
      await page.keyboard.up("d");
      await page.keyboard.up("Shift");
      await page.keyboard.up("Enter");
    }
    assert(
      distances[1] > distances[0] * 1.7 && Math.abs(distances[2] / distances[1] - 1) < 0.1,
      "Keyboard and pad running must double travel",
    );
    report.distances = distances;
  }

  await load("salon");
  await panel();
  await page.getByTestId("animation-record").click();
  await page.keyboard.press("Escape");
  await enter();
  await page.keyboard.down("Shift");
  await page.keyboard.down("z");
  await advance(1.1);
  await page.keyboard.up("z");
  await page.keyboard.up("Shift");
  await page.keyboard.press(" ");
  await advance(0.15);
  await shot("09-clip-saut");
  await page.keyboard.press("Escape");
  await advance(8.8);
  await panel();
  const download = page.waitForEvent("download");
  await page.getByTestId("animation-stop-record").click();
  await (await download).saveAs(join(out, "course-escalade.jelly-clip.json"));
  const traces = [];
  for (let pass = 0; pass < 2; pass++) {
    await page.evaluate(() => {
      window.climbTraces.length = 0;
    });
    await page.getByTestId("animation-play").click();
    await page.waitForFunction(
      () => document.querySelector('[data-testid="animation-panel"]')?.dataset.mode === "playing",
    );
    await page.waitForFunction(
      () => document.querySelector('[data-testid="animation-panel"]')?.dataset.mode === "free",
      null,
      { timeout: 60000 },
    );
    traces.push(
      await page.evaluate(() =>
        window.climbTraces.reduce((longest, run) => (run.length > longest.length ? run : longest), []),
      ),
    );
    await shot(`10-relecture-${pass + 1}`);
  }
  // Interactive frames may resume after restore. Keep just the clip's forward run.
  report.replays = traces.map((trace) => trace.filter((p) => p[0] <= 10));
  report.replayMaxError =
    report.replays[0].length === report.replays[1].length
      ? Math.max(...report.replays[0].flatMap((p, i) => p.map((n, k) => Math.abs(n - report.replays[1][i][k]))))
      : null;
  assert(
    report.replays[0].length > 1000 && report.replayMaxError !== null && report.replayMaxError <= 1e-6,
    "Two production replays must match at 1e-6",
  );
  assert(report.errors.length === 0, "No browser errors");
} catch (error) {
  report.failure = String(error);
  report.failureState = await state().catch(() => null);
  report.replayProbe = await page.evaluate(() => window.replayProbe).catch(() => null);
  report.failureUI = await page
    .locator("body")
    .ariaSnapshot()
    .catch(() => "");
  process.exitCode = 1;
  console.error(error);
  console.log(report.replayProbe);
  await page.screenshot({ path: join(out, "failure.jpg") }).catch(() => {});
} finally {
  await writeFile(join(out, "review.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
