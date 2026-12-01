// Plan 019, phase 3, lot 5: the day's nougat fossils, buried under cracks in the grass, and its shells on the beach.
// Pure: the same day always gives the same species at the same spots; what the player has dug or picked lives in the save.
import { hash } from "#sim/clock.ts";
import { buriedFossils, drawCritter } from "#sim/critters.ts";
import { habitatAt, type Habitats } from "./habitats.ts";
import { LEVEL_TOP, TILE, islandDecor, levelAt, reachableLand, tileCenter } from "./island.ts";

/** A crack in the grass with a fossil under it. */
export type Dig = Readonly<{ id: string; catch: string; x: number; y: number; z: number }>;
/** A shell lying on the beach, picked up like any find. */
export type Shell = Readonly<{ id: string; item: string; x: number; z: number }>;
/** Shells washed up each day. */
export const SHELLS_PER_DAY = 6;
/** How close the shovel must stand to a crack. */
export const DIG_REACH = 0.08;
/** Cracks keep this far apart, and shells this far. */
const SPACING = { dig: 0.45, shell: 0.25 } as const;

type Ground = Readonly<{ x: number; z: number; y: number }>;
const groundMemo = new WeakMap<Habitats, { grass: readonly Ground[]; sand: readonly Ground[] }>();
/** Walkable tiles of grass (meadows and plateaus) clear of trees and gumdrops, and of sand, found once per island. */
function grounds(map: Habitats) {
  const known = groundMemo.get(map);
  if (known) return known;
  const { island } = map,
    walk = reachableLand(island),
    decor = islandDecor(island),
    grass: Ground[] = [],
    sand: Ground[] = [];
  for (let j = 0; j < island.depth; j++)
    for (let i = 0; i < island.width; i++) {
      if (!walk.has(j * island.width + i)) continue;
      const h = habitatAt(map, i, j),
        c = tileCenter(island, i, j),
        y = LEVEL_TOP[levelAt(island, i, j)];
      if ((h === "meadow" || h === "plateau") && !decor.some((d) => Math.hypot(d.x - c.x, d.z - c.z) < TILE * 1.2))
        grass.push({ ...c, y });
      else if (h === "beach") sand.push({ ...c, y });
    }
  const out = { grass, sand };
  groundMemo.set(map, out);
  return out;
}
/** A spot of the list not too close to those already taken, the same for the same seed. */
function place<T extends { x: number; z: number }>(
  list: readonly Ground[],
  taken: readonly T[],
  spacing: number,
  seed: string,
): Ground | null {
  for (let attempt = 0; attempt < 64; attempt++) {
    const h = hash(`${seed}:${attempt}`),
      spot = list[h % list.length];
    if (!spot) return null;
    // A little jitter inside the tile, so the finds never line up on the grid.
    const x = spot.x + ((((h >>> 8) % 9) - 4) * TILE) / 12,
      z = spot.z + ((((h >>> 16) % 9) - 4) * TILE) / 12;
    if (!taken.some((t) => Math.hypot(t.x - x, t.z - z) < spacing)) return { x, z, y: spot.y };
  }
  return null;
}

const digMemo = new Map<string, readonly Dig[]>();
/** The day's four fossils, each under a crack on the grass outside the town. */
export function fossilDigs(map: Habitats, day: string): readonly Dig[] {
  const key = `${map.island.seed}:${day}`,
    known = digMemo.get(key);
  if (known) return known;
  const out: Dig[] = [],
    { grass } = grounds(map);
  buriedFossils(day).forEach((fossil, n) => {
    const spot = place(grass, out, SPACING.dig, `${day}:dig:${n}`);
    if (spot) out.push({ id: `${day}:fossil:${n}`, catch: fossil.id, ...spot });
  });
  if (digMemo.size > 8) digMemo.clear();
  digMemo.set(key, out);
  return out;
}
/** The day's shells on the beach, drawn from the table of the month. */
export function beachShells(map: Habitats, day: string): readonly Shell[] {
  const out: Shell[] = [],
    { sand } = grounds(map);
  for (let n = 0; n < SHELLS_PER_DAY; n++) {
    const shell = drawCritter("shell", "beach", day, 12, `shell:${n}`),
      spot = shell && place(sand, out, SPACING.shell, `${day}:shell:${n}`);
    if (shell && spot) out.push({ id: `${day}:shell:${n}`, item: shell.id, x: spot.x, z: spot.z });
  }
  return out;
}
