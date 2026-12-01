// Plan 019, phase 3, lot 2: the place each tile of the island is, and each tree, as the creature tables
// (#sim/critters.ts) name them. Pure data over the island grid; the tables say who lives where, this says where is what.
import type { CritterPlace } from "#sim/critters.ts";
import { TOWN, TOWN_SCALE as K } from "../../src/physics/town-layout.ts";
import {
  WATER_LEVEL,
  groundAt,
  inside,
  islandDecor,
  islandRivers,
  levelAt,
  shelfTop,
  tileCenter,
  tileOf,
  type Island,
} from "./island.ts";

export type Habitat = "sea" | "mouth" | "river" | "beach" | "meadow" | "plateau" | "town";
const HABITATS: readonly Habitat[] = ["sea", "mouth", "river", "beach", "meadow", "plateau", "town"];
/** How far, in tiles, the mouth reaches into both the river and the sea around the point where they meet. */
export const MOUTH_REACH = 3;

export type Habitats = Readonly<{ island: Island; habitat: Uint8Array }>;
export const isWater = (h: Habitat): boolean => h === "sea" || h === "mouth" || h === "river";

/** Water of the baked town's river, under a tile's centre. */
const townRiver = (x: number, z: number) =>
  TOWN.river.segments.some((s) => x > s.x0 * K && x < s.x1 * K && z > s.z0 * K && z < s.z1 * K);

const memo = new WeakMap<Island, Habitats>();
/**
 * Every tile's place: the sea and the island's rivers, with a mouth where they meet; sand is the beach; grass is
 * the meadow, or the plateau on the cliffs; the town is the town, except over its river.
 */
export function habitats(island: Island): Habitats {
  const known = memo.get(island);
  if (known) return known;
  const { width, depth } = island,
    habitat = new Uint8Array(width * depth);
  const near = (i: number, j: number, ground: "sea" | "river") => {
    for (let dj = -MOUTH_REACH; dj <= MOUTH_REACH; dj++)
      for (let di = -MOUTH_REACH; di <= MOUTH_REACH; di++)
        if (inside(island, i + di, j + dj) && groundAt(island, i + di, j + dj) === ground) return true;
    return false;
  };
  for (let j = 0; j < depth; j++)
    for (let i = 0; i < width; i++) {
      const ground = groundAt(island, i, j),
        c = tileCenter(island, i, j);
      let h: Habitat;
      if (ground === "sea" || ground === "river") h = near(i, j, "sea") && near(i, j, "river") ? "mouth" : ground;
      else if (ground === "sand") h = "beach";
      else if (ground === "grass") h = levelAt(island, i, j) === 2 ? "plateau" : "meadow";
      else h = townRiver(c.x, c.z) ? "river" : "town";
      habitat[j * width + i] = HABITATS.indexOf(h);
    }
  const map = { island, habitat };
  memo.set(island, map);
  return map;
}
/** The place of tile (i, j); beyond the grid is open sea. */
export function habitatAt(map: Habitats, i: number, j: number): Habitat {
  return inside(map.island, i, j) ? HABITATS[map.habitat[j * map.island.width + i]!]! : "sea";
}
/** The place under a point of the world, in metres. */
export function habitatOf(map: Habitats, x: number, z: number): Habitat {
  const t = tileOf(map.island, x, z);
  return t ? habitatAt(map, t.i, t.j) : "sea";
}
/** Below this depth a shadow shows through the syrup. */
const SHOWING = 0.004;
/**
 * Open water under a point, deep enough to see a shadow in: the town's river only where it flows, not on the banks
 * of its tiles, an island river within its banks, and the sea only past the beach shelf.
 */
export function inWater(map: Habitats, x: number, z: number): boolean {
  const t = tileOf(map.island, x, z);
  if (!t || !isWater(habitatAt(map, t.i, t.j))) return false;
  const ground = groundAt(map.island, t.i, t.j);
  if (ground === "town") return townRiver(x, z);
  // An island river is narrower than its tiles: the strip beside it is its neighbour's land (landBlocks).
  if (ground === "river") return islandRivers(map.island).some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
  return shelfTop(map.island, x, z) < WATER_LEVEL - SHOWING;
}

/**
 * Where creatures are looked for on a tile of each place. Bugs over water fly above the river and the mouth;
 * fossils are buried under grass. Trees are places of their own (`islandTrees`); flowers and rocks wait for lots 7 and 8.
 */
export const CRITTER_PLACES: Readonly<Record<Habitat, readonly CritterPlace[]>> = {
  sea: ["sea"],
  mouth: ["mouth", "water"],
  river: ["river", "water"],
  beach: ["beach"],
  meadow: ["meadow", "ground"],
  plateau: ["plateau", "ground"],
  town: ["town"],
};

/** A tree to shake and to search for bugs: the town's (`town` is its index, as `shakeTree` counts) and the island's. */
export type IslandTree = Readonly<{
  id: string;
  x: number;
  z: number;
  habitat: Habitat;
  town?: number;
  /** The ground it stands on and its size against the town's trees, for what rests on its trunk. */
  ground: number;
  scale: number;
}>;
/** Every tree of the island, the town's first, each with the place it stands in. */
export function islandTrees(map: Habitats): IslandTree[] {
  const town = TOWN.trees.map(([x, z], n) => ({
    id: `town-tree-${n}`,
    x: x * K,
    z: z * K,
    habitat: "town" as Habitat,
    town: n,
    ground: TOWN.base.top * K,
    scale: 1,
  }));
  const island = islandDecor(map.island)
    .filter((d) => d.kind === "tree")
    .map((d) => ({ id: d.id, x: d.x, z: d.z, habitat: habitatOf(map, d.x, d.z), ground: d.ground, scale: d.scale }));
  return [...town, ...island];
}
