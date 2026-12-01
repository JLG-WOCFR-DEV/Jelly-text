// Plan 019, phase 3, lot 8: the confectioner's garden. Planting, growing, watering, crossing colours, days away,
// the shop's plants, the save, and a year in which a scripted gardener grows all twenty-one plants.
import {
  BREED_CHANCE,
  CHILD_DAYS,
  FLOWERS,
  MAX_PLOTS,
  PLANT_DAYS,
  PLANT_IDS,
  WATERING_CAN,
  buyPlant,
  crossColour,
  initialGarden,
  neighbours,
  plant,
  plantId,
  plantName,
  plantOf,
  plantPrice,
  plantStock,
  plotKey,
  stageOf,
  tendGarden,
  uproot,
  validateGarden,
  water,
  wateredToday,
} from "#sim/garden.ts";
import { PLANT_REACH, gardenTiles, plotAt, plotCenter } from "#world/garden.ts";
import { habitatOf, habitats } from "#world/habitats.ts";
import { LEVEL_TOP, TILE, islandDecor, townIsland } from "#world/island.ts";
import { itemName } from "#sim/items.ts";
import { sellPrice } from "#sim/economy.ts";
import { initialVillage, validateVillage, type VillageState } from "#sim/store.ts";
import { decodeSave, encodeSave, MODULE_VERSIONS } from "#save/envelope.ts";
let assertions = 0;
function assert(value: unknown, message: string) {
  assertions++;
  if (!value) throw new Error(message);
}
const throws = (run: () => unknown) => {
  try {
    run();
    return false;
  } catch {
    return true;
  }
};
const start = new Date(2026, 2, 1, 10),
  fresh = () => {
    const s = initialVillage(start);
    s.pockets = [{ item: WATERING_CAN, quantity: 1 }];
    return s;
  };
const dayAfter = (day: string, n = 1) =>
  new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const anywhere = () => true,
  dry = () => false,
  wet = () => true;
const give = (s: VillageState, item: string, quantity = 1) => {
  s.pockets.push({ item, quantity });
};
/** One night: today's plants are watered or not, then the day turns and the garden is tended. */
const night = (s: VillageState, free: (key: string) => boolean, rained: (day: string) => boolean) => {
  s.day = dayAfter(s.day);
  return tendGarden(s, free, rained);
};

// Content: three plants in seven colours; the shop sells the three base colours.
assert(
  FLOWERS.species.length === 3 &&
    FLOWERS.colours.length === 7 &&
    PLANT_IDS.length === 21 &&
    new Set(PLANT_IDS).size === 21,
  "twenty-one plants",
);
assert(
  FLOWERS.colours
    .filter((c) => c.buy !== undefined)
    .map((c) => c.id)
    .join() === "red,yellow,white",
  "the shop sells red, yellow and white",
);
assert(
  FLOWERS.crosses.every(
    (c) =>
      [...c.parents, c.child].every((id) => FLOWERS.colours.some((k) => k.id === id)) &&
      c.chance > 0 &&
      c.chance <= 100,
  ),
  "every cross names known colours",
);
assert(
  FLOWERS.colours.filter((c) => c.buy === undefined).every((c) => FLOWERS.crosses.some((x) => x.child === c.id)),
  "every colour the shop lacks comes from a cross",
);
const red = plantId("mint", "red"),
  yellow = plantId("mint", "yellow"),
  white = plantId("mint", "white");
assert(
  plantName(red) === "Menthe en sucre rouge" &&
    itemName(plantId("sugarflower", "violet")) === "Fleur de sucre violette",
  "plants are named by species and colour",
);
assert(
  plantOf(red)?.colour === "red" &&
    !plantOf("plant:mint") &&
    !plantOf("plant:mint:green") &&
    !plantOf("plant:rose:red") &&
    !plantOf("flower") &&
    !plantOf("plant:mint:red:1"),
  "only known plants are plants",
);
assert(
  sellPrice("2026-03-01", red) === 10 &&
    sellPrice("2026-03-01", plantId("mint", "violet")) === 300 &&
    plantPrice(red) === 30 &&
    plantPrice(plantId("mint", "pink")) === 0,
  "prices follow the colour",
);

// Planting: a free tile, a plant in the pockets; it buds next day and blooms on the second.
const s = fresh(),
  a = plotKey(10, 10),
  b = plotKey(11, 10);
