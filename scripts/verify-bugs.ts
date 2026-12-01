// Plan 019, phase 3, lot 4: bugs drawn each hour from the table of their place, resting or flying as their species
// does, within a net's reach of where the mascot stands. The firefly is the table's sugar firefly, and old saves
// holding the former firefly item keep it under its new name.
import { NET_REACH, bugAt, bugPose, bugSpots, islandBugs } from "#world/bugs.ts";
import { habitatOf, habitats } from "#world/habitats.ts";
import { groundAt, isLand, tileOf, townIsland } from "#world/island.ts";
import { CRITTERS, critter, inHour, inMonth, monthOf } from "#sim/critters.ts";
import { catchBug, caughtBug } from "#sim/activities.ts";
import { initialVillage, validateVillage } from "#sim/store.ts";
import { dayKey } from "#sim/clock.ts";
import { dryPoint, itemName } from "#sim/items.ts";
import { createVillageDocument } from "../src/app/scene.ts";
let assertions = 0;
function assert(value: unknown, message: string) {
  assertions++;
  if (!value) throw new Error(message);
}
const island = townIsland(),
  map = habitats(island),
  doc = createVillageDocument();

// Spots: open ground of its place, a trunk, a bench end or lamp, or water beside a bank; each in a net's reach.
const spots = bugSpots(map);
assert(bugSpots(map) === spots, "the spots are found once per island");
for (const [place, list] of Object.entries(spots)) assert(list.length >= 4, `some spots for ${place} (${list.length})`);
const near = (x: number, z: number, reach: number) => {
  for (let r = 0; r <= reach; r += 0.01)
    for (let a = 0; a < 16; a++)
      if (dryPoint(doc, x + Math.cos((a * Math.PI) / 8) * r, z + Math.sin((a * Math.PI) / 8) * r, 0.005)) return true;
  return false;
};
for (const place of ["meadow", "plateau", "beach"] as const)
  for (const s of spots[place]) {
    const t = tileOf(island, s.x, s.z)!;
    assert(
      isLand(groundAt(island, t.i, t.j)) && habitatOf(map, s.x, s.z) === place,
      `a ${place} spot lies on its own ground`,
    );
  }
// dryPoint knows only the town's level: a trunk out on the island is reached on its own meadow or plateau instead.
const onIsland = (x: number, z: number) => {
  const t = tileOf(island, x, z);
  return !!t && isLand(groundAt(island, t.i, t.j));
};
for (const place of ["town", "tree", "water"] as const) {
  const far = spots[place].filter(
    (s) =>
      !(place === "tree" && onIsland(s.x, s.z)) &&
      !near(s.x, s.z, s.pose === "flying" ? NET_REACH - 0.035 : NET_REACH - 0.01),
  );
  assert(
    far.length === 0,
    `every ${place} spot is netted from dry land (${far.map((s) => `${s.x.toFixed(2)},${s.z.toFixed(2)}`).join(" ")})`,
  );
}

// An hour's bugs: the same again, apart from each other, each of a species out at its place, month and hour.
const day = "2026-07-15",
  noon = islandBugs(map, day, 12.5);
assert(
  islandBugs(map, day, 12.1) === noon && JSON.stringify(islandBugs(map, day, 12)) === JSON.stringify(noon),
  "an hour keeps its bugs",
);
assert(new Set(noon.map((b) => b.id)).size === noon.length, "bug ids are unique");
for (const a of noon)
  for (const b of noon) if (a !== b) assert(Math.hypot(a.x - b.x, a.z - b.z) >= 0.15 - 1e-9, "bugs keep apart");
assert(
  noon.length >= 12 &&
    ["meadow", "tree", "town", "water", "beach", "plateau"].every((p) => noon.some((b) => b.place === p)),
  `bugs everywhere on a summer noon (${noon.length})`,
);
for (const b of noon) {
  const path = [0, 1.3, 2.7, 4.1].map((t) => bugAt(b, t));
  assert(
    b.pose === "resting"
      ? path.every((p) => p.x === b.x && p.y === b.y && p.z === b.z)
      : path.some((p) => p.x !== b.x) &&
          path.every((p) => Math.hypot(p.x - b.x, p.z - b.z) <= 0.04 && p.y > b.y - 0.01),
    `${b.id} ${b.pose === "resting" ? "keeps still" : "flies close to its spot"}`,
  );
}

