// Plan 020, lot B5: the village's sky by hour and season, and the weather over all of the island.
// 1. A clear autumn day at dawn, noon, dusk and night: the strip of sky at the top of the picture changes colour.
// 2. Noon in each of the four seasons: the sky's colour differs.
// 3. A rainy day and a snowy day, on the north beach, far from the town where the rain used to stay:
//    the weather is announced, and the picture of the ground changes between two instants (the flakes fall).
import { review, assert, state, ready } from "./review-012-helpers.mjs";
import { installVillageDate } from "./village-date-clock.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { groundAt, tileCenter, townIsland } from "#world/island.ts";

const canvas = "canvas[data-engine]";
await review("village-sky", async ({ browser, base, report, shot }) => {
  const lab = await browser.newPage();
  const pixels = async (page, clip) => (await page.screenshot({ clip, type: "png" })).toString("base64");
  const look = async (a, b) => {
    await lab.bringToFront();
    return lab.evaluate(
      async ({ a, b }) => {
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
        const p = await load(a),
          q = b ? await load(b) : null,
          n = p.length / 4;
        let r = 0,
          g = 0,
          bl = 0,
          changed = 0;
        for (let i = 0; i < p.length; i += 4) {
          r += p[i];
          g += p[i + 1];
          bl += p[i + 2];
          if (
            q &&
            (Math.abs(p[i] - q[i]) > 14 || Math.abs(p[i + 1] - q[i + 1]) > 14 || Math.abs(p[i + 2] - q[i + 2]) > 14)
          )
            changed++;
        }
        return { rgb: [r / n, g / n, bl / n].map((v) => +v.toFixed(1)), changed: q ? +(changed / n).toFixed(4) : null };
      },
      { a, b },
    );
  };
  // The north beach: in front of the camera, which looks north, nothing but the sea and the sky.
  const island = townIsland();
  let beach = null;
  for (let j = 0; j < 8 && !beach; j++)
    for (let i = 24; i < 36 && !beach; i++)
      if (groundAt(island, i, j) === "sand" && groundAt(island, i, j - 1) === "sea") beach = tileCenter(island, i, j);
  assert(beach, "a beach on the north shore");
  const open = async (at, iso, tag) => {
    const date = new Date(iso),
      doc = createVillageDocument();
    doc.objects[0].position = [at.x, 0.22, at.z];
    doc.quality = "balanced";
    const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
    page.setDefaultTimeout(120000);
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
      { doc, save: initialVillage(date), tag },
    );
    await page.goto(new URL("apps/game/", base).href);
    await ready(page);
    await page.waitForFunction(
      (s) =>
        document.querySelector(s)?.dataset.tool === "explore" && document.querySelector(s).dataset.grounded === "1",
      canvas,
    );
    await page.evaluate(
      () =>
        new Promise((r) => {
          let n = 0;
          const t = () => {
            if (++n >= 200) r();
            else requestAnimationFrame(t);
          };
          requestAnimationFrame(t);
        }),
    );
    // The sky's own pipeline compiles in the background once the village's sky is set: until then the old one shows.
    // The picture is taken once the sky strip holds still for two readings a second apart.
    let before = "";
    for (let n = 0; n < 20; n++) {
      await page.waitForTimeout(1000);
      const now = JSON.stringify((await look(await pixels(page, { x: 780, y: 2, width: 480, height: 26 }))).rgb);
      if (now === before) break;
      before = now;
    }
    return page;
  };
  // The sky shows at the top of the picture, right of the banner: the bent world drops the far ground below it.
  const sky = { x: 780, y: 2, width: 480, height: 26 };
  const distance = (a, b) => +Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]).toFixed(1);
  report.hours = {};
  for (const [hour, iso] of [
    ["06h30", "2026-10-07T06:30:00+02:00"],
    ["12h", "2026-10-07T12:00:00+02:00"],
    ["18h30", "2026-10-07T18:30:00+02:00"],
    ["23h", "2026-10-07T23:00:00+02:00"],
  ]) {
    const page = await open(beach, iso, "sky-" + hour);
    report.hours[hour] = (await look(await pixels(page, sky))).rgb;
    await shot(page, `01-ciel-${hour}`, { sky: report.hours[hour], drawn: (await state(page)).sky });
    await page.close();
  }
  const h = report.hours;
  report.hourApart = {
    dawn: distance(h["06h30"], h["12h"]),
    dusk: distance(h["18h30"], h["12h"]),
    night: distance(h["23h"], h["12h"]),
  };
  assert(
    Object.values(report.hourApart).every((d) => d >= 12),
    `the sky changes with the hour (${JSON.stringify(report.hourApart)})`,
  );
  assert(h["23h"].reduce((a, b) => a + b) < h["12h"].reduce((a, b) => a + b) * 0.6, "at night the sky is dark");
  report.seasons = {};
  for (const [season, iso] of [
    ["strawberry", "2026-04-14T12:00:00+02:00"],
    ["lemon", "2026-07-14T12:00:00+02:00"],
    ["praline", "2026-10-07T12:00:00+02:00"],
    ["frost", "2027-01-14T12:00:00+01:00"],
  ]) {
    const page = await open(beach, iso, "sky-" + season);
    assert((await state(page)).season === season, `${iso.slice(0, 10)} is ${season}`);
    report.seasons[season] = (await look(await pixels(page, sky))).rgb;
    await shot(page, `02-ciel-${season}`, { sky: report.seasons[season] });
    await page.close();
  }
  const s = Object.entries(report.seasons);
  report.seasonApart = [];
  for (let a = 0; a < 4; a++)
    for (let b = a + 1; b < 4; b++)
      report.seasonApart.push({ pair: `${s[a][0]}/${s[b][0]}`, distance: distance(s[a][1], s[b][1]) });
  assert(
    report.seasonApart.every((p) => p.distance >= 8),
    `each season has its own noon sky (${JSON.stringify(report.seasonApart)})`,
  );
  // The sand in front of the player, still on a clear day, crossed by the flakes between two instants (the sea moves of
  // itself, so it is left out).
  // Left of the tree that stands in front of the camera on this beach: sand only.
  const ground = { x: 0, y: 380, width: 560, height: 240 };
  report.weather = {};
  for (const [kind, iso] of [
    ["rain", "2026-10-13T11:00:00+02:00"],
    ["snow", "2027-01-07T11:00:00+01:00"],
    ["clear", "2026-10-07T11:00:00+02:00"],
  ]) {
    const page = await open(beach, iso, "sky-" + kind),
      told = (await state(page)).weather;
    const first = await pixels(page, ground);
    await page.evaluate(
      () =>
        new Promise((r) => {
          let n = 0;
          const t = () => {
            if (++n >= 20) r();
            else requestAnimationFrame(t);
          };
          requestAnimationFrame(t);
        }),
    );
    report.weather[kind] = { told, moving: (await look(await pixels(page, ground), first)).changed };
    await shot(page, `03-${kind}-sur-la-plage`, report.weather[kind]);
    await page.close();
  }
  assert(
    report.weather.rain.told === "rain" && report.weather.snow.told === "snow" && report.weather.clear.told === "clear",
    `rain in autumn, snow in winter, nothing on a clear day (${JSON.stringify(report.weather)})`,
  );
  assert(
    report.weather.rain.moving >= report.weather.clear.moving + 0.002 &&
      report.weather.snow.moving >= report.weather.clear.moving + 0.002,
    `on the beach, far from the town, rain and snow fall (${JSON.stringify(report.weather)})`,
  );
  await lab.close();
});
