// Plan 019, phase 2, lot 1: the island grid around the baked town.
import {
  CHUNK,
  DECOR_SIZE,
  LEVEL_TOP,
  TILE,
  chunks,
  generateIsland,
  islandDecor,
  islandSolids,
  groundAt,
  inside,
  isLand,
  islandRivers,
  landBlocks,
  levelAt,
  reachableLand,
  seaRects,
  tileCenter,
  tileOf,
  type Island,
} from "#world/island.ts";
import { TOWN, TOWN_SCALE as K } from "../src/physics/town-layout.ts";
let assertions = 0;
function assert(value: unknown, message: string) {
  assertions++;
  if (!value) throw new Error(message);
}
const island = generateIsland();
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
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

const again = generateIsland();
assert(
  again.ground.every((g, n) => g === island.ground[n]) && again.level.every((l, n) => l === island.level[n]),
  "the same seed draws the same island",
);
const other = generateIsland("autre");
assert(
  other.ground.some((g, n) => g !== island.ground[n]),
  "another seed draws another coast",
);

// The baked town is the district, tile for tile.
const { i0, i1, j0, j1 } = island.district;
assert(i1 - i0 === 28 && j1 - j0 === 20, "the town's base spans 28 × 20 tiles");
assert(
  near(island.x0 + i0 * TILE, -TOWN.base.hx * K) &&
    near(island.x0 + i1 * TILE, TOWN.base.hx * K) &&
    near(island.z0 + j0 * TILE, -TOWN.base.hz * K) &&
    near(island.z0 + j1 * TILE, TOWN.base.hz * K),
  "tile edges fall on the town's edges",
);
each((i, j) =>
  assert(
    (groundAt(island, i, j) === "town") === (i >= i0 && i < i1 && j >= j0 && j < j1),
    `tile ${i},${j}: town exactly on the district`,
  ),
);

// A sea all round, a beach on every shore, land four times the town at least.
each((i, j) => {
  if (i === 0 || j === 0 || i === island.width - 1 || j === island.depth - 1)
    assert(groundAt(island, i, j) === "sea", "the grid's border is sea");
});
let land = 0;
each((i, j) => {
  const g = groundAt(island, i, j);
  if (isLand(g) || g === "town") land++;
  if (isLand(g) && neighbours(i, j).some(([a, b]) => groundAt(island, a, b) === "sea"))
    assert(g === "sand", `tile ${i},${j}: the shore is sand`);
});
const townArea = 2 * TOWN.base.hx * K * (2 * TOWN.base.hz * K);
assert(
  land * TILE * TILE >= 4 * townArea,
  `land ${(land * TILE * TILE).toFixed(1)} m² is at least four towns (${(4 * townArea).toFixed(1)} m²)`,
);

// The town's river is carried on to the sea at both ends, on the town reaches' own banks.
for (const [river, reach] of [
  [island.rivers[0]!, TOWN.river.segments[0]!],
  [island.rivers[1]!, TOWN.river.segments[2]!],
] as const)
  assert(
    near(river.x0, reach.x0 * K) && near(river.x1, reach.x1 * K) && river.flow === reach.flow,
    "island rivers continue the town's reaches",
  );
for (const [river, end] of [
  [island.rivers[0]!, "north"],
  [island.rivers[1]!, "south"],
] as const) {
  let mouth = false;
  each((i, j) => {
    if (groundAt(island, i, j) !== "river") return;
    const c = tileCenter(island, i, j);
    if (c.x < river.x0 || c.x > river.x1) return;
    if (neighbours(i, j).some(([a, b]) => groundAt(island, a, b) === "sea")) mouth = true;
  });
  assert(mouth, `the ${end} river reaches the sea`);
}
each((i, j) => {
  if (groundAt(island, i, j) !== "river") return;
  const c = tileCenter(island, i, j);
  assert(
    island.rivers.some((r) => c.x > r.x0 && c.x < r.x1 && c.z > r.z0 && c.z < r.z1),
    "river tiles lie in a river",
  );
});

// Every beach and meadow is reachable from the town on foot, rivers being crossed on the town's bridges.
const reachable = reachableLand(island);
each((i, j) => {
  if (isLand(groundAt(island, i, j)))
    assert(reachable.has(j * island.width + i), `tile ${i},${j}: reachable from the town`);
});

// Cliff plateaus stand inland, on grass, never against the sea, the beach or the town.
let plateau = 0;
each((i, j) => {
  if (levelAt(island, i, j) !== 2) return;
  plateau++;
  assert(groundAt(island, i, j) === "grass", "plateaus are grass");
  for (const [a, b] of neighbours(i, j))
    assert(
      !["sea", "sand", "town", "river"].includes(groundAt(island, a, b)),
      `tile ${i},${j}: a plateau keeps off water, beach and town`,
    );
});
assert(plateau >= 100, "the island has cliff plateaus to climb");
each((i, j) => {
  const g = groundAt(island, i, j),
    l = levelAt(island, i, j);
  assert(g === "grass" || g === "town" ? l >= 1 : l === 0, `tile ${i},${j}: beach and water at level 0, meadows above`);
});