give(s, red, 2);
give(s, yellow);
assert(
  !plant(s, a, red, false) && !plant(s, a, "sugar", true) && !plant(s, a, white, true) && !plant(s, "10;10", red, true),
  "no planting off the grass, of a find, of a plant not held, or nowhere",
);
assert(plant(s, a, red, true) && !plant(s, a, yellow, true) && plant(s, b, yellow, true), "one plant per tile");
assert(
  s.pockets.find((p) => p.item === red)?.quantity === 1 && !s.pockets.some((p) => p.item === yellow),
  "a planted plant leaves the pockets",
);
assert(
  stageOf(s.garden.plots[a]!, s.day) === "sprout" &&
    stageOf(s.garden.plots[a]!, dayAfter(s.day)) === "bud" &&
    stageOf(s.garden.plots[a]!, dayAfter(s.day, PLANT_DAYS)) === "bloom",
  "sprout, bud, bloom",
);
// Watering: with the can, once a day.
assert(water(s, a) && wateredToday(s, a) && !water(s, a) && !water(s, plotKey(1, 1)), "a plant is watered once a day");
const noCan = fresh();
noCan.pockets = [{ item: red, quantity: 1 }];
plant(noCan, a, red, true);
assert(!water(noCan, a), "no watering without the can");
// Digging up: the plant comes back, whatever its age; full pockets leave it.
assert(
  uproot(s, b) &&
    s.pockets.some((p) => p.item === yellow) &&
    !s.garden.plots[b] &&
    s.collection[yellow] === s.day &&
    !uproot(s, b),
  "a plant dug up returns to the pockets",
);
const full = fresh();
give(full, red);
plant(full, a, red, true);
full.pockets = Array.from({ length: 20 }, (_, i) => ({ item: `full-${i}`, quantity: 10 }));
assert(!uproot(full, a) && full.garden.plots[a], "full pockets leave the plant in the ground");

// Crossing: the table decides, else a parent's colour.
assert(
  crossColour("red", "yellow", 0) === "orange" &&
    crossColour("yellow", "red", 49) === "orange" &&
    ["red", "yellow"].includes(crossColour("red", "yellow", 50)),
  "red and yellow give orange half the time",
);
assert(
  crossColour("red", "red", 0) === "red" && ["yellow", "white"].includes(crossColour("yellow", "white", 3)),
  "no cross, a parent's colour",
);
assert(
  neighbours(plotKey(5, 5)).length === 8 && neighbours(plotKey(0, 0)).length === 3,
  "eight neighbours, fewer at the grid's edge",
);

// A pair left dry gives nothing; watered or rained on, it gives children beside it, of its species and colours.
const pair = () => {
  const g = fresh();
  give(g, red);
  give(g, yellow);
  plant(g, a, red, true);
  plant(g, b, yellow, true);
  return g;
};
const idle = pair();
for (let n = 0; n < 30; n++) assert(!night(idle, anywhere, dry).length, "a dry pair gives nothing");
assert(
  Object.keys(idle.garden.plots).length === 2 && idle.collection[red] && idle.collection[yellow],
  "the pair bloomed and is noted",
);
const rainy = pair();
let births: string[] = [];
for (let n = 0; n < 12 && !births.length; n++) births = night(rainy, anywhere, wet);
assert(births.length === 1, "rain on a blooming pair gives a child");
const child = rainy.garden.plots[births[0]!]!,
  around = new Set([...neighbours(a), ...neighbours(b)]);
assert(
  around.has(births[0]!) &&
    plantOf(child.plant)!.species === "mint" &&
    ["red", "yellow", "orange"].includes(plantOf(child.plant)!.colour),
  "the child grows beside its parents, in one of their colours",
);
assert(
  stageOf(child, rainy.day) === "sprout" && child.blooms === dayAfter(rainy.day, CHILD_DAYS),
  "a child blooms three days after its birth",
);
const tended = pair();
let watered = 0;
for (let n = 0; n < 40; n++) {
  if (water(tended, a)) watered++;
  night(tended, anywhere, dry);
}
assert(watered === 40 && Object.keys(tended.garden.plots).length > 2, "watering one of the pair is enough");
const fenced = pair();
for (let n = 0; n < 40; n++) night(fenced, (key) => key === a || key === b, wet);
assert(Object.keys(fenced.garden.plots).length === 2, "no free tile, no child");
const mixed = fresh();
give(mixed, red);
give(mixed, plantId("strawberry", "red"));
plant(mixed, a, red, true);
plant(mixed, b, plantId("strawberry", "red"), true);
for (let n = 0; n < 40; n++) night(mixed, anywhere, wet);
assert(Object.keys(mixed.garden.plots).length === 2, "two species do not cross");
// The chance per night is the table's: over many seeded nights, close to sixty in a hundred.
let gave = 0;
for (let n = 0; n < 400; n++) {
  const g = pair();
  g.day = dayAfter(g.day, n * 7);
  g.garden.day = g.day;
  for (const p of Object.values(g.garden.plots)) p.blooms = g.day;
  if (night(g, anywhere, wet).length) gave++;
}
assert(
  Math.abs((gave / 400) * 100 - BREED_CHANCE) < 8,
  `a wet pair gives a child about ${BREED_CHANCE} nights in a hundred (${gave / 4})`,
);

