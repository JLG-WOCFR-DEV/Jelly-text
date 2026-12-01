// Plan 020, lot B1: the game camera never loses its player behind the decor.
// 1. Sweep: the sight probe (src/graphics/sight-line.ts) asked for every walkable point of the island,
//    as if the player stood there. `raw` is the view before the cut, `seen` the view with it.
// 2. Tours: the player really walks round the town and out across the island; the probe is read at every step.
// 3. An upright phone keeps the same dive, with the width deciding the distance.
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { review, assert, state, ready } from "./review-012-helpers.mjs";
import { walkTownTo } from "./town-review-kit.mjs";
import { installVillageDate } from "./village-date-clock.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { NavGrid, NAV_STEP, NAV_ORIGIN } from "#world/navgrid.ts";
import { LEVEL_TOP, TILE, groundAt, levelAt, tileOf, townIsland } from "#world/island.ts";
import { TOWN, TOWN_SCALE as K } from "../src/physics/town-layout.ts";

/** The game camera looks north. */
const GAME_AXIS = [0, 1];
/** A place counts as in view when at least this share of the nine lines of sight reach the player. */
const IN_VIEW = 0.5;
const canvas = "canvas[data-engine]";
const position = async (page) => {
  const [x, y, z] = (await state(page)).mascot.split(",").map(Number);
  return { x, y, z };
};
const top = (island, x, z) => {
  const t = tileOf(island, x, z);
  return t ? LEVEL_TOP[levelAt(island, t.i, t.j)] : LEVEL_TOP[1];
};
const inTown = (p) => Math.abs(p.x) <= TOWN.base.hx * K && Math.abs(p.z) <= TOWN.base.hz * K;