// A year of hours: each bug follows the table, and every bug of the table comes out somewhere.
const seen = new Set<string>();
let wrong = 0,
  total = 0;
for (let date = new Date(2026, 0, 1, 12); date.getFullYear() === 2026; date.setDate(date.getDate() + 1)) {
  const d = dayKey(date),
    month = monthOf(d);
  for (let hour = 0; hour < 24; hour++)
    for (const b of islandBugs(map, d, hour + 0.5)) {
      total++;
      const c = critter(b.catch);
      seen.add(b.catch);
      if (
        !c ||
        c.kind !== "bug" ||
        c.place !== b.place ||
        !inMonth(c, month) ||
        !inHour(c, hour) ||
        bugPose(c) !== b.pose
      )
        wrong++;
    }
}
assert(wrong === 0, `${wrong} of ${total} bugs out of their place, season or pose`);
const missing = CRITTERS.filter((c) => c.kind === "bug" && !seen.has(c.id));
assert(missing.length === 0, `every bug comes out during the year (missing ${missing.map((c) => c.id).join(", ")})`);
const flies = (d: string, h: number) => islandBugs(map, d, h + 0.5).filter((b) => b.catch === "sugar-firefly");
assert(
  flies("2026-07-15", 22).length > 0 &&
    flies("2026-07-15", 22).every((b) => b.place === "water" && b.pose === "flying"),
  "fireflies fly over the water on a July night",
);
assert(
  flies("2026-07-15", 12).length === 0 && flies("2026-10-23", 23).length === 0,
  "no firefly by day, nor in October",
);
assert(itemName("sugar-firefly") === "Luciole de sucre", "the firefly keeps its name");

// Netting: once per bug, and a full bag leaves it where it is.
const s = initialVillage(new Date(2026, 6, 15, 12)),
  bug = noon[0]!;
assert(catchBug(s, bug) && caughtBug(s, bug.id) && !catchBug(s, bug), "a bug is netted once");
assert(
  s.pockets.some((p) => p.item === bug.catch) && s.collection[bug.catch] === s.day,
  "the bug is in the pockets and noted",
);
const full = initialVillage(new Date(2026, 6, 15, 12));
full.pockets = Array.from({ length: 20 }, (_, i) => ({ item: `full-${i}`, quantity: 10 }));
assert(!catchBug(full, bug) && !caughtBug(full, bug.id), "full pockets leave the bug");

// An old save's fireflies become sugar fireflies, found on the earlier of the two days.
const old = {
  ...initialVillage(new Date(2026, 9, 22)),
  pockets: [
    { item: "firefly", quantity: 3 },
    { item: "sugar", quantity: 2 },
  ],
  pending: [{ item: "firefly", quantity: 1 }],
  collection: { firefly: "2026-06-02", "sugar-firefly": "2026-07-01", sugar: "2026-05-01" },
};
const moved = validateVillage(old, new Date(2026, 9, 22));
assert(
  moved.pockets[0]!.item === "sugar-firefly" &&
    moved.pockets[0]!.quantity === 3 &&
    moved.pending[0]!.item === "sugar-firefly",
  "old fireflies are sugar fireflies in pockets and gifts",
);
assert(
  moved.collection["sugar-firefly"] === "2026-06-02" &&
    !("firefly" in moved.collection) &&
    moved.collection.sugar === "2026-05-01",
  "the collection keeps the first day it was found",
);
assert(
  JSON.stringify(validateVillage(moved, new Date(2026, 9, 22))) === JSON.stringify(moved),
  "a migrated save stays as it is",
);

console.log(
  `verify-bugs: ${assertions} assertions passed; ${noon.length} bugs on a July noon, ${seen.size} species over the year, ${Object.entries(
    spots,
  )
    .map(([p, l]) => `${p} ${l.length}`)
    .join(", ")} spots`,
);
