// Plan 020, C3: the tool in hand, on the game page. The mascot carries it, swings it, keeps it across a reload,
// and stands still with it under reduced motion. What the action key does with it is covered by `village-activities`,
// `village-orchard`, `village-garden` and `village-tools`.
import { review, assert, state, ready } from "./review-012-helpers.mjs";
import { installVillageDate } from "./village-date-clock.mjs";
import { readVillageSave, waitForVillageSave } from "./village-review-kit.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { TOOLS } from "#sim/tools.ts";
import { GESTURES } from "../src/graphics/held-tool.ts";
import { NavGrid } from "#world/navgrid.ts";

const canvas = "canvas[data-engine]";
await review("village-hand", async ({ browser, base, report, shot }) => {
  const date = new Date("2026-10-22T10:00:00+02:00"),
    at = new NavGrid(createVillageDocument()).nearest({ x: -2.45, z: 0.35 });
  const open = async (tag, media) => {
    const doc = createVillageDocument();
    doc.objects[0].position = [at.x, 0.22, at.z];
    doc.quality = "balanced";
    const save = initialVillage(date);
    save.pockets = TOOLS.map((t) => ({ item: t.id, quantity: 1 }));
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
      { doc, save, tag },
    );
    await page.goto(new URL("apps/game/", base).href);
    await ready(page);
    await page.waitForFunction(
      (s) =>
        document.querySelector(s)?.dataset.tool === "explore" && document.querySelector(s).dataset.grounded === "1",
      canvas,
    );
    await page.waitForTimeout(2500);
    return page;
  };
  const hold = async (page, tool) => {
    await page.getByTestId("village-tools").click();
    await page.getByTestId(`wheel-tool-${tool || "empty"}`).click();
    await page.waitForFunction(({ s, tool }) => document.querySelector(s).dataset.heldTool === tool, {
      s: canvas,
      tool,
    });
    await page.waitForTimeout(250);
  };
  const swing = (page) =>
    page.locator(canvas).evaluate((c) => {
      c.dataset.swingTool = "1";
    });
  const page = await open("hand");
  assert((await state(page)).heldTool === "", "a new village starts with empty hands");
  await shot(page, "00-mains-vides");
  report.tools = {};
  for (const { id } of TOOLS) {
    await hold(page, id);
    assert((await state(page)).toolPose === "0.00,0.00,0.000", `${id}: carried at rest`);
    await shot(page, `01-${id}-en-main`, { held: (await state(page)).heldTool });
    // Half way through its gesture the tool is far from rest; at the end it is back.
    const before = (await state(page)).toolGesture;
    await swing(page);
    await page.waitForFunction(({ s, before }) => document.querySelector(s).dataset.toolGesture !== before, {
      s: canvas,
      before,
    });
    const moved = await page.waitForFunction(
      (s) => {
        const p = document.querySelector(s).dataset.toolPose.split(",").map(Number);
        return Math.abs(p[0]) > 0.4 || Math.abs(p[1]) > 0.4 ? p : null;
      },
      canvas,
      { timeout: 3000 },
    );
    await shot(page, `02-${id}-geste`, { pose: await moved.jsonValue(), gesture: (await state(page)).toolGesture });
    await page.waitForFunction((s) => document.querySelector(s).dataset.toolPose === "0.00,0.00,0.000", canvas, {
      timeout: 3000,
    });
    report.tools[id] = { gesture: (await state(page)).toolGesture, seconds: GESTURES[id].seconds };
  }
  // The hand is saved: the last tool taken is still there after a reload.
  const last = TOOLS[TOOLS.length - 1].id;
  await waitForVillageSave(page, (s) => s.tools?.held === last);
  await page.reload();
  await ready(page);
  await page.waitForFunction(({ s, last }) => document.querySelector(s)?.dataset.heldTool === last, {
    s: canvas,
    last,
  });
  report.reloaded = (await readVillageSave(page)).tools;
  assert(
    report.reloaded.version === 2 && report.reloaded.held === last,
    `the tool in hand survives a reload (${JSON.stringify(report.reloaded)})`,
  );
  await hold(page, "");
  assert((await state(page)).toolPose === "", "put away, nothing is carried");
  await waitForVillageSave(page, (s) => s.tools?.held === null);
  await page.close();

  // Reduced motion: the gesture is counted (the deed is done) and the tool does not move.
  const calm = await open("hand-calm", { reducedMotion: "reduce" });
  await hold(calm, "net");
  const before = (await state(calm)).toolGesture;
  await swing(calm);
  await calm.waitForFunction(({ s, before }) => document.querySelector(s).dataset.toolGesture !== before, {
    s: canvas,
    before,
  });
  const poses = [];
  for (let n = 0; n < 8; n++) {
    poses.push((await state(calm)).toolPose);
    await calm.waitForTimeout(60);
  }
  report.reduced = [...new Set(poses)];
  assert(
    report.reduced.length === 1 && report.reduced[0] === "0.00,0.00,0.000",
    `under reduced motion the tool stays at rest (${report.reduced})`,
  );
  await shot(calm, "03-mouvement-reduit");
  await calm.close();
});
