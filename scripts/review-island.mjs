// Plan 019, phase 2, lot 3: the player walks out of the town, across the meadow, down to the beach.
import { review, assert, state, ready } from "./review-012-helpers.mjs";
import { walkTownTo } from "./town-review-kit.mjs";
/** The game camera looks north. */
const GAME_AXIS = [0, 1];
import { installVillageDate } from "./village-date-clock.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { waitForVillageSave, selectPocketItem } from "./village-review-kit.mjs";
import { NavGrid } from "#world/navgrid.ts";
import { groundAt, tileOf, townIsland } from "#world/island.ts";
import { TOWN, TOWN_SCALE as K } from "../src/physics/town-layout.ts";

const position = async (page) => {
  const [x, y, z] = (await state(page)).mascot.split(",").map(Number);
  return { x, y, z };
};
await review("island", async ({ browser, base, report, shot }) => {
  const date = new Date("2026-10-22T10:00:00+02:00"),
    doc = createVillageDocument(),
    nav = new NavGrid(doc),
    island = townIsland();
  const start = nav.nearest({ x: -1.1, z: 0.1 }),
    meadow = nav.nearest({ x: -2.2, z: 0.1 });
  // The westmost walking point at this latitude: the beach is the last strip before the sea.
  const beach = [...Array(60).keys()]
    .map((n) => nav.nearest({ x: -3.3 + n * 0.02, z: 0.4 }))
    .find((p) => groundAt(island, ...Object.values(tileOf(island, p.x, p.z))) === "sand");
  assert(beach, "the walk ends on the beach");
  report.goals = { meadow, beach };
  doc.objects[0].position = [start.x, 0.22, start.z];
  doc.quality = "balanced";
  const save = initialVillage(date);
  save.pockets = [{ item: "bench", quantity: 1 }];
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.setDefaultTimeout(90000);
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await installVillageDate(page, date);
  await page.addInitScript(
    ({ doc, save }) => {
      if (!sessionStorage.getItem("island-seeded")) {
        localStorage.clear();
        localStorage.setItem("jelly-text-draft-v1", JSON.stringify(doc));
        localStorage.setItem("jelly-village-v1", JSON.stringify(save));
        indexedDB.deleteDatabase("jelly-save");
        sessionStorage.setItem("island-seeded", "1");
      }
    },
    { doc, save },
  );
  await page.goto(new URL("apps/game/", base).href);
  await ready(page);
  await page.waitForFunction(
    () =>
      document.querySelector("canvas[data-engine]")?.dataset.tool === "explore" &&
      document.querySelector("canvas[data-engine]").dataset.grounded === "1",
  );
  await shot(page, "01-depart-en-ville", { mascot: (await state(page)).mascot });

  report.walk = [];
  report.paths = [];
  for (const [name, goal] of [
    ["prairie", meadow],
    ["plage", beach],
  ]) {
    const from = await position(page);
    for (const p of nav.path({ x: from.x, z: from.z }, goal)) {
      const trace = [];
      report.paths.push({ name, target: p, trace });
      await walkTownTo(page, [p.x / K, p.z / K], {
        maxSteps: 220,
        tolerance: 0.012,
        hopOverObstacles: true,
        axis: GAME_AXIS,
        trace,
      });
    }
    const at = await position(page),
      s = await state(page);
    report.walk.push({ name, at, grounded: s.grounded });
    assert(
      Math.hypot(at.x - goal.x, at.z - goal.z) < 0.06,
      `the player reaches the ${name} (${at.x.toFixed(2)}, ${at.z.toFixed(2)})`,
    );
    assert(Math.abs(at.x) > TOWN.base.hx * K, `the ${name} lies beyond the town`);
    assert(
      at.y > 0.13 && at.y < 0.2,
      `standing on the island's ground at the ${name}, not in the sea (y ${at.y.toFixed(3)})`,
    );
    await page.waitForTimeout(1200);
    await shot(page, `02-${name}`, { mascot: s.mascot });
    if (name === "prairie") {
      // A bench from the pockets, set down in the meadow: the island takes furniture like the town.
      await page.keyboard.press("i");
      await selectPocketItem(page, "bench");
      await page.getByTestId("village-install-bench").click();
      await page.getByRole("dialog", { name: "Aménager", exact: true }).waitFor();
      await shot(page, "03-banc-dans-la-prairie");
      await page.getByRole("button", { name: "Poser ici", exact: true }).click();
      await page.waitForTimeout(2500);
      report.afterPose = await page.evaluate(() =>
        [...document.querySelectorAll("[aria-live],[role=status],[role=alert]")]
          .map((e) => e.textContent?.trim())
          .filter(Boolean),
      );
      await shot(page, "03b-apres-pose");
      // The game keeps the island's furniture in its save (the draft never closes while the player is embodied).
      const saved = await waitForVillageSave(page, (s) => s.world?.furniture.length === 1),
        bench = saved.world.furniture[0];
      report.bench = bench.position;
      assert(
        Math.abs(bench.position[0]) > TOWN.base.hx * K &&
          Math.hypot(bench.position[0] - at.x, bench.position[2] - at.z) < 0.4,
        `the bench stands in the meadow, by the player (${bench.position.map((v) => v.toFixed(2))})`,
      );
      await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.tool === "explore");
      await page.waitForTimeout(600);
      // Reloading the game finds the bench where it was, from the save.
      await page.reload();
      await ready(page);
      await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.tool === "explore");
      await page.waitForTimeout(1500);
      const placed = Number((await state(page)).furniture);
      report.furnitureAfterReload = placed;
      assert(placed === 1, "after a reload the meadow bench is still there");
      await shot(page, "04-banc-apres-rechargement");
    }
  }
  const settled = await position(page);
  await page.waitForTimeout(3000);
  const later = await position(page);
  assert(
    Math.hypot(later.x - settled.x, later.z - settled.z) < 0.03,
    "nothing sends the player back to the town from the beach",
  );
  await page.close();

  // By finger: on a phone, the touch stick walks the meadow north, then east, like the keyboard.
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  phone.setDefaultTimeout(90000);
  phone.on("pageerror", (e) => report.errors.push(String(e)));
  const meadowDoc = structuredClone(doc);
  meadowDoc.objects[0].position = [meadow.x, 0.22, meadow.z];
  await installVillageDate(phone, date);
  await phone.addInitScript((doc) => {
    if (!sessionStorage.getItem("phone-seeded")) {
      localStorage.clear();
      localStorage.setItem("jelly-text-draft-v1", JSON.stringify(doc));
      indexedDB.deleteDatabase("jelly-save");
      sessionStorage.setItem("phone-seeded", "1");
    }
  }, meadowDoc);
  await phone.goto(new URL("apps/game/", base).href);
  await phone.waitForSelector("#status[hidden]", { state: "attached", timeout: 90000 });
  await phone.waitForFunction(
    () =>
      document.querySelector("canvas[data-engine]")?.dataset.tool === "explore" &&
      document.querySelector("canvas[data-engine]").dataset.grounded === "1",
  );
  const touch = await phone.context().newCDPSession(phone),
    stick = await phone.getByTestId("explore-stick").boundingBox(),
    cx = stick.x + 60,
    cy = stick.y + 60;
  const drag = async (dx, dy) => {
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: cx, y: cy, id: 1 }] });
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: cx + dx, y: cy + dy, id: 1 }],
    });
    await phone.waitForTimeout(1200);
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await phone.waitForTimeout(700);
  };
  report.touch = { start: await position(phone) };
  await drag(0, -45);
  report.touch.north = await position(phone);
  await drag(45, 0);
  report.touch.east = await position(phone);
  const { start: t0, north: t1, east: t2 } = report.touch;
  assert(
    t0.z - t1.z > 0.05 && t2.x - t1.x > 0.05,
    `the touch stick walks north then east on the island (${JSON.stringify(report.touch)})`,
  );
  assert(Math.abs(t2.x) > TOWN.base.hx * K && t2.y > 0.13, "still on the island's meadow, beyond the town");
  await shot(phone, "05-au-doigt");
});
