// Plan 019, phase 3, lot 9: tools wear out. A watering can and a shovel at their last uses break, and the workshop makes a can again.
import { review, assert } from "./review-012-helpers.mjs";
import {
  freshVillage,
  moveVillagePlayer,
  waitForVillageSave,
  inHand,
  selectPocketItem,
} from "./village-review-kit.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { encodeSave } from "#save/envelope.ts";
import { dailyPickups } from "#sim/items.ts";
import { WATERING_CAN, plantId, plotKey } from "#sim/garden.ts";
import { durability } from "#sim/tools.ts";
import { gardenTiles, plotCenter } from "#world/garden.ts";
import { townIsland, levelAt } from "#world/island.ts";
import { TOWN, TOWN_SCALE as K } from "../src/physics/town-layout.ts";
await review("village-tools", async ({ browser, base, report, shot }) => {
  const doc = createVillageDocument(),
    date = new Date("2026-10-22T10:00:00+02:00"),
    island = townIsland(),
    tiles = gardenTiles(island),
    save = initialVillage(date);
  const open = (i, j) => {
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 3; di++)
        if (!tiles.has(plotKey(i + di, j + dj)) || levelAt(island, i + di, j + dj) !== 1) return false;
    return true;
  };
  const first = [...tiles].map((k) => k.split(",").map(Number)).find(([i, j]) => open(i, j));
  assert(first, "a meadow bed");
  const a = plotKey(first[0], first[1]),
    b = plotKey(first[0] + 2, first[1]),
    mint = plantId("mint", "red");
  save.pockets = [
    { item: WATERING_CAN, quantity: 1 },
    { item: "shovel", quantity: 1 },
    { item: "sugar", quantity: 2 },
    { item: "dragee", quantity: 1 },
  ];
  save.collected = dailyPickups(save.day, doc).map((p) => p.id);
  save.garden = {
    version: 1,
    day: save.day,
    plots: { [a]: { plant: mint, blooms: "2026-10-20" }, [b]: { plant: mint, blooms: "2026-10-20" } },
  };
  // Two waterings and one dig from the end.
  save.tools = {
    version: 1,
    wear: { [WATERING_CAN]: durability(WATERING_CAN) - 2, shovel: durability("shovel") - 1 },
    broken: {},
  };
  const page = await freshVillage(browser, base, report, { doc, date, save }),
    at = (key) => plotCenter(island, key),
    heard = (text) =>
      page.waitForFunction((t) => document.querySelector('[data-testid="announcer"]').textContent.includes(t), text, {
        timeout: 15000,
      });
  await moveVillagePlayer(page, at(a).x, at(a).z + 0.03);
  await inHand(page, "Arroser");
  await page.keyboard.press("e");
  let bag = await waitForVillageSave(page, (s) => s.tools?.wear?.[WATERING_CAN] === durability(WATERING_CAN) - 1);
  await heard("plus qu’un seul usage");
  await shot(page, "01-dernier-usage", { announcement: await page.getByTestId("announcer").textContent() });
  // The last watering waters, then the can is gone.
  await moveVillagePlayer(page, at(b).x, at(b).z + 0.03);
  await inHand(page, "Arroser");
  await page.keyboard.press("e");
  bag = await waitForVillageSave(page, (s) => !s.pockets.some((p) => p.item === WATERING_CAN));
  assert(
    bag.garden.plots[b].watered === save.day &&
      bag.tools.broken[WATERING_CAN] === 1 &&
      !(WATERING_CAN in bag.tools.wear),
    "the can watered, then broke",
  );
  await heard("hors d’usage");
  await shot(page, "02-arrosoir-casse", { announcement: await page.getByTestId("announcer").textContent() });
  // The shovel's last dig brings the plant in, then the shovel is gone too.
  await inHand(page, "Déterrer");
  await page.keyboard.press("e");
  bag = await waitForVillageSave(page, (s) => !s.pockets.some((p) => p.item === "shovel"));
  assert(
    bag.pockets.some((p) => p.item === mint) && !bag.garden.plots[b] && bag.tools.broken.shovel === 1,
    "the shovel dug the plant up, then broke",
  );
  await heard("Petite pelle");
  // Without the can, a plant offers nothing; the workshop makes a new one, with all its uses.
  await moveVillagePlayer(page, at(a).x, at(a).z + 0.03);
  await page.waitForTimeout(600);
  assert(await page.getByTestId("village-target").isHidden(), "no can, no shovel: nothing to do with a plant");
  const hall = TOWN.buildings.find((t) => t.id === "hall");
  await moveVillagePlayer(page, (hall.x + hall.w * 0.3) * K, (hall.z + hall.d / 2 + 0.04) * K);
  await page.getByTestId("village-target").filter({ hasText: "Fabriquer" }).waitFor();
  await page.keyboard.press("e");
  await page.getByRole("button", { name: /Fabriquer · Arrosoir/ }).click();
  bag = await waitForVillageSave(page, (s) => s.pockets.some((p) => p.item === WATERING_CAN));
  assert(!(WATERING_CAN in bag.tools.wear) && bag.tools.broken[WATERING_CAN] === 1, "a can made again is new");
  await shot(page, "03-arrosoir-refait");
  report.broken = bag.tools.broken;
  await page.keyboard.press("Escape");
  // Relecture de Codex. A worn tool put down keeps its wear when picked up again; one made in the meantime is new.
  // The plant dug up earlier goes back in a free tile, and the new can waters it: one use.
  const bed = plotKey(first[0] + 1, first[1] + 1),
    free = plotCenter(island, bed);
  await moveVillagePlayer(page, free.x, free.z);
  await page.getByTestId("village-pockets").click();
  await selectPocketItem(page, mint);
  await page.getByRole("button", { name: /Planter : menthe/ }).click();
  await page.waitForTimeout(300);
  if (await page.getByTestId("village-panel").isVisible()) await page.keyboard.press("Escape");
  await waitForVillageSave(page, (s) => !!s.garden.plots[bed]);
  await inHand(page, "Arroser");
  await page.keyboard.press("e");
  bag = await waitForVillageSave(page, (s) => s.tools.wear[WATERING_CAN] === 1);
  const putDown = async () => {
    await page.getByTestId("village-pockets").click();
    await selectPocketItem(page, WATERING_CAN);
    await page.getByRole("button", { name: /Poser : arrosoir/ }).click();
    await page.waitForTimeout(300);
    if (await page.getByTestId("village-panel").isVisible()) await page.keyboard.press("Escape");
  };
  await putDown();
  bag = await waitForVillageSave(page, (s) => !s.pockets.some((p) => p.item === WATERING_CAN));
  assert(!(WATERING_CAN in bag.tools.wear), "the wear left with the can");
  await page.getByTestId("village-target").filter({ hasText: "Ramasser" }).waitFor();
  await page.keyboard.press("e");
  bag = await waitForVillageSave(page, (s) => s.pockets.some((p) => p.item === WATERING_CAN));
  assert(bag.tools.wear[WATERING_CAN] === 1, "picked up again, the can is as worn as it was");
  // An imported save that counts a broken tool is not a tool breaking now: nothing is announced.
  const file = initialVillage(date);
  file.tools = { version: 1, wear: {}, broken: { rod: 1, shovel: 3 } };
  await page.evaluate(() => {
    window.__said = [];
    new MutationObserver(() => {
      const t = document.querySelector('[data-testid="announcer"]').textContent;
      if (t) window.__said.push(t);
    }).observe(document.querySelector('[data-testid="announcer"]'), {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
  // Importing asks for the embodied walk to be over first.
  if ((await page.locator("canvas[data-engine]").getAttribute("data-tool")) === "explore")
    await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("canvas[data-engine]").dataset.transaction);
  await page.getByTestId("village-options").click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByTestId("village-import").click();
  await (
    await chooser
  ).setFiles({
    name: "village-outils.json",
    mimeType: "application/json",
    buffer: Buffer.from(encodeSave(file, date)),
  });
  await page.getByTestId("village-import-confirm").click();
  await page.getByRole("heading", { name: /Village importé|Import impossible/ }).waitFor();
  report.importPanel = (await page.getByTestId("village-panel").textContent()).slice(0, 200);
  await shot(page, "04-import");
  assert(report.importPanel.startsWith("Village importé"), `the file is imported (${report.importPanel})`);
  await page.waitForTimeout(4000);
  const said = await page.evaluate(() => window.__said);
  report.saidAfterImport = said;
  assert(
    !said.some((t) => t.includes("hors d’usage") || t.includes("usage")),
    `an import announces no broken tool (${JSON.stringify(said)})`,
  );
  bag = await waitForVillageSave(page, (s) => s.tools.broken.shovel === 3);
  assert(bag.tools.broken.rod === 1, "the imported counts are kept");
});
