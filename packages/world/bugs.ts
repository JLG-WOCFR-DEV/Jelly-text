// Plan 019, phase 3, lot 4: sugar bugs out on the island. Each hour, every place draws its bugs from the table
// (#sim/critters.ts): on the meadows, the plateaus and the beach, on tree trunks, by the town's benches and lamps,
// and over the water near a bank. A bug rests or flies as its species does. Pure: the same day and hour always give
// the same bugs, and a flying bug's path depends only on the time.
import { hash } from "#sim/clock.ts";
import { drawCritter, type Critter } from "#sim/critters.ts";
import { TOWN, TOWN_SCALE as K } from "../../src/physics/town-layout.ts";
import { habitatAt, inWater, isWater, islandTrees, type Habitats } from "./habitats.ts";
import {
  DECOR_SIZE,
  LEVEL_TOP,
  WATER_LEVEL,
  inside,
  islandDecor,
  levelAt,
  reachableLand,
  tileCenter,
} from "./island.ts";
import { underBridge } from "./shadows.ts";

export type BugPlace = "meadow" | "plateau" | "beach" | "town" | "tree" | "water";
const BUG_PLACES: readonly BugPlace[] = ["meadow", "plateau", "beach", "town", "tree", "water"];
/** Draws per place and hour; a place where the table has nobody out at that hour stays empty. */
const PER_PLACE: Readonly<Record<BugPlace, number>> = { meadow: 6, plateau: 2, beach: 2, town: 3, tree: 4, water: 3 };
/** Bugs of one hour keep this far apart, in metres. */
const SPACING = 0.15;
/** How far the net reaches across from the mascot. */
export const NET_REACH = 0.1;
/** How high a flying bug keeps above its ground, and how wide it wanders. */
const FLIGHT = { height: 0.035, radius: 0.03 } as const;

export type BugPose = "flying" | "resting";
export type Bug = Readonly<{
  /** Unique for the day: the hour, the place and the draw. */
  id: string;
  place: BugPlace;
  /** The species a swing of the net brings in. */
  catch: string;
  pose: BugPose;
  /** Where it rests, or the middle of its flight. */
  x: number;
  y: number;
  z: number;
  /** The way a resting bug faces, and the offset of a flying bug's path. */
  phase: number;
}>;
export const bugPose = (c: Pick<Critter, "place" | "pose">): BugPose =>
  c.pose ?? (c.place === "water" ? "flying" : "resting");

type Spot = Readonly<{ x: number; y: number; z: number; pose: BugPose | "any" }>;
const spotsMemo = new WeakMap<Habitats, Readonly<Record<BugPlace, readonly Spot[]>>>();
/**
 * Where each place's bugs can be: open ground of the meadows, plateaus and beach clear of trees and gumdrops; the
 * trunks; the ends of the town's benches and the town's lamps; the water beside a bank, flown over or rested on.
 */
