import { recipeOutput } from "./recipe-output.mjs";
// Chrome/WebGPU: the final town, real keyboard walks and repeatable frame windows.
import { createRequire } from "node:module";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { townDocument, loadTownFixture, frameTownCamera, canvasState, walkTownTo } from "./town-review-kit.mjs";
import { TOWN_SCALE as K } from "../src/physics/town-layout.ts";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright-core");
const base = process.argv[2] ?? "http://127.0.0.1:5281/",
  out = process.argv[3] ?? recipeOutput("ville");
const layout = JSON.parse(await readFile(new URL("../assets/town/layout.json", import.meta.url), "utf8"));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: false,
  args: [
    "--disable-backgrounding-occluded-windows",
    "--disable-renderer-backgrounding",
    "--disable-background-timer-throttling",
  ],
});
const report = {
  base,
  browser: browser.version(),
  viewport: { width: 1280, height: 860 },
  errors: [],
  steps: [],
  walks: [],
  performance: [],
};
let page;
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
try {
  page = await browser.newPage({ viewport: report.viewport });
  page.on("pageerror", (e) => report.errors.push(String(e)));
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().includes("favicon")) report.errors.push(`${r.status()} ${r.url()}`);
  });
  await page.goto(base);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("jelly-coach-enabled", "0");
  });
  await page.reload();
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.p95, null, {
    timeout: 120000,
  });
  const dismiss = async () => {
    const h = page.getByTestId("help-dismiss");
    if (await h.isVisible()) await h.click();
  };
  await dismiss();
  const play = async () => {
    const r = page.getByRole("button", { name: "Reprendre", exact: true });
    if (await r.isVisible()) await r.click();
  };
  const shot = async (name, extra = {}) => {
    await page.screenshot({ path: join(out, name + ".jpg"), type: "jpeg", quality: 88 });
    const state = await canvasState(page);
    report.steps.push({ name, state, ...extra });
    console.log(name, state.mascot, state.p95);
    return state;
  };
  const fixture = (positions) => {
    const d = townDocument(),
      ghost = d.objects[0];
    d.fusionMode = "off";
    d.objects = positions.map((position, i) => ({
      ...structuredClone(ghost),
      id: `recipe-ghost-${i}`,
      companionId: `recipe-companion-${i}`,
      position,
    }));
    return d;
  };
  const enter = async (position) => {
    await loadTownFixture(page, fixture([position]));
    await dismiss();
    await play();
    await page.getByTestId("tool-explore").click();
    await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.tool === "explore");
  };
  const walk = async (target, options = {}) => {
    const trace = [];
    try {
      return await walkTownTo(page, target, { ...options, trace });
    } finally {
      report.walks.push({ target, trace });
    }
  };
  const done = async (id) =>
    page.evaluate((id) => JSON.parse(localStorage.getItem("jelly-challenges-v1") ?? "[]").includes(id), id);

  await page.getByTestId("settings").click();
  await page.locator(".panel-nav").getByRole("button", { name: "Scènes", exact: true }).click();
  await page.locator('[data-scene="town"]').click();
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () => {
      const s = document.querySelector("canvas[data-engine]")?.dataset;
      return s?.floor === "town" && s.p95;
    },
    null,
    { timeout: 120000 },
  );
  await play();
  await page.waitForTimeout(4500);
  await shot("01-mini-ville");
  for (const id of ["bakery", "patisserie", "tea", "hall", "tower"]) {
    const b = layout.buildings.find((b) => b.id === id);
    const target = [b.x, id === "tower" ? 0.23 : id === "patisserie" ? 0.17 : 0.14, b.z];
    const offset = id === "tower" ? [0.31, 0.16, 0.52] : id === "patisserie" ? [-0.18, 0.2, 0.34] : [0.17, 0.17, 0.34];
    const camera = { target, position: target.map((v, i) => v + offset[i]) };
    await frameTownCamera(page, camera);
    await shot(`signature-${id}`);
  }
  for (const id of ["house-8", "house-6", "house-1"]) {
    const b = layout.buildings.find((b) => b.id === id),
      target = [b.x, 0.14, b.z];
    await frameTownCamera(page, { target, position: [b.x + 0.17, 0.32, b.z + 0.34] });
    await shot(`variante-${id}`);
  }

  await enter([-0.63, 0.115, 0.1]);
  await walk([-0.49, 0.1], { tolerance: 0.012 });
  await page.waitForTimeout(300);
  const roof = await shot("02-promenade-toit");
  const highest = Math.max(...report.walks.at(-1).trace.map((p) => Number(p.mascot.split(",")[1])));
  assert(
    (highest - 0.036) / K >= layout.base.top + layout.wallHeight + layout.roofRise - 0.008,
    "the real keyboard walk reaches the roof ridge (climbing the wall first)",
  );
  report.roof = { highestCenter: highest, nominalHalfHeight: 0.036, state: roof };

  await enter([0.14, 0.115, -0.3]);
  await walk([0.34, -0.3], { tolerance: 0.012 });
  await page.waitForTimeout(300);
  await shot("03-pont-est-tablier");
  // The near post is at (.015, .264). Approach outside its footprint, then
  // turn onto the middle of the deck; all crossings still use real held keys.
  const route = [
    [0.54, -0.3],
    [0.45, -0.08],
    [0.45, 0.17],
    [0.043, 0.2],
    [0.043, 0.32],
    [-0.12, 0.32],
    [-0.32, 0.32],
  ];
  for (const [i, target] of route.entries()) {
    await walk(target, {
      hopOverObstacles: i > 0 && i < 4,
      tolerance: 0.015,
      stopWhen: i === 6 ? () => done("town-bridges") : undefined,
    });
    if (i === 4) await page.waitForTimeout(700);
    if (i === 5) {
      await page.waitForTimeout(300);
      await shot("04-pont-ouest-tablier");
    }
  }
  assert(await done("town-bridges"), "one continuous keyboard walk crosses both decks dry");
  await shot("05-deux-ponts-reussis");

  await enter([-0.2, 0.115, -0.04]);
  await walk([-0.2, -0.185]);
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem("jelly-challenges-v1") ?? "[]").includes("town-fountain"),
    null,
    { timeout: 12000 },
  );
  report.inPool = (await canvasState(page)).mascot;
  await shot("06-fontaine-statue");
  await page.keyboard.press("Escape");

  // The viewing direction is opposite the existing key light; no shader or light is changed.
  const light = townDocument().light,
    az = (light.azimuth * Math.PI) / 180,
    key = [Math.sin(az), Math.cos(az)];
  const viewAz = (-26 * Math.PI) / 180,
    direction = [Math.sin(viewAz), -Math.cos(viewAz)],
    f = layout.fountain;
  const camera = { position: [f.x + direction[0] * 0.22, 0.195, f.z + direction[1] * 0.22], target: [f.x, 0.154, f.z] };
  await frameTownCamera(page, camera);
  report.backlight = {
    light,
    cameraDirection: direction,
    horizontalDot: direction[0] * key[0] + direction[1] * key[1],
  };
  assert(report.backlight.horizontalDot < -0.6, "the camera is on the opposite side from the key light");
  await shot("07-statue-contre-jour", report.backlight);

  // Same camera, document quality, viewport and flavour. Three rolling 180-frame
  // windows, separated by 3.1 s, after eight seconds of warm-up, for each count.
  const positions = [
    [-0.08, 0.115, -0.08],
    [-0.42, 0.115, -0.02],
    [0.46, 0.115, -0.08],
    [0.03, 0.115, 0.2],
  ];
  for (const count of [1, 4]) {
    await loadTownFixture(page, fixture(positions.slice(0, count)));
    await play();
    await page.waitForTimeout(8000);
    const windows = [];
    for (let i = 0; i < 3; i++) {
      await page.waitForTimeout(3100);
      const s = await canvasState(page);
      assert(Number(s.bodyCount) === count, `${count} actual mascots`);
      assert(Number(s.frameSamples) === 180, "the performance window is full");
      windows.push({
        p95: Number(s.p95),
        median: Number(s.median),
        frameSamples: Number(s.frameSamples),
        simulationTime: s.simulationTime,
      });
    }
    // The middle window is the measure; one window may catch a hitch from elsewhere on the machine, never two.
    const sorted = windows.map((s) => s.p95).sort((a, b) => a - b),
      p95 = sorted[1],
      worst = sorted[2],
      median = windows.map((s) => s.median).sort((a, b) => a - b)[1];
    report.performance.push({
      mascots: count,
      quality: (await canvasState(page)).quality,
      p95,
      worst,
      median,
      windows,
    });
    await shot(`perf-${count}-mascottes`);
    assert(
      windows.filter((s) => s.p95 > 20).length <= 1,
      `${count} mascots: two windows over the 20 ms budget (${sorted.join(", ")} ms)`,
    );
  }
  report.perf = {
    p95: Math.max(...report.performance.map((s) => s.p95)),
    worst: Math.max(...report.performance.map((s) => s.worst)),
    median: report.performance.at(-1).median,
    frameSamples: 180,
  };
  assert(report.perf.p95 <= 20, `p95 ${report.perf.p95} ms exceeds the 20 ms budget`);
  assert(!report.errors.length, `browser errors: ${report.errors.join(" | ")}`);
} catch (e) {
  report.failure = String(e);
  if (page) {
    report.state = await canvasState(page);
    report.dom = await page.locator("body").innerText();
    await page.screenshot({ path: join(out, "failure.jpg"), type: "jpeg", quality: 85 });
  }
  throw e;
} finally {
  await writeFile(join(out, "review.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
