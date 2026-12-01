// Plan 020, lot B4: what stands on the island touches its ground, and the town's baked light meets the island's.
// 1. Contact shadows, A/B on the same view (`contactOff`): under the trees and gumdrops of the island, under the player,
//    in the village they used to lie on the salon floor, under the ground.
// 2. A bench at its game height, against the same view without it.
// 3. A gumdrop and its shadow together, the world bent or flat.
// 4. The seam between the baked town and the island: the brightness of each side at 10 h, 23 h, dawn and dusk, and on a
//    winter day and night.
import { review, assert, state, ready } from "./review-012-helpers.mjs";
import { installVillageDate } from "./village-date-clock.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";

const canvas = "canvas[data-engine]";
await review("island-anchoring", async ({ browser, base, report, shot }) => {
  const lab = await browser.newPage();
  const pixels = async (page, clip) => (await page.screenshot({ clip, type: "png" })).toString("base64");
  const compare = async (a, b) => {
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
        const on = await load(a),
          off = b ? await load(b) : null,
          n = on.length / 4,
          L = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        let sum = 0,
          r = 0,
          g = 0,
          bl = 0,
          darker = 0,
          lighter = 0;
        for (let i = 0; i < on.length; i += 4) {
          sum += L(on, i);
          r += on[i];
          g += on[i + 1];
          bl += on[i + 2];
          if (off) {
            const d = L(on, i) - L(off, i);
            if (d < -6) darker++;
            if (d > 6) lighter++;
          }
        }
        return {
          luminance: +(sum / n).toFixed(2),
          rgb: [r / n, g / n, bl / n].map((v) => +v.toFixed(1)),
          darker: off ? +(darker / n).toFixed(4) : null,
          lighter: off ? +(lighter / n).toFixed(4) : null,
        };
      },
      { a, b },
    );
  };
  const open = async (at, iso, tag, furniture = []) => {
    const date = new Date(iso),
      doc = createVillageDocument(),
      save = initialVillage(date);
    doc.objects[0].position = [at.x, 0.22, at.z];
    doc.quality = "balanced";
    if (furniture.length) save.world = { version: 1, furniture };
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
      { doc, save, tag },
    );
    await page.goto(new URL("apps/game/", base).href);
    await ready(page);
    await page.waitForFunction(
      (s) =>
        document.querySelector(s)?.dataset.tool === "explore" && document.querySelector(s).dataset.grounded === "1",
      canvas,
    );
    // Enough frames for the camera to arrive and the lightmaps to settle, however slow the machine.
    await page.evaluate(
      () =>
        new Promise((r) => {
          let n = 0;
          const t = () => {
            if (++n >= 240) r();
            else requestAnimationFrame(t);
          };
          requestAnimationFrame(t);
        }),
    );
    await page.waitForTimeout(1200);
    return page;
  };
  const frames = (page) =>
    page.evaluate(
      () =>
        new Promise((r) => {
          let n = 0;
          const t = () => {
            if (++n >= 12) r();
            else requestAnimationFrame(t);
          };
          requestAnimationFrame(t);
        }),
    );
  const ab = async (page, clip, name) => {
    const on = await pixels(page, clip);
    await page.locator(canvas).evaluate((c) => {
      c.dataset.contactOff = "1";
    });
    await frames(page);
    const off = await pixels(page, clip);
    await shot(page, `${name}-sans`);
    await page.locator(canvas).evaluate((c) => {
      delete c.dataset.contactOff;
    });
    await frames(page);
    return compare(on, off);
  };

  // 1. In a grove west of the town.
  const grove = await open({ x: -1.75, z: 0.2 }, "2026-10-22T10:00:00+02:00", "anchor-grove");
  await shot(grove, "01-bosquet-avec", { mascot: (await state(grove)).mascot });
  report.grove = await ab(grove, { x: 0, y: 80, width: 1280, height: 700 }, "01-bosquet");
  // Under the player: a band of ground just below the gel's foot, at the picture's centre (not the gel itself, whose
  // face blinks between two pictures).
  report.player = await ab(grove, { x: 560, y: 480, width: 160, height: 22 }, "02-sous-le-joueur");
  await grove.close();
  // Between the two pictures a bug or a leaf may move: what lightens is that, and stays small beside what the shadows darken.
  assert(
    report.grove.darker >= 0.01 && report.grove.lighter <= report.grove.darker / 3,
    `contact shadows darken the grove's ground, and lighten nothing (${JSON.stringify(report.grove)})`,
  );
  assert(
    report.player.darker >= 0.2 && report.player.lighter <= 0.02,
    `the player has its shadow on the island's ground (${JSON.stringify(report.player)})`,
  );

  // 2. A bench in open meadow, at the height the game sets it down (the bottom of its solid on the grass; Astra's review
  // of B4: at 0.117 m it sank into the ground and had no shadow, while the grove's own shadows passed for it). The same
  // view without the bench is the witness: what the shadows darken there must not count.
  const meadow = async (furniture, tag) => {
    const page = await open({ x: -2.34, z: 0.04 }, "2026-10-22T10:00:00+02:00", tag, furniture);
    const frame = { x: 0, y: 80, width: 1280, height: 700 };
    const on = await pixels(page, frame);
    await page.locator(canvas).evaluate((c) => {
      c.dataset.contactOff = "1";
    });
    await frames(page);
    const off = await pixels(page, frame);
    await shot(page, `03-${tag}-sans`);
    await page.locator(canvas).evaluate((c) => {
      delete c.dataset.contactOff;
    });
    await frames(page);
    await shot(page, `03-${tag}`);
    await page.close();
    return { on, off };
  };
  const withBench = await meadow([{ item: "bench", position: [-2.34, 0.1426, -0.09] }], "banc"),
    without = await meadow([], "sans-banc");
  // Pixels the shadows darken with the bench and do not darken without it: the bench's own shadow.
  await lab.bringToFront();
  report.bench = await lab.evaluate(
    async ({ a, b, c, d }) => {
      const load = async (data) => {
        const img = new Image();
        img.src = "data:image/png;base64," + data;
        await img.decode();
        const k = document.createElement("canvas");
        k.width = img.width;
        k.height = img.height;
        const g = k.getContext("2d");
        g.drawImage(img, 0, 0);
        return g.getImageData(0, 0, k.width, k.height).data;
      };
      const [on, off, on0, off0] = await Promise.all([a, b, c, d].map(load)),
        L = (x, i) => 0.2126 * x[i] + 0.7152 * x[i + 1] + 0.0722 * x[i + 2],
        n = on.length / 4;
      let bench = 0,
        witness = 0;
      for (let i = 0; i < on.length; i += 4) {
        const dark = L(on, i) - L(off, i) < -6,
          dark0 = L(on0, i) - L(off0, i) < -6;
        if (dark && !dark0) bench++;
        if (dark0 && !dark) witness++;
      }
      return { bench: +(bench / n).toFixed(4), witnessOnly: +(witness / n).toFixed(4) };
    },
    { a: withBench.on, b: withBench.off, c: without.on, d: without.off },
  );
  assert(
    report.bench.bench >= 0.002 && report.bench.bench > report.bench.witnessOnly * 3,
    `a bench set down in the meadow darkens ground that the same view without it does not (${JSON.stringify(report.bench)})`,
  );

  // 3. Bent and flat, a gumdrop and its shadow stay together (Astra's review of B4: drawn instanced, the island's decor did
  // not follow the bend while its shadow did, and a gumdrop on the west beach hung above it). The gumdrop is the pink in
  // the picture's top right; its shadow, what the contact shadows darken there. Its shadow must lie at its foot.
  {
    const page = await open({ x: -2.925, z: -0.495 }, "2026-10-22T10:00:00+02:00", "anchor-gumdrop");
    const clip = { x: 900, y: 60, width: 380, height: 220 };
    const look = async (name) => {
      const on = await pixels(page, clip);
      await page.locator(canvas).evaluate((c) => {
        c.dataset.contactOff = "1";
      });
      await frames(page);
      const off = await pixels(page, clip);
      await page.locator(canvas).evaluate((c) => {
        delete c.dataset.contactOff;
      });
      await frames(page);
      await shot(page, name);
      await lab.bringToFront();
      return lab.evaluate(
        async ({ a, b }) => {
          const load = async (data) => {
            const img = new Image();
            img.src = "data:image/png;base64," + data;
            await img.decode();
            const k = document.createElement("canvas");
            k.width = img.width;
            k.height = img.height;
            const g = k.getContext("2d");
            g.drawImage(img, 0, 0);
            return { d: g.getImageData(0, 0, k.width, k.height).data, w: img.width };
          };
          const [{ d: on, w }, { d: off }] = await Promise.all([load(a), load(b)]),
            L = (x, i) => 0.2126 * x[i] + 0.7152 * x[i + 1] + 0.0722 * x[i + 2];
          let pink = [],
            shade = [];
          for (let i = 0; i < on.length; i += 4) {
            const x = (i / 4) % w,
              y = Math.floor(i / 4 / w);
            if (off[i] - off[i + 1] > 45 && off[i] - off[i + 2] > 15 && off[i] > 150) pink.push([x, y]);
            if (L(on, i) - L(off, i) < -6) shade.push([x, y]);
          }
          const box = (ps) =>
            ps.length
              ? {
                  x0: Math.min(...ps.map((p) => p[0])),
                  x1: Math.max(...ps.map((p) => p[0])),
                  y0: Math.min(...ps.map((p) => p[1])),
                  y1: Math.max(...ps.map((p) => p[1])),
                  cx: +(ps.reduce((s, p) => s + p[0], 0) / ps.length).toFixed(1),
                  cy: +(ps.reduce((s, p) => s + p[1], 0) / ps.length).toFixed(1),
                  n: ps.length,
                }
              : null;
          return { gumdrop: box(pink), shadow: box(shade) };
        },
        { a: on, b: off },
      );
    };
    report.gumdrop = { bent: await look("05-bonbon-courbe") };
    await page.locator(canvas).evaluate((c) => {
      c.dataset.bendOff = "1";
    });
    await page
      .waitForFunction(
        (s) =>
          !document.querySelector(s).dataset.bend || JSON.parse(document.querySelector(s).dataset.bend).curve === 0,
        canvas,
      )
      .catch(() => {});
    await frames(page);
    await page.waitForTimeout(400);
    report.gumdrop.flat = await look("05-bonbon-a-plat");
    await page.locator(canvas).evaluate((c) => {
      delete c.dataset.bendOff;
    });
    await page.close();
    for (const view of ["bent", "flat"]) {
      const { gumdrop: g, shadow: h } = report.gumdrop[view];
      assert(
        g &&
          h &&
          g.n > 200 &&
          h.cx >= g.x0 &&
          h.cx <= g.x1 &&
          h.cy >= g.y1 - 0.35 * (g.y1 - g.y0) &&
          h.cy <= g.y1 + 0.6 * (g.y1 - g.y0),
        `${view === "bent" ? "bent" : "flat"}, the gumdrop's shadow lies at its foot (${JSON.stringify(report.gumdrop[view])})`,
      );
    }
  }

  // 4. The seam at four hours, west of the town: the island's grass left, the town's ground right; in October, and in
  // December, when the island is snow (Astra's review of B4: the winter night moved the seam by 7 %).
  report.seam = {};
  for (const [hour, iso] of [
    ["10h", "2026-10-22T10:00:00+02:00"],
    ["23h", "2026-10-22T23:00:00+02:00"],
    ["06h30", "2026-10-22T06:30:00+02:00"],
    ["18h30", "2026-10-22T18:30:00+02:00"],
    ["hiver-10h", "2026-12-22T10:00:00+01:00"],
    ["hiver-23h", "2026-12-22T23:00:00+01:00"],
  ]) {
    const page = await open({ x: -1.36, z: 0.3 }, iso, "anchor-seam-" + hour);
    const island = await compare(await pixels(page, { x: 470, y: 600, width: 200, height: 180 })),
      town = await compare(await pixels(page, { x: 830, y: 560, width: 120, height: 60 }));
    report.seam[hour] = { island: island.rgb, town: town.rgb, ratio: +(town.luminance / island.luminance).toFixed(3) };
    await shot(page, `04-limite-${hour}`, report.seam[hour]);
    await page.close();
  }
  // Each hour against 10 h of its own season.
  report.seamShift = Object.fromEntries(
    Object.entries(report.seam).map(([h, v]) => [
      h,
      +(v.ratio / report.seam[h.startsWith("hiver") ? "hiver-10h" : "10h"].ratio - 1).toFixed(3),
    ]),
  );
  // The two sides differ by their colours (a paved town, a meadow); what must not change with the hour is how they compare.
  assert(
    Math.abs(report.seamShift["23h"]) <= 0.05,
    `at 23 h the town and the island keep the brightness they have at 10 h, to 5 % (${JSON.stringify(report.seamShift)})`,
  );
  assert(
    Math.abs(report.seamShift["hiver-23h"]) <= 0.05,
    `so do they on a winter night, the island under snow (${JSON.stringify(report.seamShift)})`,
  );
  await lab.close();
});
