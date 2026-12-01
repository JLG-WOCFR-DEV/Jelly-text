// Fresh-browser recipe fixtures use the app's validated draft format. Gameplay uses real keys.
import { sceneForUI } from "../src/ui/fixtures.ts";
import { validateScene } from "../src/app/scene.ts";
import { TOWN_SCALE as K } from "../src/physics/town-layout.ts";
// Recipes speak in town-plan units (assets/town/layout.json); the playable town is K times larger.
const world = ([x, y, z]) => [x * K, y * K, z * K];
export const townDocument = () => sceneForUI("town");
export const canvasState = (page) => page.locator("canvas[data-engine]").evaluate((c) => ({ ...c.dataset }));
let fixtureSequence = 0;
const seededPages = new WeakSet();
export async function loadTownFixture(page, document) {
  document.name = `Recette ville ${++fixtureSequence}`;
  document.objects = document.objects.map((object) => ({ ...object, position: world(object.position) }));
  document.text = document.objects
    .filter((object) => object.char !== "blob")
    .map((object) => object.char)
    .join("");
  document = validateScene(document);
  if (!seededPages.has(page)) {
    await page.addInitScript(() => {
      const seed = sessionStorage.getItem("jelly-recipe-seed");
      if (seed) localStorage.setItem("jelly-text-draft-v1", seed);
    });
    seededPages.add(page);
  }
  await page.evaluate((doc) => sessionStorage.setItem("jelly-recipe-seed", JSON.stringify(doc)), document);
  await page.reload();
  await page.waitForFunction(
    () => {
      const s = document.querySelector("canvas[data-engine]")?.dataset;
      return s?.floor === "town" && s.p95;
    },
    null,
    { timeout: 120000 },
  );
  if (document.objects.length === 1) {
    await page.waitForFunction(
      (position) => {
        const value = document.querySelector("canvas[data-engine]")?.dataset.mascot;
        if (!value) return false;
        const [x, , z] = value.split(",").map(Number);
        return Math.hypot(x - position[0], z - position[2]) < 0.04;
      },
      document.objects[0].position,
      { timeout: 120000 },
    );
  }
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.p95, null, {
    timeout: 120000,
  });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1500);
}
export async function focusTownPoint(page, point, wheel = -2400) {
  const doc = townDocument();
  doc.name = "Cadrage de recette";
  doc.objects = [doc.objects[0]];
  doc.objects[0].position = [point[0], point[1], point[2]];
  await loadTownFixture(page, doc);
  const resume = page.getByRole("button", { name: "Reprendre", exact: true });
  if (await resume.isVisible()) await resume.click();
  await page.getByTestId("tool-explore").click();
  await page.waitForTimeout(1100);
  await page.keyboard.press("Escape");
  await page.mouse.move(640, 460);
  await page.mouse.wheel(0, wheel);
  await page.waitForTimeout(800);
}

/** Import a normal composition through Studio, preserving its authored camera.
 * Reload-at-boot frames the whole town and is reserved for gameplay fixtures. */
export async function frameTownCamera(page, camera, hour) {
  const doc = townDocument();
  doc.name = `Cadrage ville ${++fixtureSequence}`;
  doc.objects = [];
  doc.text = "";
  doc.camera = { position: world(camera.position), target: world(camera.target) };
  if (hour !== undefined) doc.light.hour = hour;
  const valid = validateScene(doc);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("canvas[data-engine]")?.dataset.transaction);
  await page.getByTestId("open-studio").click();
  await page.getByTestId("import-file").setInputFiles({
    name: "recette-ville.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(valid)),
  });
  await page.getByTestId("open-studio").filter({ hasText: valid.name }).waitFor();
  await page
    .getByTestId("import-status")
    .filter({ hasText: "Composition chargée depuis le fichier." })
    .waitFor({ state: "attached" });
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => {
    const s = document.querySelector("canvas[data-engine]")?.dataset;
    return s?.floor === "town" && s.bodyCount === "0" && s.paused === "1";
  });
  await page.waitForTimeout(900);
}

/** Camera-relative real keyboard control, with feedback from the published mascot pose. */
export async function walkTownTo(page, target, options = {}) {
  // The camera's horizontal axis, from the target back to the eye: the studio's orbit by default; the game looks north (0, 1).
  const axis = options.axis ?? [0.62, 1.05],
    length = Math.hypot(...axis),
    up = [-axis[0] / length, -axis[1] / length],
    right = [axis[1] / length, -axis[0] / length];
  const choices = [];
  for (const forward of [-1, 0, 1])
    for (const sideways of [-1, 0, 1]) {
      if (!forward && !sideways) continue;
      const keys = [
        ...(forward ? [forward > 0 ? "ArrowUp" : "ArrowDown"] : []),
        ...(sideways ? [sideways > 0 ? "ArrowRight" : "ArrowLeft"] : []),
      ];
      const x = up[0] * forward + right[0] * sideways,
        z = up[1] * forward + right[1] * sideways,
        n = Math.hypot(x, z);
      choices.push({ keys, x: x / n, z: z / n });
    }
  let held = [],
    previous = null,
    origin = null,
    stuck = 0;
  try {
    for (let i = 0; i < (options.maxSteps ?? 160); i++) {
      const state = await canvasState(page),
        [x, , z] = state.mascot.split(",").map((value) => Number(value) / K);
      options.trace?.push({
        mascot: state.mascot,
        grounded: state.grounded,
        climbing: state.climbing,
        time: state.simulationTime,
      });
      if (await options.stopWhen?.()) return state;
      const dx = target[0] - x,
        dz = target[1] - z;
      if (Math.hypot(dx, dz) < (options.tolerance ?? 0.02)) return state;
      // Steer a short distance ahead on this leg, so eight keyboard directions
      // keep to a narrow bridge instead of drifting until the distant endpoint.
      origin ??= [x, z];
      const lx = target[0] - origin[0],
        lz = target[1] - origin[1],
        span = Math.hypot(lx, lz);
      const along = Math.max(0, Math.min(span, ((x - origin[0]) * lx + (z - origin[1]) * lz) / span + 0.035));
      const aimX = origin[0] + (lx / span) * along - x,
        aimZ = origin[1] + (lz / span) * along - z;
      if (previous && Math.hypot(x - previous[0], z - previous[1]) < 0.001) stuck++;
      else stuck = 0;
      previous = [x, z];
      if (options.hopOverObstacles && stuck >= 12 && state.grounded === "1") {
        await page.keyboard.press("Space");
        stuck = 0;
      }
      const best = choices.reduce((a, b) => (b.x * aimX + b.z * aimZ > a.x * aimX + a.z * aimZ ? b : a));
      for (const key of held) if (!best.keys.includes(key)) await page.keyboard.up(key);
      for (const key of best.keys) if (!held.includes(key)) await page.keyboard.down(key);
      held = best.keys;
      await page.waitForTimeout(80);
    }
    throw new Error(`Keyboard walk did not reach ${target}: ${(await canvasState(page)).mascot}`);
  } finally {
    for (const key of held) await page.keyboard.up(key);
  }
}
