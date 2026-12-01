// Plan 019, phase 3, lot 8: where the island lets a plant grow. One plant per tile of walkable grass, meadow or
// plateau, outside the town and clear of trees and gumdrops. Pure: the tiles follow the island's grid and decor.
import { plotKey } from "#sim/garden.ts";
import {
  LEVEL_TOP,
  TILE,
  groundAt,
  islandDecor,
  levelAt,
  reachableLand,
  tileCenter,
  tileOf,
  type Island,
} from "./island.ts";

/** How close the mascot must stand to a plant to water it or dig it up. */
export const PLANT_REACH = 0.07;

const memo = new WeakMap<Island, ReadonlySet<string>>();
/** The tiles a plant can grow in, as `"i,j"` keys. */
export function gardenTiles(island: Island): ReadonlySet<string> {
  const known = memo.get(island);
  if (known) return known;
  const walk = reachableLand(island),
    decor = islandDecor(island),
    out = new Set<string>();
  for (let j = 0; j < island.depth; j++)
    for (let i = 0; i < island.width; i++) {
      if (groundAt(island, i, j) !== "grass" || !walk.has(j * island.width + i)) continue;
      const c = tileCenter(island, i, j);
      if (!decor.some((d) => Math.hypot(d.x - c.x, d.z - c.z) < TILE * 0.9)) out.add(plotKey(i, j));
    }
  memo.set(island, out);
  return out;
}
/** The tile under a point, as a key, whether or not anything can grow there. */
export function plotAt(island: Island, x: number, z: number): string | null {
  const t = tileOf(island, x, z);
  return t ? plotKey(t.i, t.j) : null;
}
/** The centre of a plot and the height of its ground. */
export function plotCenter(island: Island, key: string): { x: number; y: number; z: number } {
  const [i, j] = key.split(",").map(Number) as [number, number],
    c = tileCenter(island, i, j);
  return { x: c.x, y: LEVEL_TOP[levelAt(island, i, j)], z: c.z };
}
