// Plan 019, phase 3, lot 8: the garden. A night away gives a child, then plant, water, dig up and buy a plant.
import { review, assert, state } from "./review-012-helpers.mjs";
import {
  freshVillage,
  moveVillagePlayer,
  readVillageSave,
  waitForVillageSave,
  inHand,
  selectPocketItem,
} from "./village-review-kit.mjs";
import { createVillageDocument } from "../src/app/scene.ts";
import { initialVillage } from "#sim/store.ts";
import { dailyPickups, itemName } from "#sim/items.ts";
import { dayEvents } from "#sim/events.ts";
import { WATERING_CAN, neighbours, plantId, plantStock, plotKey, tendGarden } from "#sim/garden.ts";
import { gardenTiles, plotCenter } from "#world/garden.ts";
import { townIsland, levelAt } from "#world/island.ts";
import { TOWN, TOWN_SCALE as K } from "../src/physics/town-layout.ts";
await review("village-garden", async ({ browser, base, report, shot }) => {
  const doc = createVillageDocument(),
    date = new Date("2026-10-22T10:00:00+02:00"),
    island = townIsland(),
    tiles = gardenTiles(island);
  const yesterday = "2026-10-21",
    red = plantId("sugarflower", "red"),
    white = plantId("sugarflower", "white"),
    mint = plantId("mint", "yellow"),
    berry = plantId("strawberry", "pink");
  // A meadow bed with free grass all round, where last night's watered pair gives a child (the simulation says which).
  const open = (i, j) => {
    for (let dj = -2; dj <= 3; dj++)
      for (let di = -2; di <= 4; di++)
        if (!tiles.has(plotKey(i + di, j + dj)) || levelAt(island, i + di, j + dj) !== 1) return false;
    return true;
  };
  let save, bed, born;
  for (const key of tiles) {
    const [i, j] = key.split(",").map(Number);
    if (!open(i, j)) continue;
    const s = initialVillage(date);
    s.pockets = [
      { item: WATERING_CAN, quantity: 1 },
      { item: "shovel", quantity: 1 },
      { item: red, quantity: 1 },
    ];
    s.nuggets = 100;
    s.collected = dailyPickups(s.day, doc).map((p) => p.id);
    s.garden = {
      version: 1,
      day: yesterday,
      plots: {
        [plotKey(i, j)]: { plant: red, blooms: "2026-10-19", watered: yesterday },
        [plotKey(i + 1, j)]: { plant: white, blooms: "2026-10-19" },
        [plotKey(i + 3, j)]: { plant: mint, blooms: "2026-10-23" },
        [plotKey(i + 3, j + 2)]: { plant: berry, blooms: "2026-10-20" },
      },
    };
    const trial = structuredClone(s),
      births = tendGarden(
        trial,
        (k) => tiles.has(k),
        (day) => dayEvents(day).rain,
      );
    if (births.length === 1) {
      save = s;
      bed = { i, j };
      born = { key: births[0], plant: trial.garden.plots[births[0]].plant };
      break;
    }
  }
  assert(save, "a bed where the pair gives a child tonight");
  report.bed = bed;
  report.born = born;
  const page = await freshVillage(browser, base, report, { doc, date, save });
  const at = (key) => plotCenter(island, key),
    pair = plotKey(bed.i, bed.j),
    garden = async () => JSON.parse((await state(page)).villageGarden || "[]");
  // The night away is caught up on arrival: the child is a sprout beside its parents.
  await moveVillagePlayer(page, at(pair).x, at(pair).z + 0.14);
  await page.waitForTimeout(600);
  let plots = await garden();
  const child = plots.find((p) => p.key === born.key);
  assert(
    plots.length === 5 &&
      child?.plant === born.plant &&
      child.stage === "sprout" &&
      neighbours(pair)
        .concat(neighbours(plotKey(bed.i + 1, bed.j)))
        .includes(born.key),
    `a child was born last night (${born.plant})`,
  );
  assert(
    plots.find((p) => p.key === plotKey(bed.i + 3, bed.j)).stage === "bud" &&
      plots.filter((p) => p.stage === "bloom").length === 3,
    "a bud and three blooms",
  );
  let bag = await waitForVillageSave(page, (s) => s.garden?.day === save.day);
  assert(
    bag.collection[red] && bag.collection[berry] && !bag.collection[mint],
    "what has bloomed is in the Bonbonthèque",
  );
  await shot(page, "01-jardin-au-matin");
  // Watering, once.
  await moveVillagePlayer(page, at(pair).x, at(pair).z + 0.03);
  await inHand(page, "Arroser · fleur de sucre rouge");
  await page.keyboard.press("e");
  bag = await waitForVillageSave(page, (s) => s.garden.plots[pair]?.watered === save.day);
  assert((await garden()).find((p) => p.key === pair).watered, "the plant is watered today");
  // Watered, the shovel takes over: the plant returns to the pockets.
  await inHand(page, "Déterrer · fleur de sucre rouge");
  await shot(page, "02-arrosee");
  await page.keyboard.press("e");
  bag = await waitForVillageSave(page, (s) => !s.garden.plots[pair]);
  assert(bag.pockets.find((p) => p.item === red)?.quantity === 2, "the plant dug up is back in the pockets");
  // Planting from the pockets, in a free tile; not twice in the same.
  const spot = plotKey(bed.i + 1, bed.j + 2);
  await moveVillagePlayer(page, at(spot).x, at(spot).z);
  const plantFromPockets = async () => {
    await page.getByTestId("village-pockets").click();
    await selectPocketItem(page, red);
    await page.getByRole("button", { name: "Planter : fleur de sucre rouge" }).click();
    await page.waitForTimeout(300);
    if (await page.getByTestId("village-panel").isVisible()) await page.keyboard.press("Escape");
  };
  await plantFromPockets();
  bag = await waitForVillageSave(page, (s) => s.garden.plots[spot]?.plant === red);
  assert(
    bag.garden.plots[spot].blooms === "2026-10-24" &&
      bag.pockets.find((p) => p.item === red)?.quantity === 1 &&
      (await garden()).find((p) => p.key === spot).stage === "sprout",
    "planted, it will bloom in two days",
  );
  await plantFromPockets();
  bag = await readVillageSave(page);
  assert(
    bag.pockets.find((p) => p.item === red)?.quantity === 1 && Object.keys(bag.garden.plots).length === 5,
    "a tile takes one plant",
  );
  await shot(page, "03-plantee");
  // The shop sells three plants a day.
  const shop = TOWN.buildings.find((b) => b.id === "bakery"),
    bought = plantStock(save.day)[0];
  await moveVillagePlayer(page, (shop.x + shop.w * 0.3) * K, (shop.z + shop.d / 2 + 0.04) * K);
  await page.getByTestId("village-target").filter({ hasText: "Acheter" }).waitFor();
  await page.keyboard.press("e");
  for (const id of plantStock(save.day)) await page.getByTestId(`shop-plant-${id.replaceAll(":", "-")}`).waitFor();
  await shot(page, "04-plants-en-boutique");
  await page.getByTestId(`shop-plant-${bought.replaceAll(":", "-")}`).click();
  bag = await waitForVillageSave(page, (s) => s.nuggets === 70);
  assert(
    bag.pockets.some((p) => p.item === bought),
    `bought ${itemName(bought)}`,
  );
  report.bought = bought;
});