// Days away: the garden is caught up night by night, the same as if each day had been played.
const daily = pair(),
  away = pair();
for (let n = 0; n < 25; n++) night(daily, anywhere, wet);
away.day = dayAfter(away.day, 25);
tendGarden(away, anywhere, wet);
assert(
  JSON.stringify(away.garden) === JSON.stringify(daily.garden) && away.garden.day === away.day,
  "twenty-five days away are caught up exactly",
);
const long = pair();
long.day = dayAfter(long.day, 400);
tendGarden(long, anywhere, wet);
assert(
  long.garden.day === long.day &&
    Object.keys(long.garden.plots).length <= MAX_PLOTS &&
    Object.keys(long.garden.plots).length > 10,
  "a very long absence is caught up, within the garden's size",
);
const back = pair();
back.garden.day = dayAfter(back.day, 5);
assert(!tendGarden(back, anywhere, wet).length && back.garden.day === back.day, "turning the clock back grows nothing");
const crowd = pair();
for (let n = 0; n < 300; n++) night(crowd, anywhere, wet);
assert(Object.keys(crowd.garden.plots).length === MAX_PLOTS, "the garden stops spreading at its size");
give(crowd, red);
assert(!plant(crowd, plotKey(200, 200), red, true), "and takes no more plants by hand");

// The shop: three base plants a day, the same all day, all nine within a month.
const stock = plantStock("2026-03-01");
assert(
  stock.length === 3 &&
    new Set(stock).size === 3 &&
    stock.every((id) => plantPrice(id) === 30) &&
    plantStock("2026-03-01").join() === stock.join(),
  "three plants a day",
);
const offered = new Set<string>();
for (let n = 0; n < 30; n++) for (const id of plantStock(dayAfter("2026-03-01", n))) offered.add(id);
assert(offered.size === 9, "the nine base plants are all sold within a month");
const buyer = fresh();
buyer.nuggets = 50;
assert(
  buyPlant(buyer, stock[0]!) &&
    buyer.nuggets === 20 &&
    buyer.pockets.some((p) => p.item === stock[0]) &&
    buyer.collection[stock[0]!] === buyer.day &&
    !buyPlant(buyer, stock[1]!),
  "a plant costs thirty pépites",
);
assert(!buyPlant(fresh(), plantId("mint", "violet")) && !buyPlant(fresh(), "sugar"), "only today's plants are sold");

// The island: plenty of grass to plant, never in town, on a trunk or in the water.
const island = townIsland(),
  map = habitats(island),
  tiles = gardenTiles(island),
  decor = islandDecor(island);
assert(tiles.size > 400 && gardenTiles(island) === tiles, `the island has room for a garden (${tiles.size} tiles)`);
for (const key of tiles) {
  const c = plotCenter(island, key),
    h = habitatOf(map, c.x, c.z);
  assert(
    (h === "meadow" || h === "plateau") && c.y === LEVEL_TOP[h === "plateau" ? 2 : 1],
    `${key} is grass at its own height (${h})`,
  );
  assert(
    plotAt(island, c.x, c.z) === key && plotAt(island, c.x + TILE * 0.4, c.z - TILE * 0.4) === key,
    `${key} is found from any point of its tile`,
  );
  assert(!decor.some((d) => Math.hypot(d.x - c.x, d.z - c.z) < TILE * 0.9), `${key} is clear of trees and gumdrops`);
}
assert(PLANT_REACH < TILE, "a plant is tended from its own tile");

