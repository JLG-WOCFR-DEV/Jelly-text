import { recipeOutput } from "./recipe-output.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { townDocument, loadTownFixture, canvasState, walkTownTo } from "./town-review-kit.mjs";
import { checkGpu } from "./review-gpu.mjs";
import { captureFailureState } from "./review-failure.mjs";
import { TOWN } from "../src/physics/town-layout.ts";
import { TOWN_ART } from "../src/physics/town-art.ts";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5281/",
  out = process.argv[3] ?? recipeOutput("town-challenges");
await mkdir(out, { recursive: true });
const gpu = checkGpu();
console.log("Machine avant recette :", JSON.stringify(gpu));
const browser = await chromium.launch({
  channel: "chrome",
  headless: false,
  args: [
    "--disable-backgrounding-occluded-windows",
    "--disable-renderer-backgrounding",
    "--disable-background-timer-throttling",
  ],
});
const report = { base, gpu, errors: [], steps: [], walks: [] };
let page;
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
try {
  page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.on("pageerror", (e) => report.errors.push(String(e)));
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().includes("favicon")) report.errors.push(`${r.status()} ${r.url()}`);
  });
  await page.goto(base);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("jelly-coach-enabled", "1");
  });
  const fixture = (position) => {
    const d = townDocument();
    d.objects = [d.objects[0]];
    d.objects[0].position = position;
    d.objects[0].parameters.adhesion = 0.55;
    d.fusionMode = "off";
    return d;
  };
  const enter = async (position) => {
    await loadTownFixture(page, fixture(position));
    const help = page.getByTestId("help-dismiss");
    if (await help.isVisible()) await help.click();
    const resume = page.getByRole("button", { name: "Reprendre", exact: true });
    if (await resume.isVisible()) await resume.click();
    await page.getByTestId("tool-explore").click();
    await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.tool === "explore");
  };
  const done = async (id) =>
    page.evaluate((id) => JSON.parse(localStorage.getItem("jelly-challenges-v1") ?? "[]").includes(id), id);
  const shot = async (name) => {
    await page.screenshot({ path: join(out, name + ".jpg"), type: "jpeg", quality: 88 });
    const state = await canvasState(page);
    report.steps.push({ name, state, cue: await page.getByTestId("coach-bubble").getAttribute("data-cue") });
    console.log(name, state.mascot);
  };
  const toast = async (id, name) => {
    await page
      .locator(`[data-testid="coach-bubble"][data-cue="challenge-${id}"]`)
      .waitFor({ state: "visible", timeout: 15000 });
    assert(await done(id), `${id} is recorded by real gameplay`);
    await shot(name);
  };
  const walk = async (target, goal, hopOverObstacles = false) => {
    const trace = [];
    try {
      await walkTownTo(page, target, { trace, hopOverObstacles, stopWhen: goal ? () => done(goal) : undefined });
    } finally {
      report.walks.push({ target, trace });
      console.log("walk", target, trace.at(-1));
    }
  };

  await enter([0.06, 0.115, -0.28]);
  await page
    .getByText("Monte sur un toit : avance contre une maison.", { exact: true })
    .waitFor({ state: "visible", timeout: 10000 });
  const hintState = await canvasState(page);
  assert(
    hintState.tool === "explore" && !!hintState.transaction,
    "the decor hint appears while Incarner owns its transaction",
  );
  report.hint = {
    tool: hintState.tool,
    transaction: hintState.transaction,
    seen: await page.evaluate(() => JSON.parse(localStorage.getItem("jelly-coach-v1") ?? "[]")),
  };
  await shot("01-indice-toit-pendant-incarnation");
  await walk([0.06, -0.4], "town-tower");
  await toast("town-tower", "02-tour-toast");

  await enter([-0.2, 0.115, -0.04]);
  assert(
    (await page.getByTestId("coach-bubble").getAttribute("data-cue")) !== "town-roof",
    "a seen town hint never repeats",
  );
  // Stop in the water band, clear of the statue's plate. The old point was only 14 mm from that plate at world scale;
  // a long frame and the last bit of motion could leave the mascot on it, where bathing never completes.
  const bathRadius = (TOWN_ART.fountain.plateRadius + TOWN.fountain.radius - TOWN.fountain.rimThickness) / 2;
  report.fountainTarget = [TOWN.fountain.x, TOWN.fountain.z + bathRadius];
  await walk(report.fountainTarget);
  await toast("town-fountain", "03-fontaine-toast");

  await enter([0.14, 0.115, -0.3]);
  // Walk around the entry post at (.015, .264) before turning onto the deck.
  const route = [
    [0.54, -0.3],
    [0.45, -0.08],
    [0.45, 0.17],
    [0.043, 0.2],
    [0.043, 0.32],
    [-0.32, 0.32],
  ];
  for (const [i, target] of route.entries()) {
    await walk(target, "town-bridges", i > 0 && i < 4);
    if (i === 4) await page.waitForTimeout(700);
  }
  await toast("town-bridges", "04-deux-ponts-toast");
  const perf = await canvasState(page);
  report.perf = { p95: perf.p95, median: perf.median, frameSamples: perf.frameSamples };
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await page.getByTestId("settings").click();
  await page.locator(".panel-nav").getByRole("button", { name: "Mascotte", exact: true }).click();
  assert(
    (await page.getByTestId("challenges-town-count").textContent()) === "3 / 4",
    "the town section counts the three daytime goals and keeps the new night goal pending",
  );
  assert(
    (await page.getByTestId("challenges-count").textContent()) === "0 / 10",
    "the living room count remains separate",
  );
  await page.getByTestId("challenges-town-count").scrollIntoViewIfNeeded();
  await shot("05-compteurs");
  report.completed = await page.evaluate(() => JSON.parse(localStorage.getItem("jelly-challenges-v1") ?? "[]"));
  assert(!report.errors.length, report.errors.join(" | "));
} catch (e) {
  report.failure = String(e);
  try {
    report.failureState = await captureFailureState(browser, out);
  } catch (error) {
    report.failureState = { diagnosticError: String(error) };
  }
  if (page) {
    report.state = await canvasState(page);
    report.storage = await page.evaluate(() =>
      Object.fromEntries(Object.entries(localStorage).filter(([k]) => !k.includes("draft"))),
    );
    report.dom = await page.locator("body").innerText();
    await page.screenshot({ path: join(out, "failure.jpg"), type: "jpeg", quality: 85 });
  }
  throw e;
} finally {
  await writeFile(join(out, "review.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
