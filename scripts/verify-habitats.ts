// Plan 019, phase 3, lot 2: every tile and every tree of the island has its place, and every place the creature
// tables name can be reached on foot.
import {
  CRITTER_PLACES,
  MOUTH_REACH,
  habitatAt,
  habitatOf,
  habitats,
  isWater,
  islandTrees,
  type Habitat,
} from "#world/habitats.ts";
import {
  generateIsland,
  groundAt,
  inside,
  islandDecor,
  levelAt,
  reachableLand,
  tileCenter,
  townIsland,
} from "#world/island.ts";
import { CRITTERS } from "#sim/critters.ts";
import { TOWN, TOWN_SCALE as K } from "../src/physics/town-layout.ts";
let assertions = 0;
function assert(value: unknown, message: string) {
  assertions++;
  if (!value) throw new Error(message);
}
const island = townIsland(),
  map = habitats(island);
const each = (fn: (i: number, j: number) => void) => {
  for (let j = 0; j < island.depth; j++) for (let i = 0; i < island.width; i++) fn(i, j);
};
const neighbours = (i: number, j: number) =>
  [
    [i + 1, j],
    [i - 1, j],
    [i, j + 1],
    [i, j - 1],
  ] as const;

assert(habitats(island) === map, "an island's places are drawn once");
const again = habitats(generateIsland());
assert(
  again.habitat.every((h, n) => h === map.habitat[n]),
  "the same island has the same places",
);

// Each place follows the ground it lies on.
const count = new Map<Habitat, number>();
each((i, j) => {
  const h = habitatAt(map, i, j),
    g = groundAt(island, i, j);
  count.set(h, (count.get(h) ?? 0) + 1);
  const allowed: Record<string, Habitat[]> = {
    sea: ["sea", "mouth"],
    river: ["river", "mouth"],
    sand: ["beach"],
    grass: [levelAt(island, i, j) === 2 ? "plateau" : "meadow"],
    town: ["town", "river"],
  };
  assert(allowed[g]!.includes(h), `tile ${i},${j}: ${g} is not ${h}`);
});
for (const h of ["sea", "mouth", "river", "beach", "meadow", "plateau", "town"] as const)
  assert((count.get(h) ?? 0) > 0, `the island has some ${h}`);
assert(habitatAt(map, -1, 0) === "sea" && habitatOf(map, 99, 99) === "sea", "beyond the grid is open sea");

// The town's river is river where it flows, the rest of the town is town.
for (const s of TOWN.river.segments)
  assert(
    habitatOf(map, ((s.x0 + s.x1) / 2) * K, ((s.z0 + s.z1) / 2) * K) === "river",
    `the town reach at ${s.x0},${s.z0} is river`,
  );
assert(habitatOf(map, TOWN.fountain.x * K, TOWN.fountain.z * K) === "town", "the square is town");

// Two mouths, one at each end of the river, each touching both the river and the open sea.
const seen = new Set<number>(),
  mouths: { i: number; j: number }[][] = [];
each((i, j) => {
  const n = j * island.width + i;
  if (habitatAt(map, i, j) !== "mouth" || seen.has(n)) return;
  const part = [{ i, j }];
  seen.add(n);
  for (let q = 0; q < part.length; q++)
    for (const [a, b] of neighbours(part[q]!.i, part[q]!.j)) {
      const m = b * island.width + a;
      if (inside(island, a, b) && !seen.has(m) && habitatAt(map, a, b) === "mouth") {
        seen.add(m);
        part.push({ i: a, j: b });
      }
    }
  mouths.push(part);
});
assert(mouths.length === 2, `two mouths, not ${mouths.length}`);
for (const part of mouths) {
  const touches = (h: Habitat) =>
    part.some(({ i, j }) => neighbours(i, j).some(([a, b]) => habitatAt(map, a, b) === h));
  assert(touches("river") && touches("sea"), "a mouth lies between the river and the sea");
  const z = tileCenter(island, part[0]!.i, part[0]!.j).z;
  assert(
    part.every(({ i, j }) => Math.abs(tileCenter(island, i, j).z - z) < (2 * MOUTH_REACH + 2) * 0.09),
    "a mouth stays at its end of the river",
  );
}
assert(
  Math.sign(tileCenter(island, mouths[0]![0]!.i, mouths[0]![0]!.j).z) !==
    Math.sign(tileCenter(island, mouths[1]![0]!.i, mouths[1]![0]!.j).z),
  "one mouth north of the town, one south",
);

// Trees: the town's eleven, in shakeTree's order, then the island's, each on its place.
const trees = islandTrees(map);
assert(new Set(trees.map((t) => t.id)).size === trees.length, "tree ids are unique");
const town = trees.filter((t) => t.town !== undefined);
assert(
  town.length === TOWN.trees.length && town.every((t, n) => t.town === n && t.habitat === "town"),
  "the town's trees keep their index and stand in the town",
);
const wild = trees.filter((t) => t.town === undefined);
assert(
  wild.length === islandDecor(island).filter((d) => d.kind === "tree").length && wild.length >= 10,
  `the island's trees are its decor trees (${wild.length})`,
);
assert(
  wild.every((t) => t.habitat === "meadow" || t.habitat === "plateau"),
  "island trees stand on grass",
);

// Every place a species is drawn for can be reached on foot: a walkable tile of that place, water beside a
// walkable tile, or a tree. Flowers and rocks wait for the garden and the rocks (lots 7 and 8).
const walkable = reachableLand(island),
  reached = new Set<string>(["tree"]),
  shore = new Map<Habitat, number>();
each((i, j) => {
  const h = habitatAt(map, i, j),
    n = j * island.width + i;
  if (walkable.has(n) && !isWater(h)) CRITTER_PLACES[h].forEach((p) => reached.add(p));
  if (
    isWater(h) &&
    neighbours(i, j).some(
      ([a, b]) => inside(island, a, b) && walkable.has(b * island.width + a) && !isWater(habitatAt(map, a, b)),
    )
  ) {
    CRITTER_PLACES[h].forEach((p) => reached.add(p));
    shore.set(h, (shore.get(h) ?? 0) + 1);
  }
});
for (const h of ["sea", "mouth", "river"] as const)
  assert((shore.get(h) ?? 0) >= 3, `some ${h} can be fished from the shore (${shore.get(h) ?? 0} tiles)`);
const places = new Set(CRITTERS.map((c) => c.place));
for (const place of places) assert(reached.has(place), `species at "${place}" have a place to be found`);

const summary = Object.fromEntries([...count].map(([h, n]) => [h, n]));
console.log(
  `verify-habitats: ${assertions} assertions passed; tiles ${JSON.stringify(summary)}, ${mouths.map((m) => m.length).join(" + ")} mouth tiles, ${town.length} + ${wild.length} trees`,
);
