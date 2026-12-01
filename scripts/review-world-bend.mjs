// Plan 020, lot B2: the village rolls away from the game camera, and nothing comes loose from the ground.
// 1. Audit: every material drawn in play is bent, by one of the two routes of src/graphics/world-bend.ts.
// 2. Pictures before and after, from the same place: in town, on the island, on an upright phone.
// 3. The sight line (B1) still keeps the player in view where the decor stands in front, with the world bent.
// 4. Out of play (furnishing), the bend is gone.
import { review, assert, state, ready } from "./review-012-helpers.mjs";
import { installVillageDate } from "./village-date-clock.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { NavGrid } from "#world/navgrid.ts";
import { BEND } from "../src/graphics/world-bend.ts";

const canvas = "canvas[data-engine]";
await review("world-bend", async ({ browser, base, report, shot }) => {
  const date = new Date("2026-10-22T10:00:00+02:00"),
    nav = new NavGrid(createVillageDocument());
  const open = async (at, tag, viewport = { width: 1280, height: 860 }) => {
    const doc = createVillageDocument();
    doc.objects[0].position = [at.x, 0.22, at.z];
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
    await page.locator(canvas).evaluate((c) => {
      c.dataset.sightProbe = "1";
      c.dataset.bendAudit = "1";
    });
    // The town's model is in the scene (the probe counts its meshes) and the bend has eased in.
    await page.waitForFunction(
      ({ s, curve }) =>
        Number(document.querySelector(s).dataset.sight?.split(",")[4]) > 12 &&
        Math.abs(JSON.parse(document.querySelector(s).dataset.bend ?? '{"curve":0}').curve - curve) < 1e-6,
      { s: canvas, curve: BEND.curve },
    );
    await page.waitForTimeout(1500);
    return page;
  };
  const audit = async (page) => JSON.parse((await state(page)).bend);
  /** The same view flat, then bent again. */
  const flat = async (page, name) => {
    await page.locator(canvas).evaluate((c) => {
      c.dataset.bendOff = "1";
    });
    await page.waitForFunction((s) => JSON.parse(document.querySelector(s).dataset.bend).curve === 0, canvas);
    await page.waitForTimeout(400);
    await shot(page, name, { bend: await audit(page) });
    await page.locator(canvas).evaluate((c) => {
      delete c.dataset.bendOff;
    });
    await page.waitForFunction(
      ({ s, curve }) => Math.abs(JSON.parse(document.querySelector(s).dataset.bend).curve - curve) < 1e-6,
      { s: canvas, curve: BEND.curve },
    );
    await page.waitForTimeout(400);
  };
  report.places = {};
  for (const [name, x, z, viewport] of [
    ["ville", -1.1, 0.1],
    ["ile", -2.19, 0.11],
    ["derriere-une-maison", -0.91, 0.03],
    ["telephone", -2.19, 0.11, { width: 390, height: 844 }],
  ]) {
    const page = await open(nav.nearest({ x, z }), "bend-" + name, viewport),
      bent = await audit(page),
      s = await state(page);
    report.places[name] = { mascot: s.mascot, sight: s.sight, wearing: s.sightWorn, bend: bent };
    await shot(page, `${name}-courbe`, { mascot: s.mascot, sight: s.sight, bend: bent });
    await flat(page, `${name}-plat`);
    assert(Math.abs(bent.curve - BEND.curve) < 1e-6, `${name}: in play the world is bent (${bent.curve})`);
    assert(
      bent.materials > 30 && !bent.missing.length,
      `${name}: every drawn material is bent (${bent.materials} materials, missing: ${bent.missing.join(", ")})`,
    );
    assert(
      bent.projected + bent.displaced === bent.materials && bent.displaced > 0,
      `${name}: the gel takes the displaced route, the rest the projected one (${bent.projected} + ${bent.displaced})`,
    );
    // Nothing floats or sinks: no face drawn runs far enough north to south to stray from the curve by 5 mm.
    assert(
      bent.strays < 0.005,
      `${name}: no drawn face strays from the curve by more than 5 mm (${(bent.strays * 1000).toFixed(2)} mm, longest face ${(bent.longest * 100).toFixed(1)} cm in ${bent.longestIn})`,
    );
    assert(s.sight.startsWith("1.00"), `${name}: the player is in view with the world bent (${s.sight})`);
    if (name === "derriere-une-maison")
      assert(
        Number(s.sight.split(",")[1]) < 0.5 && s.sightWorn,
        `behind a house the decor hides the player and opens (${s.sight}, ${s.sightWorn})`,
      );
    await page.close();
  }
  // Out of play, in the editor on the same village: no bend, though every material carries it (it adds an exact zero).
  const doc = createVillageDocument();
  doc.quality = "balanced";
  const editor = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  editor.setDefaultTimeout(90000);
  editor.on("pageerror", (e) => report.errors.push(String(e)));
  await installVillageDate(editor, date);
  await editor.addInitScript(
    ({ doc, save }) => {
      if (!sessionStorage.getItem("bend-editor")) {
        localStorage.clear();
        localStorage.setItem("jelly-text-draft-v1", JSON.stringify(doc));
        localStorage.setItem("jelly-village-v1", JSON.stringify(save));
        indexedDB.deleteDatabase("jelly-save");
        sessionStorage.setItem("bend-editor", "1");
      }
    },
    { doc, save: initialVillage(date) },
  );
  await editor.goto(base);
  await ready(editor);
  await editor.locator(canvas).evaluate((c) => {
    c.dataset.bendAudit = "1";
  });
  await editor.waitForFunction((s) => document.querySelector(s).dataset.bend, canvas);
  await editor.waitForTimeout(2500);
  report.editor = JSON.parse((await state(editor)).bend);
  await shot(editor, "editeur-plat", { bend: report.editor });
  assert(
    report.editor.curve === 0 && report.editor.unculled === 0,
    `in the editor the world is flat (${JSON.stringify(report.editor)})`,
  );
  assert(
    !report.editor.missing.length,
    `and its materials are ready all the same (${report.editor.missing.join(", ")})`,
  );
  await editor.close();
});
