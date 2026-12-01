// Plan 019, phase 2, lot 4: the game camera looks north and never swings round; a gamepad plays the game.
import { review, assert, state, ready } from "./review-012-helpers.mjs";
import { installVillageDate } from "./village-date-clock.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { NavGrid } from "#world/navgrid.ts";

const position = async (page) => {
  const [x, y, z] = (await state(page)).mascot.split(",").map(Number);
  return { x, y, z };
};
const pad = (page, patch) =>
  page.evaluate((patch) => {
    Object.assign(window.__pad, patch);
  }, patch);
const press = async (page, button) => {
  await page.evaluate((b) => {
    window.__pad.buttons[b] = true;
  }, button);
  await page.waitForTimeout(150);
  await page.evaluate((b) => {
    window.__pad.buttons[b] = false;
  }, button);
  await page.waitForTimeout(250);
};
await review("gamepad", async ({ browser, base, report, shot }) => {
  // Both legs need a clear runway: the old east leg grazed tree-15-26,
  // so a collision could look like a camera turning after the drag.
  const doc = createVillageDocument(),
    nav = new NavGrid(doc, { clearance: 0.08 }),
    start = nav.nearest({ x: -2.35, z: 1.71 });
  for (let i = 0; i <= 10; i++)
    for (let j = 0; j <= 10; j++)
      assert(
        nav.safe({ x: start.x + i * 0.05, z: start.z - j * 0.05 }),
        "the gamepad fixture has a clear north/east runway",
      );
  report.runway = { start, width: 0.5, depth: 0.5, clearance: 0.08 };
  doc.objects[0].position = [start.x, 0.22, start.z];
  doc.quality = "balanced";
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.setDefaultTimeout(90000);
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await installVillageDate(page, new Date("2026-10-22T10:00:00+02:00"));
  await page.addInitScript((doc) => {
    if (!sessionStorage.getItem("pad-seeded")) {
      localStorage.clear();
      localStorage.setItem("jelly-text-draft-v1", JSON.stringify(doc));
      indexedDB.deleteDatabase("jelly-save");
      sessionStorage.setItem("pad-seeded", "1");
    }
    // A standard pad the recipe moves from outside.
    window.__pad = { axes: [0, 0, 0, 0], buttons: Array(16).fill(false) };
    navigator.getGamepads = () => [
      {
        id: "recette",
        index: 0,
        connected: true,
        mapping: "standard",
        timestamp: performance.now(),
        axes: window.__pad.axes,
        buttons: window.__pad.buttons.map((p) => ({ pressed: p, touched: p, value: p ? 1 : 0 })),
      },
    ];
  }, doc);
  await page.goto(new URL("apps/game/", base).href);
  await ready(page);
  await page.waitForFunction(
    () =>
      document.querySelector("canvas[data-engine]")?.dataset.tool === "explore" &&
      document.querySelector("canvas[data-engine]").dataset.grounded === "1",
  );
  await page.waitForTimeout(800);
  await shot(page, "01-camera-de-jeu");

  // Pushing the stick up walks north: the game camera looks north.
  let from = await position(page);
  await pad(page, { axes: [0, -1, 0, 0] });
  await page.waitForTimeout(900);
  await pad(page, { axes: [0, 0, 0, 0] });
  await page.waitForTimeout(400);
  let to = await position(page);
  report.north = { from, to };
  assert(
    from.z - to.z > 0.08 && Math.abs(to.x - from.x) < 0.05,
    `the stick walks north (dz ${(to.z - from.z).toFixed(3)}, dx ${(to.x - from.x).toFixed(3)})`,
  );
  // A drag on the view does not swing the camera: up is still north.
  await page.mouse.move(640, 430);
  await page.mouse.down();
  await page.mouse.move(900, 430, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  from = await position(page);
  await pad(page, { axes: [1, 0, 0, 0] });
  await page.waitForTimeout(900);
  await pad(page, { axes: [0, 0, 0, 0] });
  await page.waitForTimeout(400);
  to = await position(page);
  report.east = { from, to };
  assert(
    to.x - from.x > 0.08 && Math.abs(to.z - from.z) < 0.05,
    `after a drag, the stick still walks east (dx ${(to.x - from.x).toFixed(3)}, dz ${(to.z - from.z).toFixed(3)})`,
  );

  // Y jumps; X opens the pockets, B closes them; A acts.
  await page.evaluate(() => {
    window.__jumped = false;
    const c = document.querySelector("canvas[data-engine]");
    const watch = () => {
      if (c.dataset.grounded === "0") window.__jumped = true;
      if (!window.__jumped) requestAnimationFrame(watch);
    };
    watch();
  });
  await press(page, 3);
  await page.waitForTimeout(400);
  assert(await page.evaluate(() => window.__jumped), "Y jumps");
  await press(page, 2);
  await page.getByTestId("village-panel").waitFor();
  await shot(page, "02-poches-a-la-manette");
  await press(page, 1);
  await page.waitForTimeout(300);
  assert(
    !(await page.getByTestId("village-panel").isVisible()) && (await state(page)).tool === "explore",
    "B closes the pockets and play resumes",
  );
});
