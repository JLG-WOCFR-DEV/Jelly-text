// Plan 020, B3: the island's dirt paths, and the grass motif of each season.
import { groundAt, islandDecor, levelAt, tileOf, townIsland, generateIsland } from "#world/island.ts";
import { islandPaths, pathMask } from "#world/paths.ts";
import { SEASON_MOTIF } from "../src/graphics/island-land.ts";
let assertions = 0;
function assert(ok: unknown, message: string): asserts ok {
  assertions++;
  if (!ok) throw new Error(message);
}

const island = townIsland(),
  paths = islandPaths(island),
  { i0, i1, j0, j1 } = island.district;
// From each side of the town, both banks of the river to the north and to the south.
assert(
  paths.length === 6 &&
    ["west", "east", "north", "south"].every((side) => paths.some((p) => p.from === side)) &&
    paths.filter((p) => p.from === "north").length === 2 &&
    paths.filter((p) => p.from === "south").length === 2,
  `six paths leave the town, by its four sides (${paths.map((p) => p.from).join(", ")})`,
);
const decor = new Set(
    islandDecor(island).map((d) => {
      const t = tileOf(island, d.x, d.z)!;
      return `${t.i},${t.j}`;
    }),
  ),
  level = levelAt(island, i0, j0);
const beside = (i: number, j: number, ground: string) =>
  [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ].some(([a, b]) => groundAt(island, i + a!, j + b!) === ground);
for (const path of paths) {
  const first = path.tiles[0]!,
    last = path.tiles.at(-1)!;
  assert(beside(first.i, first.j, "town"), `the ${path.from} path starts at the town's edge`);
  assert(beside(last.i, last.j, "sand"), `the ${path.from} path ends where the beach begins`);
  // The beach it reaches is the one that faces its side of the town.
  const facing = {
    west: last.i < i0 && last.j >= j0 && last.j < j1,
    east: last.i >= i1 && last.j >= j0 && last.j < j1,
    north: last.j < j0 && last.i >= i0 && last.i < i1,
    south: last.j >= j1 && last.i >= i0 && last.i < i1,
  }[path.from];
  assert(facing, `the ${path.from} path reaches the beach on its own side (${last.i}, ${last.j})`);
  path.tiles.forEach((t, n) => {
    assert(
      groundAt(island, t.i, t.j) === "grass" && levelAt(island, t.i, t.j) <= level,
      `the ${path.from} path stays on grass at the town's level: no cliff to climb, no river to ford (${t.i}, ${t.j})`,
    );
    assert(!decor.has(`${t.i},${t.j}`), `no tree and no gumdrop stands on the ${path.from} path`);
    if (n)
      assert(
        Math.abs(t.i - path.tiles[n - 1]!.i) + Math.abs(t.j - path.tiles[n - 1]!.j) === 1,
        `the ${path.from} path is walked one tile at a time`,
      );
  });
  assert(
    new Set(path.tiles.map((t) => `${t.i},${t.j}`)).size === path.tiles.length,
    `the ${path.from} path never crosses itself`,
  );
  // Short: no more than half again the straight way.
  const straight = Math.abs(last.i - first.i) + Math.abs(last.j - first.j);
  assert(
    path.tiles.length - 1 <= straight * 1.5 + 2,
    `the ${path.from} path takes a short way (${path.tiles.length - 1} steps for ${straight} as the crow flies)`,
  );
}
assert(
  JSON.stringify(islandPaths(island)) === JSON.stringify(paths) &&
    JSON.stringify(islandPaths(generateIsland())) === JSON.stringify(paths),
  "the same island always has the same paths",
);
// The picture the ground's shader reads: one byte a tile, lit on the paths and nowhere else.
const mask = pathMask(island, paths),
  lit = mask.reduce((sum, v) => sum + Number(v === 255), 0),
  tiles = new Set(paths.flatMap((p) => p.tiles.map((t) => t.j * island.width + t.i)));
assert(
  mask.length === island.width * island.depth &&
    lit === tiles.size &&
    mask.every((v, n) => v === (tiles.has(n) ? 255 : 0)),
  `the picture has one byte a tile, lit on the ${tiles.size} path tiles only`,
);
assert(lit / mask.length < 0.04, "paths are a thin thread through the meadows, not a pavement");
// Each season has its own motif, and only one.
const motifs = Object.values(SEASON_MOTIF);
assert(
  motifs.length === 4 &&
    motifs.every((m) => m.reduce((a, b) => a + b, 0) === 1 && m.every((v) => v === 0 || v === 1)) &&
    new Set(motifs.map((m) => m.join())).size === 4,
  "four seasons, four grass motifs, one at a time",
);

console.log(
  `verify-paths: ${assertions} assertions passed; ${paths.map((p) => `${p.from} ${p.tiles.length}`).join(", ")} tiles`,
);
