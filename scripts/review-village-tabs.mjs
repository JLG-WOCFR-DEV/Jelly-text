// Audit of 28 October, B2: two pages of one browser share the village save. Neither puts back an older village,
// and a page left behind by another stops saving and says so.
import { review, assert, ready } from "./review-012-helpers.mjs";
import { installVillageDate } from "./village-date-clock.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { readVillageSave, waitForVillageSave } from "./village-review-kit.mjs";

await review("village-tabs", async ({ browser, base, report, shot }) => {
  const date = new Date("2026-10-22T10:00:00+02:00"),
    doc = createVillageDocument();
  doc.quality = "balanced";
  const save = { ...initialVillage(date), nuggets: 123, ambience: 0 };
  // One context: the pages share localStorage and IndexedDB, as two tabs do.
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const open = async () => {
    const page = await context.newPage();
    page.setDefaultTimeout(90000);
    page.on("pageerror", (e) => report.errors.push(String(e)));
    await installVillageDate(page, date);
    return page;
  };
  const options = async (page) => {
    await page.bringToFront();
    if (await page.getByTestId("village-panel").isVisible()) await page.getByTestId("village-close").click();
    await page.getByTestId("village-options").click();
  };
  const choose = async (page, name) => {
    await options(page);
    await page.getByRole("button", { name }).click();
  };

  const first = await open();
  await first.addInitScript(
    ({ doc, save }) => {
      if (sessionStorage.getItem("village-recipe-seeded")) return;
      localStorage.clear();
      localStorage.setItem("jelly-text-draft-v1", JSON.stringify(doc));
      localStorage.setItem("jelly-village-v1", JSON.stringify(save));
      indexedDB.deleteDatabase("jelly-save");
      sessionStorage.setItem("village-recipe-seeded", "1");
    },
    { doc, save },
  );
  await first.goto(base);
  await ready(first);
  await waitForVillageSave(first, (s) => s.nuggets === 123 && !!s.world);

  // An idle page leaving after another one saved.
  const idle = await open();
  await idle.goto(base);
  await ready(idle);
  report.simultaneousTabs = context.pages().length;
  await choose(first, /^Ambiance : muet/);
  await waitForVillageSave(first, (s) => s.ambience === 0.05);
  // A real departure may tear the page down before its write lands; the event alone is what saves, so it is sent first.
  await idle.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false })));
  await first.waitForTimeout(1500);
  const afterIdle = await readVillageSave(first);
  report.afterIdle = { ambience: afterIdle.ambience, nuggets: afterIdle.nuggets };
  assert(
    afterIdle.ambience === 0.05 && afterIdle.nuggets === 123,
    `an idle page leaving keeps the other page's change (${JSON.stringify(report.afterIdle)})`,
  );
  await idle.goto("about:blank");
  await first.waitForTimeout(1000);
  assert((await readVillageSave(first)).ambience === 0.05, "navigating the idle page away changes nothing either");
  await idle.close();

  // A page that changes the village after another one saved.
  const behind = await open();
  await behind.goto(base);
  await ready(behind);
  await choose(first, /^Ambiance : doux/);
  await waitForVillageSave(first, (s) => s.ambience === 0.12);
  await choose(behind, /^Moins de réflexes : non/);
  await behind.waitForTimeout(1500);
  const afterBehind = await readVillageSave(first);
  report.afterBehind = { ambience: afterBehind.ambience, lessReflex: afterBehind.lessReflex };
  assert(
    afterBehind.ambience === 0.12 && !afterBehind.lessReflex,
    `the page behind does not overwrite the save (${JSON.stringify(report.afterBehind)})`,
  );
  await behind.getByTestId("village-unsaved").waitFor({ state: "visible", timeout: 5000 });
  const banner = await behind.getByTestId("village-unsaved").textContent();
  report.banner = banner;
  assert(banner === "Modifié dans un autre onglet", "the page behind says the village changed elsewhere");
  await options(behind);
  await shot(behind, "01-onglet-en-retard");
  assert(
    await behind.getByText("Ton village a changé dans un autre onglet").isVisible(),
    "the village panel explains what to do",
  );
  await behind.goto("about:blank");
  await first.waitForTimeout(1000);
  assert((await readVillageSave(first)).ambience === 0.12, "leaving the page behind changes nothing either");

  // Reloading the page behind finds the latest village and saves again.
  await behind.goto(base);
  await ready(behind);
  assert(await behind.getByTestId("village-unsaved").isHidden(), "after a reload the page saves again");
  await choose(behind, /^Moins de réflexes : non/);
  const reloaded = await waitForVillageSave(behind, (s) => s.lessReflex === true);
  report.reloaded = { ambience: reloaded.ambience, lessReflex: reloaded.lessReflex };
  assert(reloaded.ambience === 0.12, "the reloaded page builds on the other page's change");
  await options(behind);
  assert(
    await behind.getByRole("button", { name: "Ambiance : présent" }).isVisible(),
    "the reloaded page shows the latest ambience",
  );
  await shot(behind, "02-apres-rechargement");
  await first.close();
});