await review("game-camera", async ({ browser, base, report, shot, out }) => {
  const date = new Date("2026-10-22T10:00:00+02:00"),
    island = townIsland();
  const open = async (start, tag, viewport = { width: 1280, height: 860 }) => {
    const doc = createVillageDocument();
    doc.objects[0].position = [start.x, 0.22, start.z];
    doc.quality = "balanced";
    const save = initialVillage(date);
    const page = await browser.newPage({ viewport });
    page.setDefaultTimeout(90000);
    page.on("pageerror", (e) => report.errors.push(String(e)));
    await installVillageDate(page, date);
    await page.addInitScript(
      ({ doc, save, tag }) => {
        if (!sessionStorage.getItem(tag)) {
          localStorage.clear();
          localStorage.setItem("jelly-text-draft-v1", JSON.stringify(doc));
          localStorage.setItem("jelly-village-v1", JSON.stringify(save));
          indexedDB.deleteDatabase("jelly-save");
          sessionStorage.setItem(tag, "1");
        }
      },
      { doc, save, tag },
    );
    await page.goto(new URL("apps/game/", base).href);
    await ready(page);
    await page.waitForFunction(
      (s) =>
        document.querySelector(s)?.dataset.tool === "explore" && document.querySelector(s).dataset.grounded === "1",
      canvas,
    );
    // The probe answers once the town's model is in the scene (more than the island's own meshes).
    await page.locator(canvas).evaluate((c) => {
      c.dataset.sightProbe = "1";
    });
    await page.waitForFunction((s) => Number(document.querySelector(s).dataset.sight?.split(",")[4]) > 12, canvas);
    await page.waitForTimeout(1500);
    return page;
  };
  const nav = new NavGrid(createVillageDocument()),
    start = nav.nearest({ x: -1.1, z: 0.1 });
  const page = await open(start, "camera-sweep");
  const opening = await state(page);
  await shot(page, "01-depart", { mascot: opening.mascot, sight: opening.sight, wearing: opening.sightWorn });

  // 1. Every walkable point of the navigation grid, standing height taken from the player's own.
  const here = await position(page),
    stand = here.y - top(island, here.x, here.z),
    places = [];
  // The cut never opens the ground because it knows where the feet are: the body's own half height, checked against where it stands.
  report.foot = Number(opening.gameCamera.split(",")[4]);
  assert(
    Math.abs(report.foot - stand) < 0.006,
    `the feet are where the body stands (${report.foot} for ${stand.toFixed(4)})`,
  );
  for (let x = island.x0; x < island.x0 + island.width * TILE; x += NAV_STEP)
    for (let z = island.z0; z < island.z0 + island.depth * TILE; z += NAV_STEP) {
      const p = {
        x: Math.round((x - NAV_ORIGIN.x) / NAV_STEP) * NAV_STEP + NAV_ORIGIN.x,
        z: Math.round((z - NAV_ORIGIN.z) / NAV_STEP) * NAV_STEP + NAV_ORIGIN.z,
      };
      if (nav.safe(p)) places.push({ ...p, y: top(island, p.x, p.z) + stand });
    }
  const swept = [];
  for (let n = 0; n < places.length; n += 150) {
    const chunk = places.slice(n, n + 150);
    await page.locator(canvas).evaluate(
      (c, text) => {
        delete c.dataset.sightSwept;
        c.dataset.sightAt = text;
      },
      chunk.map((p) => `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)}`).join(";"),
    );
    await page.waitForFunction((s) => document.querySelector(s).dataset.sightSwept, canvas);
    const answers = (await state(page)).sightSwept.split(";").map((t) => t.split(","));
    assert(answers.length === chunk.length, "one answer per swept place");
    chunk.forEach((p, i) =>
      swept.push({
        x: +p.x.toFixed(3),
        y: +p.y.toFixed(3),
        z: +p.z.toFixed(3),
        seen: +answers[i][0],
        raw: +answers[i][1],
        why: answers[i][2],
        worn: answers[i][3] ? answers[i][3].split("|").length : 0,
        wearing: answers[i][3],
      }),
    );
  }
  const share = (list, key) => (list.length ? list.filter((p) => p[key] >= IN_VIEW).length / list.length : 1);
  const town = swept.filter(inTown),
    wild = swept.filter((p) => !inTown(p));
  const hidden = swept.filter((p) => p.seen < IN_VIEW),
    before = swept.filter((p) => p.raw < IN_VIEW);
  report.sweep = {
    places: swept.length,
    town: town.length,
    island: wild.length,
    standing: +stand.toFixed(3),
    before: {
      inView: +share(swept, "raw").toFixed(4),
      town: +share(town, "raw").toFixed(4),
      island: +share(wild, "raw").toFixed(4),
      hidden: before.length,
      fullyHidden: swept.filter((p) => p.raw === 0).length,
    },
    // Where nothing stands near the line of sight, no mesh wears the cut: the decor renders with its own materials.
    worn: {
      none: +(swept.filter((p) => p.worn === 0).length / swept.length).toFixed(4),
      noneInTown: +(town.filter((p) => p.worn === 0).length / town.length).toFixed(4),
      mean: +(swept.reduce((sum, p) => sum + p.worn, 0) / swept.length).toFixed(2),
      most: Math.max(...swept.map((p) => p.worn)),
      wornWhereOpen: swept.filter((p) => p.raw === 1 && p.worn > 0).length,
      byMesh: Object.fromEntries(
        Object.entries(
          swept
            .flatMap((p) => (p.wearing ? p.wearing.split("|") : []))
            .reduce((all, name) => ({ ...all, [name]: (all[name] ?? 0) + 1 }), {}),
        ).sort((a, b) => b[1] - a[1]),
      ),
    },
    after: {
      inView: +share(swept, "seen").toFixed(4),
      town: +share(town, "seen").toFixed(4),
      island: +share(wild, "seen").toFixed(4),
      hidden: hidden.length,
      worst: hidden.slice(0, 12),
      why: Object.fromEntries(
        Object.entries(hidden.reduce((all, p) => ({ ...all, [p.why]: (all[p.why] ?? 0) + 1 }), {})).sort(
          (a, b) => b[1] - a[1],
        ),
      ),
    },
  };
  await writeFile(join(out, "sweep.json"), JSON.stringify(swept));
  console.log("balayage", JSON.stringify(report.sweep));

  // 2. Two walked tours: round the town behind its houses and under its trees, then out across the meadow to the beach.
  const stop = (x, z) => nav.nearest({ x, z });
  const beach = [...Array(60).keys()]
    .map((n) => nav.nearest({ x: -3.3 + n * 0.02, z: 0.4 }))
    .find((p) => groundAt(island, ...Object.values(tileOf(island, p.x, p.z))) === "sand");
  // Stops the sweep found fully hidden before the cut (behind a house, under a tree), away from the river.
  const tours = {
    ville: [stop(-0.91, 0.03), stop(-0.87, 0.43), stop(-1.15, 0.71), stop(-1.23, -0.49), stop(-0.67, -0.61), start],
    ile: [stop(-1.63, 0.11), stop(-2.03, -0.41), stop(-2.71, 0.19), beach],
  };
  report.tours = {};
  for (const [name, stops] of Object.entries(tours)) {
    const samples = [];
    let reached = 0;
    for (const goal of stops) {
      const from = await position(page);
      try {
        const path = nav.path({ x: from.x, z: from.z }, goal);
        assert(path.length, "a path leads to the stop");
        for (const p of path)
          await walkTownTo(page, [p.x / K, p.z / K], {
            maxSteps: 220,
            tolerance: 0.012,
            hopOverObstacles: true,
            axis: GAME_AXIS,
            stopWhen: async () => {
              const s = await state(page),
                [seen, raw] = s.sight.split(",").map(Number);
              samples.push({
                mascot: s.mascot,
                seen,
                raw,
                why: s.sightWhy,
                camera: s.gameCamera,
                worn: Number(s.sight.split(",")[5]),
                wearing: s.sightWorn,
              });
              return false;
            },
          });
        const at = await position(page);
        if (Math.hypot(at.x - goal.x, at.z - goal.z) < 0.08) reached++;
        await page.waitForTimeout(900);
        const s = await state(page),
          [seen, raw] = s.sight.split(",").map(Number);
        samples.push({
          mascot: s.mascot,
          seen,
          raw,
          why: s.sightWhy,
          camera: s.gameCamera,
          worn: Number(s.sight.split(",")[5]),
        });
        await shot(page, `02-${name}-${reached}`, {
          mascot: s.mascot,
          sight: s.sight,
          why: s.sightWhy,
          wearing: s.sightWorn,
        });
      } catch (error) {
        report.steps.push({ name: `02-${name}-arret-manque`, goal, error: String(error) });
      }
    }
    const frames = samples.map((s) => s.camera.split(",").map(Number));
    report.tours[name] = {
      stops: stops.length,
      reached,
      samples: samples.length,
      pitch: [Math.min(...frames.map((f) => f[0])), Math.max(...frames.map((f) => f[0]))],
      ahead: [Math.min(...frames.map((f) => f[2])), Math.max(...frames.map((f) => f[2]))],
      worn: {
        most: Math.max(...samples.map((s) => s.worn)),
        none: +(samples.filter((s) => s.worn === 0).length / samples.length).toFixed(3),
      },
      before: +share(samples, "raw").toFixed(4),
      after: +share(samples, "seen").toFixed(4),
      lost: samples.filter((s) => s.seen < IN_VIEW).slice(0, 8),
    };
    console.log("tour", name, JSON.stringify(report.tours[name]));
  }
  const s = await state(page);
  report.probeMs = Number(s.sight.split(",")[2]);
  // The island tour ends on the open beach: there no mesh wears the cut, the decor renders with its own materials as before the lot.
  report.onTheBeach = { sight: s.sight, wearing: s.sightWorn };
  await page.close();

  // 3. An upright phone: the width decides the distance.
  const phone = await open(start, "camera-phone", { width: 390, height: 844 }),
    held = (await state(phone)).gameCamera.split(",").map(Number);
  report.phone = { pitch: held[0], distance: held[1], ahead: held[2], across: held[3] };
  await shot(phone, "03-telephone", report.phone);
  await phone.close();

  assert(swept.length > 1500, `the sweep covers the island (${swept.length} places)`);
  assert(
    report.sweep.before.inView > 0.8 && report.sweep.before.inView < 0.92 && report.sweep.before.fullyHidden > 400,
    `the probe sees the decor as it is: before the cut the player is lost in more than 400 places (${JSON.stringify(report.sweep.before)})`,
  );
  assert(!hidden.length, `every walkable place keeps the player in view (${hidden.length} hidden of ${swept.length})`);
  assert(
    Math.abs(report.phone.pitch - 45) < 0.5 && report.phone.across > 4.4,
    `an upright phone keeps the dive and four and a half tiles across (${JSON.stringify(report.phone)})`,
  );
  assert(
    report.onTheBeach.sight.startsWith("1.00,1.00") && report.onTheBeach.wearing === "",
    `on the open beach the player is in full view and no mesh wears the cut (${JSON.stringify(report.onTheBeach)})`,
  );
  for (const [name, tour] of Object.entries(report.tours)) {
    assert(tour.reached === tour.stops, `the ${name} tour reaches its ${tour.stops} stops (${tour.reached})`);
    assert(tour.pitch[0] > 44.5 && tour.pitch[1] < 45.5, `the dive stays at 45° on the ${name} tour (${tour.pitch})`);
    assert(
      tour.ahead[0] >= 5.95 && tour.ahead[1] <= 8.05,
      `six to eight tiles ahead on the ${name} tour (${tour.ahead})`,
    );
    assert(
      tour.samples > 40 && tour.after === 1,
      `the player stays in view on every sample of the ${name} tour (${tour.after})`,
    );
  }
});
