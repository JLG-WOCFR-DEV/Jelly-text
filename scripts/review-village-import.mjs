// Audit of 28 October, B1: importing a save file through the real file chooser brings back its furniture, pockets
// and nuggets, at once, after play resumes and after a reload, into an empty village and into a furnished one.
import { review, assert, ready, state } from "./review-012-helpers.mjs";
import { freshVillage, readVillageSave, waitForVillageSave } from "./village-review-kit.mjs";
import { initialVillage } from "#sim/store.ts";
import { encodeSave } from "#save/envelope.ts";

await review("village-import", async ({ browser, base, report, shot }) => {
  const date = new Date("2026-10-22T10:00:00+02:00");
  const fileWith = (nuggets, pockets, furniture) => {
    const save = initialVillage(date);
    save.nuggets = nuggets;
    save.pockets = pockets;
    save.world = { version: 1, furniture };
    return encodeSave(save, date);
  };
  const importFile = async (page, name, text) => {
    if (await page.getByTestId("village-panel").isVisible()) await page.getByTestId("village-close").click();
    await page.getByTestId("village-options").click();
    const chooser = page.waitForEvent("filechooser");
    await page.getByTestId("village-import").click();
    await (await chooser).setFiles({ name, mimeType: "application/json", buffer: Buffer.from(text) });
    await page.getByTestId("village-import-confirm").click();
    await page.getByRole("heading", { name: "Village importé", exact: true }).waitFor();
  };
  const furniture = async (page) => Number((await state(page)).furniture);
  const matches = (save, expected) =>
    save.nuggets === expected.nuggets &&
    JSON.stringify(save.pockets) === JSON.stringify(expected.pockets) &&
    JSON.stringify(save.world?.furniture) === JSON.stringify(expected.furniture);
  const check = async (page, expected, moment) => {
    const saved = await waitForVillageSave(page, (s) => matches(s, expected), 5000).catch(() => readVillageSave(page));
    const seen = { furniture: await furniture(page), nuggets: await page.getByTestId("village-nuggets").textContent() };
    report[moment] = {
      seen,
      saved: { nuggets: saved.nuggets, pockets: saved.pockets, furniture: saved.world?.furniture },
    };
    assert(matches(saved, expected), `${moment}: the save matches the file (${JSON.stringify(report[moment].saved)})`);
    assert(
      seen.furniture === expected.furniture.length && seen.nuggets === `${expected.nuggets} pépites`,
      `${moment}: the village shows the file (${JSON.stringify(seen)})`,
    );
  };
  const resume = async (page) => {
    await page.keyboard.press("Escape");
    await page.getByTestId("tool-explore").click();
    await page.keyboard.down("ArrowUp");
    await page.waitForTimeout(600);
    await page.keyboard.up("ArrowUp");
    await page.waitForTimeout(800);
  };

  // Into an empty village.
  const page = await freshVillage(browser, base, report, { date });
  assert((await furniture(page)) === 0, "the village starts without furniture");
  const first = {
    nuggets: 321,
    pockets: [{ item: "sugar", quantity: 2 }],
    furniture: [{ item: "bench:1", position: [-2.1, 0.13, 0.1] }],
  };
  await importFile(page, "village-meuble.json", fileWith(first.nuggets, first.pockets, first.furniture));
  await check(page, first, "emptyNow");
  await shot(page, "01-import-village-vide");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Meta+z");
  await page.waitForTimeout(800);
  assert((await furniture(page)) === 1, "undo does not take the imported bench away");
  await resume(page);
  await check(page, first, "emptyAfterPlay");
  await page.reload();
  await ready(page);
  await check(page, first, "emptyAfterReload");

  // Into a furnished village: the file's furniture replaces it, and the old pieces are not refunded to the pockets.
  const second = {
    nuggets: 45,
    pockets: [{ item: "dragee", quantity: 1 }],
    furniture: [
      { item: "lamp", position: [-0.4, 0.13, 0.3] },
      { item: "flower:2", position: [-0.2, 0.13, 0.35] },
    ],
  };
  await importFile(page, "autre-village.json", fileWith(second.nuggets, second.pockets, second.furniture));
  await check(page, second, "furnishedNow");
  await shot(page, "02-import-village-meuble");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Meta+z");
  await page.waitForTimeout(800);
  assert((await furniture(page)) === 2, "undo does not bring the previous village's bench back");
  await resume(page);
  await check(page, second, "furnishedAfterPlay");
  await page.reload();
  await ready(page);
  await check(page, second, "furnishedAfterReload");
  await shot(page, "03-apres-rechargement");
});
