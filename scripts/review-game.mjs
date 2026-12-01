// Plan 019, lot 4: apps/game plays the village as the player mascot, without the editor's tools.
import { review, assert, state, ready, hold } from "./review-012-helpers.mjs";
import { walkTownTo } from "./town-review-kit.mjs";
/** The game camera looks north. */
const GAME_AXIS = [0, 1];
import { installVillageDate } from "./village-date-clock.mjs";
import { groundFinds, readVillageSave } from "./village-review-kit.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { dailyPickups, dryPoint } from "#sim/items.ts";
import { NavGrid } from "#world/navgrid.ts";
import { TOWN_SCALE as K } from "../src/physics/town-layout.ts";

const visible = (page, testid) => page.getByTestId(testid).isVisible();
await review("game", async ({ browser, base, report, shot }) => {
  const date = new Date("2026-10-22T10:00:00+02:00"),
    doc = createVillageDocument(),
    nav = new NavGrid(doc),
    item = dailyPickups("2026-10-22", doc)[0],
    spawn = nav.nearest(item);
  assert(dryPoint(doc, spawn.x, spawn.z, 0.03), "the player starts on a dry walking cell");
  doc.objects[0].position = [spawn.x, 0.22, spawn.z];
  doc.quality = "balanced";
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  page.setDefaultTimeout(90000);
  page.on("pageerror", (e) => report.errors.push(String(e)));
  await installVillageDate(page, date);
  // The game reads the village from the shared draft (phase 0); a fresh context has no save yet.
  await page.addInitScript((doc) => {
    if (!sessionStorage.getItem("game-seeded")) {
      localStorage.clear();
      localStorage.setItem("jelly-text-draft-v1", JSON.stringify(doc));
      sessionStorage.setItem("game-seeded", "1");
    }
  }, doc);
  await page.goto(new URL("apps/game/", base).href);
  await ready(page);
  assert((await page.title()) === "Village bonbon", "game page title");
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.tool === "explore");
  assert(
    !(await visible(page, "chrome-toolbar")) &&
      !(await visible(page, "explore-leave")) &&
      (await visible(page, "village-banner")),
    "no editor toolbar, no way out of Incarner, village banner shown",
  );
  await page.waitForFunction(() => document.querySelector("canvas[data-engine]").dataset.grounded === "1");
  await shot(page, "01-jeu-au-lancement", { state: await state(page) });

  const start = (await state(page)).mascot;
  await hold(page, "ArrowLeft", 600);
  await page.waitForTimeout(300);
  assert((await state(page)).mascot !== start, "arrow keys walk the player at once");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(800);
  assert((await state(page)).tool === "explore", "Escape keeps the player embodied");
  await page.keyboard.press("Backspace");
  await page.waitForTimeout(500);
  assert((await state(page)).tool === "explore" && (await state(page)).mascot, "Backspace never deletes the player");

  for (const p of nav.path(
    nav.nearest({
      x: Number((await state(page)).mascot.split(",")[0]),
      z: Number((await state(page)).mascot.split(",")[2]),
    }),
    { x: item.x, z: item.z },
  ))
    await walkTownTo(page, [p.x / K, p.z / K], {
      maxSteps: 100,
      tolerance: 0.013,
      hopOverObstacles: true,
      axis: GAME_AXIS,
    });
  await page.getByTestId("village-target").filter({ hasText: "Ramasser" }).waitFor();
  await page.keyboard.press("e");
  await page.waitForFunction(
    (n) => Number(document.querySelector("canvas[data-engine]").dataset.villagePickups) === n,
    groundFinds(doc, "2026-10-22") - 1,
  );
  const save = await (async () => {
    for (let n = 0; n < 50; n++) {
      const s = await readVillageSave(page);
      if (s?.pockets.length) return s;
      await page.waitForTimeout(100);
    }
    return null;
  })();
  assert(
    save?.pockets.some((p) => p.item === item.item),
    "Action picks up a find into the saved pockets",
  );
  await page.keyboard.press("i");
  await page.getByTestId("village-panel").waitFor();
  await shot(page, "02-poches-en-jeu");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  assert(
    !(await visible(page, "village-panel")) && (await state(page)).tool === "explore",
    "Escape closes the pockets and play resumes",
  );

  // One live WebGPU page at a time: a second village starting beside the first can starve on a loaded machine.
  await page.close();
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  phone.setDefaultTimeout(90000);
  phone.on("pageerror", (e) => report.errors.push(String(e)));
  await installVillageDate(phone, date);
  await phone.goto(new URL("apps/game/", base).href);
  // Not ready(): it would close an editor help that must never open here.
  await phone.waitForSelector("#status[hidden]", { state: "attached", timeout: 90000 });
  await phone.waitForTimeout(1500);
  await phone.waitForFunction(() => document.querySelector("canvas[data-engine]")?.dataset.tool === "explore");
  assert(
    !(await visible(phone, "chrome-toolbar")) && (await visible(phone, "village-banner")),
    "phone: no toolbar, village banner",
  );
  assert(
    !(await phone.getByRole("heading", { name: "Pour commencer" }).isVisible()),
    "phone: the editor help never opens in the game",
  );
  await shot(phone, "03-jeu-telephone", { state: await state(phone) });
});