// Chunks tile the island once; positions and tiles agree.
const covered = new Uint8Array(island.width * island.depth);
for (const c of chunks(island)) {
  assert(c.i1 - c.i0 <= CHUNK && c.j1 - c.j0 <= CHUNK, "a chunk is at most 16 × 16");
  for (let j = c.j0; j < c.j1; j++) for (let i = c.i0; i < c.i1; i++) covered[j * island.width + i]!++;
}
assert(
  covered.every((n) => n === 1),
  "every tile is in exactly one chunk",
);
each((i, j) => {
  const c = tileCenter(island, i, j),
    t = tileOf(island, c.x, c.z);
  assert(t?.i === i && t.j === j, "a tile's centre maps back to it");
});
assert(
  tileOf(island, island.x0 - 0.01, 0) === null && !inside(island, -1, 0) && groundAt(island, -1, 0) === "sea",
  "outside the grid is open sea",
);

// Land blocks: every land tile under exactly one block at its level, none over the town, a river or another block.
const blocks = landBlocks(island),
  rivers = islandRivers(island),
  seas = seaRects(island);
const within = (r: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number) =>
  x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
const overlap = (a: { x0: number; x1: number; z0: number; z1: number }, b: typeof a) =>
  Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1e-9 && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 1e-9;
each((i, j) => {
  const g = groundAt(island, i, j),
    c = tileCenter(island, i, j),
    over = blocks.filter((b) => within(b, c.x, c.z));
  if (isLand(g))
    assert(
      over.length === 1 && over[0]!.ground === g && over[0]!.top === LEVEL_TOP[levelAt(island, i, j)],
      `tile ${i},${j}: one block of its ground at its level`,
    );
  else assert(over.length === 0, `tile ${i},${j}: no land block over ${g}`);
  assert(
    seas.filter((r) => within(r, c.x, c.z)).length === (g === "sea" ? 1 : 0),
    `tile ${i},${j}: open sea exactly over the sea`,
  );
});
blocks.forEach((a, n) => {
  for (const b of blocks.slice(n + 1)) assert(!overlap(a, b), "land blocks never overlap");
  for (const r of rivers) assert(!overlap(a, r), "land blocks stop at the river banks");
  assert(
    !overlap(a, {
      x0: island.x0 + i0 * TILE,
      x1: island.x0 + i1 * TILE,
      z0: island.z0 + j0 * TILE,
      z1: island.z0 + j1 * TILE,
    }),
    "land blocks leave the town to its model",
  );
});
for (const r of rivers) {
  const banks = blocks.filter((b) => b.z0 < r.z1 - 1e-9 && b.z1 > r.z0 + 1e-9);
  assert(
    banks.some((b) => Math.abs(b.x1 - r.x0) < 1e-9) && banks.some((b) => Math.abs(b.x0 - r.x1) < 1e-9),
    "both banks of each island river meet its channel exactly",
  );
}
assert(
  blocks.length <= 120 && seas.length <= 60,
  `the island stays a few dozen solids (${blocks.length} blocks, ${seas.length} sea rectangles)`,
);

// Dressing: trees and gumdrops on meadows, clear of the town, the shore and each other, each one a solid post.
const decor = islandDecor(island),
  solids = islandSolids(island);
assert(
  decor.length >= 40 && decor.filter((d) => d.kind === "tree").length >= 30,
  `the island is dressed (${decor.length} pieces)`,
);
assert(
  decor.some((d) => d.ground === LEVEL_TOP[2]),
  "some trees grow on the cliff tops",
);
for (const d of decor) {
  const t = tileOf(island, d.x, d.z)!;
  assert(
    groundAt(island, t.i, t.j) === "grass" && d.ground === LEVEL_TOP[levelAt(island, t.i, t.j)],
    `${d.id} stands on a meadow at its level`,
  );
  assert(t.i < i0 - 3 || t.i >= i1 + 3 || t.j < j0 - 3 || t.j >= j1 + 3, `${d.id} leaves the town's edge clear`);
  for (let dj = -2; dj <= 2; dj++)
    for (let di = -2; di <= 2; di++)
      assert(
        !["sea", "sand", "river"].includes(groundAt(island, t.i + di, t.j + dj)),
        `${d.id} keeps two tiles from the shore and the rivers`,
      );
  assert(
    decor.every((o) => o === d || Math.hypot(o.x - d.x, o.z - d.z) >= 2 * TILE),
    `${d.id} has room around it`,
  );
  assert(solids.filter((s) => s.id.endsWith(d.id) && s.kind === "post").length === 1, `${d.id} is a solid post`);
}
assert(JSON.stringify(islandDecor(island)) === JSON.stringify(decor), "the dressing is the same every time");
void DECOR_SIZE;

const counts = (island: Island) => {
  const c: Record<string, number> = {};
  each((i, j) => {
    const g = groundAt(island, i, j);
    c[g] = (c[g] ?? 0) + 1;
  });
  return c;
};
console.log(
  `verify-island: ${assertions} assertions passed`,
  JSON.stringify({
    tiles: counts(island),
    landSquareMetres: +(land * TILE * TILE).toFixed(1),
    towns: +((land * TILE * TILE) / townArea).toFixed(2),
    plateau,
  }),
);