// A year: the gardener buys what the shop has, keeps one pair per cross and waters it, and digs the children up.
// Every plant must be grown before the year ends, and the rare ones must take more than a fortnight.
const g = initialVillage(new Date(2026, 0, 1, 10));
g.pockets = [{ item: WATERING_CAN, quantity: 1 }];
g.nuggets = 100000;
const beds = [...FLOWERS.crosses.entries()].flatMap(([n, cross]) =>
  FLOWERS.species.map((sp, row) => ({
    species: sp.id,
    colours: cross.parents,
    slots: [plotKey(10 + n * 4, 10 + row * 3), plotKey(11 + n * 4, 10 + row * 3)],
  })),
);
const slotOf = new Map(
  beds.flatMap((bed) => bed.slots.map((slot, n) => [slot, plantId(bed.species, bed.colours[n]!)] as const)),
);
const bedTile = (key: string) => {
  const [i, j] = key.split(",").map(Number) as [number, number];
  return i >= 8 && i <= 28 && j >= 8 && j <= 20;
};
let complete = "";
for (let d = 0; d < 365; d++) {
  // Children and strays come up; the pockets keep two of each plant a bed needs, the rest is sold at once.
  const needed = new Set(slotOf.values());
  for (const key of Object.keys(g.garden.plots))
    if (slotOf.get(key) !== g.garden.plots[key]!.plant) {
      assert(uproot(g, key), `${key} is dug up`);
      g.pockets = g.pockets
        .filter((p) => !plantOf(p.item) || needed.has(p.item))
        .map((p) => (plantOf(p.item) ? { ...p, quantity: Math.min(2, p.quantity) } : p));
    }
  for (const id of plantStock(g.day)) if (!g.pockets.some((p) => p.item === id)) buyPlant(g, id);
  for (const [slot, wanted] of slotOf)
    if (!g.garden.plots[slot] && g.pockets.some((p) => p.item === wanted))
      assert(plant(g, slot, wanted, true), `${wanted} planted`);
  // A worn-out can is made again at the workshop (lot 9); the gardener never lets a bed go dry.
  for (const slot of slotOf.keys()) {
    if (!g.pockets.some((p) => p.item === WATERING_CAN)) g.pockets.push({ item: WATERING_CAN, quantity: 1 });
    water(g, slot);
  }
  night(g, bedTile, dry);
  if (!complete && PLANT_IDS.every((id) => g.collection[id])) complete = g.day;
}
const missing = PLANT_IDS.filter((id) => !g.collection[id]);
assert(!missing.length, `every plant is grown within the year (missing ${missing.join(", ")})`);
assert(complete > "2026-01-15", `the rare colours take more than a fortnight (${complete})`);

// The save: its own module, lossless; older saves start an empty garden tended today; a damaged one is rejected.
const text = encodeSave(rainy, start),
  envelope = JSON.parse(text);
assert(
  envelope.modules.garden.version === MODULE_VERSIONS.garden && !("garden" in envelope.modules.village.data),
  "the garden is its own module",
);
assert(
  JSON.stringify(decodeSave(text, start).state.garden) === JSON.stringify(rainy.garden),
  "the garden survives a reload",
);
delete envelope.modules.garden;
const old = decodeSave(JSON.stringify(envelope), start).state;
assert(
  !Object.keys(old.garden.plots).length && old.garden.day === old.day,
  "a save from before the garden starts it empty, tended today",
);
assert(
  decodeSave(JSON.stringify({ ...envelope, modules: { ...envelope.modules, garden: { version: 2, data: {} } } }), start)
    .protected,
  "a newer garden is never overwritten",
);
const good = initialGarden("2026-03-01");
assert(
  throws(() => validateGarden({ ...good, plots: { "1,1": { plant: "sugar", blooms: "2026-03-02" } } }, "2026-03-01")) &&
    throws(() => validateGarden({ ...good, plots: { "a,b": { plant: red, blooms: "2026-03-02" } } }, "2026-03-01")) &&
    throws(() => validateGarden({ ...good, day: "hier" }, "2026-03-01")) &&
    throws(() =>
      validateGarden({ ...good, plots: { "1,1": { plant: red, blooms: "2026-03-02", watered: 3 } } }, "2026-03-01"),
    ),
  "a damaged garden is rejected",
);
assert(
  throws(() => validateVillage({ ...fresh(), garden: { version: 1, day: "2026-03-01", plots: [] } }, start)),
  "the village refuses a damaged garden",
);
assert(
  initialVillage(start).recipes.includes(WATERING_CAN) &&
    validateVillage({ ...fresh(), recipes: ["bench"] }, start).recipes.includes(WATERING_CAN),
  "everyone knows how to make a watering can",
);

console.log(
  `verify-garden: ${assertions} assertions passed; ${tiles.size} tiles to plant, all 21 plants grown by ${complete}`,
);
