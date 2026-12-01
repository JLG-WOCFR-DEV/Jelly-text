// Plan 020, B3: dirt paths from the town to the beaches. Worn by feet, so they take the short way, skirt the
// trees and the gumdrops, never climb a cliff and never ford a river. Drawn on the grass; they change nothing
// to what can be done on a tile.
import { groundAt, inside, islandDecor, levelAt, tileOf, type Island } from "./island.ts";

export type PathTile = { i: number; j: number };
/** One path: where it leaves the town, and its tiles in walking order, the last one on the beach's edge. */
export type IslandPath = { from: "north" | "south" | "west" | "east"; tiles: PathTile[] };

/** A number from 0 to 1 for a tile, the same every time, with no pattern from one tile to the next. */
const hash = (i: number, j: number): number => {
  let h = (i * 374761393 + j * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/**
 * The island's paths: one from the middle of the town's west and east sides, and one from each half of its
 * north and south sides (the river runs between the two halves). Each goes to the beach on its side over grass of
 * the town's own level, by the cheapest way: a step costs one, a little more or less from tile to tile so the
 * path wanders, more along the town's wall, and much more beside a tree. The same island always gives the same paths.
 */
export function islandPaths(island: Island): IslandPath[] {
  const { i0, i1, j0, j1 } = island.district,
    midJ = Math.floor((j0 + j1) / 2),
    quarter = Math.floor((i1 - i0) / 4);
  const blocked = new Set<number>(),
    near = new Set<number>(),
    key = (i: number, j: number) => j * island.width + i;
  for (const d of islandDecor(island)) {
    const t = tileOf(island, d.x, d.z);
    if (!t) continue;
    blocked.add(key(t.i, t.j));
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) near.add(key(t.i + a, t.j + b));
  }
  const level = levelAt(island, i0, j0);
  const walkable = (i: number, j: number): boolean =>
    inside(island, i, j) &&
    groundAt(island, i, j) === "grass" &&
    levelAt(island, i, j) <= level &&
    !blocked.has(key(i, j));
  const starts: { from: IslandPath["from"]; i: number; j: number }[] = [
    { from: "west", i: i0 - 1, j: midJ },
    { from: "east", i: i1, j: midJ },
    { from: "north", i: i0 + quarter, j: j0 - 1 },
    { from: "north", i: i1 - 1 - quarter, j: j0 - 1 },
    { from: "south", i: i0 + quarter, j: j1 },
    { from: "south", i: i1 - 1 - quarter, j: j1 },
  ];
  const paths: IslandPath[] = [];
  // A path leaves the town by one side and reaches the beach on that side: the west path does not turn south.
  // The beach that faces that side of the town, not the one round the corner.
  const beyond: Record<IslandPath["from"], (i: number, j: number) => boolean> = {
    west: (i, j) => i < i0 && j >= j0 && j < j1,
    east: (i, j) => i >= i1 && j >= j0 && j < j1,
    north: (i, j) => j < j0 && i >= i0 && i < i1,
    south: (i, j) => j >= j1 && i >= i0 && i < i1,
  };
  for (const wanted of starts) {
    // Where the river leaves the town, the path starts on the nearest bank.
    const along = wanted.from === "north" || wanted.from === "south";
    let start = wanted;
    for (let k = 0; k < 8 && !walkable(start.i, start.j); k++)
      for (const side of [k + 1, -k - 1]) {
        const moved = { ...wanted, i: wanted.i + (along ? side : 0), j: wanted.j + (along ? 0 : side) };
        if (walkable(moved.i, moved.j)) {
          start = moved;
          break;
        }
      }
    if (!walkable(start.i, start.j)) continue;
    // Dijkstra over a few thousand tiles: a plain array scan is enough.
    const cost = new Map<number, number>([[key(start.i, start.j), 0]]),
      before = new Map<number, number>(),
      open = new Set<number>([key(start.i, start.j)]);
    let goal = -1;
    while (open.size) {
      let best = -1,
        least = Infinity;
      for (const n of open) {
        const c = cost.get(n)!;
        if (c < least || (c === least && n < best)) {
          least = c;
          best = n;
        }
      }
      open.delete(best);
      const i = best % island.width,
        j = (best - i) / island.width;
      // The path ends on the last grass before the sand.
      if (
        [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].some(([a, b]) => groundAt(island, i + a!, j + b!) === "sand" && beyond[start.from](i + a!, j + b!))
      ) {
        goal = best;
        break;
      }
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const ni = i + a,
          nj = j + b;
        if (!walkable(ni, nj)) continue;
        // Feet leave the town's wall behind rather than follow it.
        const wall = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].some(([u, v]) => groundAt(island, ni + u!, nj + v!) === "town");
        const n = key(ni, nj),
          step = 1 + (hash(ni, nj) - 0.5) * 0.5 + (near.has(n) ? 2.5 : 0) + (wall ? 1.5 : 0),
          c = least + step;
        if (c < (cost.get(n) ?? Infinity)) {
          cost.set(n, c);
          before.set(n, best);
          open.add(n);
        }
      }
    }
    if (goal < 0) continue;
    const tiles: PathTile[] = [];
    for (let n: number | undefined = goal; n !== undefined; n = before.get(n))
      tiles.unshift({ i: n % island.width, j: (n - (n % island.width)) / island.width });
    paths.push({ from: start.from, tiles });
  }
  return paths;
}

/**
 * The paths as a picture of the island, one byte a tile (255 on a path): what the ground's shader reads.
 * Row j of the picture is row j of the island.
 */
export function pathMask(island: Island, paths: readonly IslandPath[] = islandPaths(island)): Uint8Array {
  const mask = new Uint8Array(island.width * island.depth);
  for (const path of paths) for (const t of path.tiles) mask[t.j * island.width + t.i] = 255;
  return mask;
}
