// Plan 019, phase 3, lot 5: the day's fossils under cracks in the grass and its shells on the beach.
import { beachShells, fossilDigs, SHELLS_PER_DAY } from "#world/finds.ts";
import { habitatOf, habitats } from "#world/habitats.ts";
import { LEVEL_TOP, islandDecor, townIsland } from "#world/island.ts";
import { CRITTERS, buriedFossils, critter, inMonth, monthOf, unassessed } from "#sim/critters.ts";
import { digFossil, dugFossil } from "#sim/activities.ts";
import { collect, dryPoint } from "#sim/items.ts";
import { initialVillage } from "#sim/store.ts";
import { dayKey } from "#sim/clock.ts";
import { createVillageDocument } from "../src/app/scene.ts";
let assertions = 0;
function assert(value: unknown, message: string) {
  assertions++;
  if (!value) throw new Error(message);
}
const island = townIsland(),
  map = habitats(island),
  doc = createVillageDocument(),
  decor = islandDecor(island);

// A day's cracks: the day's four fossils, on the grass, apart, clear of trees, and the same on every call.
const day = "2026-10-22",
  digs = fossilDigs(map, day);
assert(
  digs.length === 4 &&
    digs.map((d) => d.catch).join() ===
      buriedFossils(day)
        .map((f) => f.id)
        .join(),
  "four cracks hold the day's four fossils",
);
assert(
  fossilDigs(map, day) === digs && JSON.stringify(fossilDigs(habitats(island), day)) === JSON.stringify(digs),
  "the cracks stay put all day",
);
assert(new Set(digs.map((d) => d.id)).size === 4, "crack ids are unique");
for (const d of digs) {
  const h = habitatOf(map, d.x, d.z);
  assert(h === "meadow" || h === "plateau", `${d.id} lies on the grass (${h})`);
  assert(d.y === LEVEL_TOP[h === "plateau" ? 2 : 1], `${d.id} lies on its own ground`);
  assert(!decor.some((t) => Math.hypot(t.x - d.x, t.z - d.z) < 0.09), `${d.id} is clear of trees and gumdrops`);
  assert(h === "plateau" || dryPoint(doc, d.x, d.z, 0.015), `${d.id} can be stood on`);
  for (const e of digs) if (e !== d) assert(Math.hypot(e.x - d.x, e.z - d.z) >= 0.45 - 1e-9, "cracks keep apart");
}
assert(JSON.stringify(fossilDigs(map, "2026-10-23")) !== JSON.stringify(digs), "a new day moves the cracks");

// A day's shells: on the beach, of the month, apart, and where a mascot can stand to pick them up.
const shells = beachShells(map, "2026-07-15");
assert(
  shells.length === SHELLS_PER_DAY && new Set(shells.map((s) => s.id)).size === SHELLS_PER_DAY,
  "six shells a day",
);
for (const s of shells) {
  const c = critter(s.item);
  assert(c?.kind === "shell" && inMonth(c, 7), `${s.item} is a shell of July`);
  assert(habitatOf(map, s.x, s.z) === "beach" && dryPoint(doc, s.x, s.z), `${s.id} lies on dry sand`);
  for (const t of shells) if (t !== s) assert(Math.hypot(t.x - s.x, t.z - s.z) >= 0.25 - 1e-9, "shells keep apart");
}

// A year: every fossil is buried somewhere and every shell washes up, each in its months.
const fossils = new Set<string>(),
  washed = new Set<string>();
let wrong = 0;
for (let date = new Date(2026, 0, 1, 12); date.getFullYear() === 2026; date.setDate(date.getDate() + 1)) {
  const d = dayKey(date);
  for (const dig of fossilDigs(map, d)) fossils.add(dig.catch);
  for (const s of beachShells(map, d)) {
    washed.add(s.item);
    if (!inMonth(critter(s.item)!, monthOf(d))) wrong++;
  }
}
assert(wrong === 0, `${wrong} shells out of season`);
const missing = CRITTERS.filter(
  (c) => (c.kind === "fossil" && !fossils.has(c.id)) || (c.kind === "shell" && !washed.has(c.id)),
).map((c) => c.id);
assert(!missing.length, `every fossil and shell turns up in a year (missing ${missing.join(", ")})`);

// Digging: once per crack, and full pockets leave the fossil buried. The fossil keeps its name for the museum.
// A shell is picked up like a find.
const s = initialVillage(new Date(2026, 9, 22, 10)),
  dig = digs[0]!;
assert(digFossil(s, dig) && dugFossil(s, dig.id) && !digFossil(s, dig), "a crack is dug once");
assert(
  s.pockets.some((p) => p.item === unassessed(dig.catch)) && !s.collection[dig.catch],
  "the fossil is in the pockets, still to be assessed",
);
const full = initialVillage(new Date(2026, 9, 22, 10));
full.pockets = Array.from({ length: 20 }, (_, i) => ({ item: `full-${i}`, quantity: 10 }));
assert(!digFossil(full, dig) && !dugFossil(full, dig.id), "full pockets leave the fossil buried");
const shell = beachShells(map, s.day)[0]!;
assert(
  collect(s, shell) && !collect(s, shell) && s.pockets.some((p) => p.item === shell.item),
  "a shell is picked up once",
);

console.log(
  `verify-finds: ${assertions} assertions passed; ${fossils.size} fossils and ${washed.size} shells over the year`,
);
