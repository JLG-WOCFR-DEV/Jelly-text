// Plan 020, lot B3: the island's ground. A meadow in the four seasons (colour and motif), the shore that moves,
// the nougat cliffs and a dirt path, on the game page. Pictures to be looked at, and what can be counted:
// the seasons' colours apart from one another, the shoreline changing between two instants and still under reduced motion.
import { review, assert, state, ready } from "./review-012-helpers.mjs";
import { installVillageDate } from "./village-date-clock.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { LEVEL_TOP, groundAt, islandDecor, levelAt, tileCenter, tileOf, townIsland } from "#world/island.ts";
import { islandPaths } from "#world/paths.ts";

const canvas = "canvas[data-engine]";
await review("island-ground", async ({ browser, base, report, shot }) => {
  const island = townIsland(),
    paths = islandPaths(island),
    decor = islandDecor(island).map((d) => tileOf(island, d.x, d.z)),
    onPath = new Set(paths.flatMap((p) => p.tiles.map((t) => `${t.i},${t.j}`)));
  // A meadow with nothing on it, on the town's level: grass three tiles round, no tree within three and a half, no path within two. The widest such place.
  let meadow = null,
    room = 0;
  for (let j = 3; j < island.depth - 3; j++)
    for (let i = 3; i < island.width - 3; i++) {
      let clear = true;
      for (let a = -3; a <= 3 && clear; a++)
        for (let b = -3; b <= 3 && clear; b++)
          clear =
            groundAt(island, i + a, j + b) === "grass" &&
            levelAt(island, i + a, j + b) <= 1 &&
            !(Math.abs(a) <= 2 && Math.abs(b) <= 2 && onPath.has(`${i + a},${j + b}`));
      const nearest = Math.min(...decor.map((t) => Math.hypot(t.i - i, t.j - j)));
      if (clear && nearest > 3.5 && nearest > room) {
        room = nearest;
        meadow = { i, j };
      }
    }
  assert(meadow, "an open meadow exists on the island");
  const west = paths.find((p) => p.from === "west"),
    north = paths.find((p) => p.from === "north"),
    end = west.tiles.at(-1);
  const places = {
    prairie: tileCenter(island, meadow.i, meadow.j),
    plage: tileCenter(island, end.i - 1, end.j),
    falaise: tileCenter(island, north.tiles[5].i, north.tiles[5].j),
  };
  report.places = { meadow, beach: { i: end.i - 1, j: end.j }, cliff: north.tiles[5] };
  const lab = await browser.newPage();
  /** Mean colour and spread of brightness of a part of the picture; and how much of it differs from another picture. */
  const measure = async (page, clip, against) => {
    const b64 = (await page.screenshot({ clip, type: "png" })).toString("base64");
    await lab.bringToFront();
    const result = await lab.evaluate(
      async ({ b64, against }) => {
        const load = async (data) => {
          const img = new Image();
          img.src = "data:image/png;base64," + data;
          await img.decode();
          const c = document.createElement("canvas");
          c.width = img.width;
          c.height = img.height;
          const g = c.getContext("2d");
          g.drawImage(img, 0, 0);
          return g.getImageData(0, 0, c.width, c.height).data;
        };
        const d = await load(b64);
        let r = 0,
          g = 0,
          b = 0,
          sum = 0,
          squares = 0;
        const n = d.length / 4;
        for (let i = 0; i < d.length; i += 4) {
          r += d[i];
          g += d[i + 1];
          b += d[i + 2];
          const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
          sum += l;
          squares += l * l;
        }
        let changed = null;
        if (against) {
          const o = await load(against);
          changed = 0;
          for (let i = 0; i < d.length; i += 4)
            if (Math.abs(d[i] - o[i]) > 10 || Math.abs(d[i + 1] - o[i + 1]) > 10 || Math.abs(d[i + 2] - o[i + 2]) > 10)
              changed++;
          changed /= n;
        }
        return {
          mean: [r / n, g / n, b / n].map((v) => +v.toFixed(1)),
          spread: +Math.sqrt(squares / n - (sum / n) ** 2).toFixed(2),
          changed,
        };
      },
      { b64, against },
    );
    await page.bringToFront();
    return { ...result, b64 };
  };
  const open = async (at, date, tag, media) => {
    // Set down a little above its ground, whatever the level: a mascot started inside a plateau stays in it.
    const tile = tileOf(island, at.x, at.z),
      doc = createVillageDocument();
    doc.objects[0].position = [at.x, LEVEL_TOP[levelAt(island, tile.i, tile.j)] + 0.1, at.z];
    doc.quality = "balanced";
    const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
    page.setDefaultTimeout(90000);
    page.on("pageerror", (e) => report.errors.push(String(e)));
    if (media) await page.emulateMedia(media);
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
      { doc, save: initialVillage(date), tag },
    );
    await page.goto(new URL("apps/game/", base).href);
    await ready(page);
    await page.waitForFunction(
      (s) =>
        document.querySelector(s)?.dataset.tool === "explore" && document.querySelector(s).dataset.grounded === "1",
      canvas,
    );
    await page.waitForTimeout(3000);
    return page;
  };
  // 1. The meadow in the four seasons: a strip of grass in front of the player, clear of the banner and of the hint.
  const grass = { x: 440, y: 560, width: 680, height: 200 };
  report.seasons = {};
  for (const [season, iso] of [
    ["strawberry", "2026-04-15T10:00:00+02:00"],
    ["lemon", "2026-07-15T10:00:00+02:00"],
    ["praline", "2026-10-15T10:00:00+02:00"],
    ["frost", "2027-01-15T10:00:00+01:00"],
  ]) {
    const page = await open(places.prairie, new Date(iso), "ground-" + season);
    assert((await state(page)).season === season, `${iso.slice(0, 10)} is ${season}`);
    const { mean, spread } = await measure(page, grass);
    report.seasons[season] = { mean, spread };
    await shot(page, `01-prairie-${season}`, { mean, spread });
    await page.close();
  }
  const seasons = Object.entries(report.seasons);
  report.apart = [];
  for (let a = 0; a < 4; a++)
    for (let b = a + 1; b < 4; b++)
      report.apart.push({
        pair: `${seasons[a][0]}/${seasons[b][0]}`,
        distance: +Math.hypot(...seasons[a][1].mean.map((v, k) => v - seasons[b][1].mean[k])).toFixed(1),
      });
  assert(
    report.apart.every((p) => p.distance >= 8),
    `the four seasons' meadows are apart in colour (${JSON.stringify(report.apart)})`,
  );
  assert(
    seasons.every(([, s]) => s.spread >= 1.2),
    `each season's grass carries a motif, not a flat tint (${seasons.map(([n, s]) => `${n} ${s.spread}`).join(", ")})`,
  );

  // 2. The shore, west of the town: it changes between two instants, and stands still under reduced motion.
  const date = new Date("2026-10-22T10:00:00+02:00"),
    shore = { x: 0, y: 110, width: 520, height: 640 };
  const beach = await open(places.plage, date, "ground-beach");
  const first = await measure(beach, shore);
  await shot(beach, "02-plage-instant-1", { mascot: (await state(beach)).mascot });
  await beach.waitForTimeout(900);
  const second = await measure(beach, shore, first.b64);
  await shot(beach, "02-plage-instant-2");
  report.shore = { moving: second.changed };
  await beach.close();
  const calm = await open(places.plage, date, "ground-calm", { reducedMotion: "reduce" });
  // On a loaded machine the scene may still be settling (a lightmap arriving): the calmest of three intervals is the measure.
  let still = await measure(calm, shore);
  report.shore.reducedTries = [];
  for (let n = 0; n < 3; n++) {
    await calm.waitForTimeout(900);
    const next = await measure(calm, shore, still.b64);
    report.shore.reducedTries.push(next.changed);
    still = next;
  }
  report.shore.reduced = Math.min(...report.shore.reducedTries);
  await shot(calm, "02-plage-mouvement-reduit");
  await calm.close();
  assert(
    report.shore.moving >= 0.01,
    `the shore moves: ${(report.shore.moving * 100).toFixed(1)} % of its picture changes in 0.9 s`,
  );
  assert(
    report.shore.reduced <= report.shore.moving / 5,
    `under reduced motion it stands still (${(report.shore.reduced * 100).toFixed(2)} %)`,
  );

  // 3. A nougat cliff and a dirt path: the north path runs under the plateau.
  const cliff = await open(places.falaise, date, "ground-cliff");
  await shot(cliff, "03-falaise-et-chemin", { mascot: (await state(cliff)).mascot });
  await cliff.close();
  await lab.close();
});