export function bugSpots(map: Habitats): Readonly<Record<BugPlace, readonly Spot[]>> {
  const known = spotsMemo.get(map);
  if (known) return known;
  const { island } = map,
    walk = reachableLand(island),
    decor = islandDecor(island);
  const out: Record<BugPlace, Spot[]> = { meadow: [], plateau: [], beach: [], town: [], tree: [], water: [] };
  const bank = (a: number, b: number) =>
    inside(island, a, b) &&
    walk.has(b * island.width + a) &&
    !isWater(habitatAt(map, a, b)) &&
    levelAt(island, a, b) <= 1;
  for (let j = 0; j < island.depth; j++)
    for (let i = 0; i < island.width; i++) {
      const h = habitatAt(map, i, j),
        c = tileCenter(island, i, j);
      if (h === "meadow" || h === "plateau" || h === "beach") {
        if (walk.has(j * island.width + i) && !decor.some((d) => Math.hypot(d.x - c.x, d.z - c.z) < 0.08))
          out[h].push({ x: c.x, y: LEVEL_TOP[levelAt(island, i, j)], z: c.z, pose: "any" });
        continue;
      }
      if ((h !== "river" && h !== "mouth") || underBridge(c.x, c.z)) continue;
      for (const [a, b] of [
        [i + 1, j],
        [i - 1, j],
        [i, j + 1],
        [i, j - 1],
      ] as const) {
        if (!bank(a, b)) continue;
        const e = tileCenter(island, a, b),
          x = c.x + (e.x - c.x) * 0.4,
          z = c.z + (e.z - c.z) * 0.4;
        out.water.push({ x, y: WATER_LEVEL, z, pose: "flying" });
        if (inWater(map, c.x, c.z)) out.water.push({ x: c.x, y: WATER_LEVEL, z: c.z, pose: "resting" });
        break;
      }
    }
  for (const t of islandTrees(map)) {
    const a = (hash(`trunk:${t.id}`) % 628) / 100,
      s = t.scale * K,
      r = (TOWN.tree.trunkBottom * 0.55 + TOWN.tree.trunkTop * 0.45) * s + 0.003;
    out.tree.push({
      x: t.x + Math.sin(a) * r,
      y: t.ground + DECOR_SIZE.trunkHeight * t.scale * 0.45,
      z: t.z + Math.cos(a) * r,
      pose: "resting",
    });
  }
  const top = TOWN.base.top * K;
  for (const [x, z, turn] of TOWN.benches)
    for (const side of [-1, 1]) {
      const reach = (TOWN.bench.w / 2 + 0.02) * side;
      out.town.push({
        x: (x + Math.cos(turn) * reach) * K,
        y: top,
        z: (z - Math.sin(turn) * reach) * K,
        pose: "resting",
      });
    }
  for (const l of TOWN.lamps)
    out.town.push({ x: l.x * K, y: top + l.height * K * 0.4 - FLIGHT.height, z: l.z * K, pose: "flying" });
  spotsMemo.set(map, out);
  return out;
}

let last: { map: Habitats; key: string; bugs: readonly Bug[] } | null = null;
/** The bugs out at this village day and hour, every place drawn in turn. */
export function islandBugs(map: Habitats, day: string, hour: number): readonly Bug[] {
  const h = Math.floor(hour),
    key = `${day}:${h}`;
  if (last?.map === map && last.key === key) return last.bugs;
  const spots = bugSpots(map),
    out: Bug[] = [];
  for (const place of BUG_PLACES)
    for (let n = 0; n < PER_PLACE[place]; n++) {
      const species = drawCritter("bug", place, day, hour, `bug:${n}`);
      if (!species) continue;
      const pose = bugPose(species),
        fits = spots[place].filter((s) => s.pose === "any" || s.pose === pose);
      if (!fits.length) continue;
      for (let attempt = 0; attempt < 32; attempt++) {
        const spot = fits[hash(`${key}:bug:${place}:${n}:${attempt}`) % fits.length]!;
        if (out.some((b) => Math.hypot(b.x - spot.x, b.z - spot.z) < SPACING)) continue;
        out.push({
          id: `${h}-${place}-${n}`,
          place,
          catch: species.id,
          pose,
          x: spot.x,
          y: spot.y + (pose === "flying" ? FLIGHT.height : 0),
          z: spot.z,
          phase: (hash(`${key}:${place}:${n}`) % 6283) / 1000,
        });
        break;
      }
    }
  last = { map, key, bugs: out };
  return out;
}

/** Where a bug is at a time, in seconds, and the way it heads: resting bugs keep still, flying ones loop and bob. */
export function bugAt(bug: Bug, time: number): { x: number; y: number; z: number; heading: number } {
  if (bug.pose === "resting") return { x: bug.x, y: bug.y, z: bug.z, heading: bug.phase };
  const t = time * 0.9 + bug.phase,
    r = FLIGHT.radius;
  return {
    x: bug.x + Math.sin(t) * r,
    y: bug.y + Math.sin(t * 2.3) * 0.008,
    z: bug.z + Math.sin(t * 1.6) * r * 0.7,
    heading: Math.atan2(Math.cos(t), 1.6 * Math.cos(t * 1.6) * 0.7),
  };
}
