// Plan 019, phase 3, lot 7: the island's fruit trees and its rocks. Each tree outside the town bears three fruits
// of its flavour, and each gumdrop is a rock the shovel can strike. Pure: positions follow the island's decor.
import { TOWN, TOWN_SCALE as K } from "../../src/physics/town-layout.ts";
import { DECOR_SIZE, islandDecor, type Island, type IslandDecor } from "./island.ts";

/** A red tree bears candied cherries; a pink one, marshmallow peaches. */
export const FRUIT_OF = { red: "candied-cherry", pink: "marshmallow-peach" } as const;
/** How the village speaks of a tree's fruits. */
export const FRUIT_PLURAL: Readonly<Record<string, string>> = {
  "candied-cherry": "cerises confites",
  "marshmallow-peach": "pêches de guimauve",
};
export const FRUITS_PER_TREE = 3;
/** How close the mascot must stand to a trunk to shake it, and to a gumdrop's side to strike it. */
export const SHAKE_REACH = 0.12,
  ROCK_REACH = 0.05;

export type FruitTree = Readonly<{
  id: string;
  x: number;
  z: number;
  ground: number;
  fruit: string;
  /** Where the fruits hang on the canopy while the tree bears them. */
  hanging: readonly Readonly<{ x: number; y: number; z: number }>[];
}>;
export type Rock = Readonly<{ id: string; x: number; z: number; ground: number; radius: number }>;
export type FallenFruit = Readonly<{ id: string; item: string; x: number; y: number; z: number }>;

const R = TOWN.tree.canopy,
  CROWN = TOWN.tree.trunkHeight + R * 0.55;
/** Fruit offsets from the crown, in plan units: on the outer side of the puffs the camera sees (#graphics/island-land.ts). */
const HANG: Readonly<Record<3 | 5, readonly (readonly [number, number, number])[]>> = {
  3: [
    [-1.58 * R, -0.1 * R, 0],
    [1.58 * R, -0.1 * R, 0],
    [0, 1.25 * R, 0.88 * R],
  ],
  5: [
    [-1.7 * R, 0, -0.15 * R],
    [1.72 * R, 0, -0.1 * R],
    [-0.1 * R, -0.05 * R, 1.76 * R],
  ],
};
const turned = (d: IslandDecor, [x, y, z]: readonly [number, number, number]) => ({
  x: d.x + (x * Math.cos(d.yaw) + z * Math.sin(d.yaw)) * K * d.scale,
  y: d.ground + (CROWN + y) * K * d.scale,
  z: d.z + (-x * Math.sin(d.yaw) + z * Math.cos(d.yaw)) * K * d.scale,
});

const memo = new WeakMap<Island, { trees: readonly FruitTree[]; rocks: readonly Rock[] }>();
function harvest(island: Island) {
  const known = memo.get(island);
  if (known) return known;
  const decor = islandDecor(island);
  const out = {
    trees: decor
      .filter((d) => d.kind === "tree")
      .map((d) => ({
        id: d.id,
        x: d.x,
        z: d.z,
        ground: d.ground,
        fruit: FRUIT_OF[d.flavor],
        hanging: HANG[d.puffs].map((o) => turned(d, o)),
      })),
    rocks: decor
      .filter((d) => d.kind === "gumdrop")
      .map((d) => ({ id: d.id, x: d.x, z: d.z, ground: d.ground, radius: DECOR_SIZE.gumdrop * d.scale })),
  };
  memo.set(island, out);
  return out;
}
/** The island's trees outside the town, each with its fruit. The town's trees keep their cotton candy. */
export const fruitTrees = (island: Island): readonly FruitTree[] => harvest(island).trees;
/** The island's gumdrops, the rocks of a candy island. */
export const islandRocks = (island: Island): readonly Rock[] => harvest(island).rocks;
/** A shaken tree's fruits on the grass around its trunk, ids of the day. */
export function fallenFruit(tree: FruitTree, day: string): FallenFruit[] {
  const start = Math.atan2(tree.hanging[0]!.x - tree.x, tree.hanging[0]!.z - tree.z);
  return Array.from({ length: FRUITS_PER_TREE }, (_, n) => {
    const a = start + (n * Math.PI * 2) / FRUITS_PER_TREE,
      r = 0.06 + n * 0.006;
    return {
      id: `${day}:fruit:${tree.id}:${n}`,
      item: tree.fruit,
      x: tree.x + Math.sin(a) * r,
      y: tree.ground,
      z: tree.z + Math.cos(a) * r,
    };
  });
}
