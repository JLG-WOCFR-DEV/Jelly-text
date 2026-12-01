// Plan 019, phase 3, lot 3: fish shadows swimming along the island's shores. Each shadow's catch is drawn from the
// table of its place (#sim/critters.ts) at the village hour; a few hide junk instead. Pure: the same day and hour
// always give the same shadows, and a shadow's path depends only on the time.
import { hash } from "#sim/clock.ts";
import { critter, drawCritter } from "#sim/critters.ts";
import { habitatAt, inWater, isWater, type Habitats } from "./habitats.ts";
import { TOWN, TOWN_SCALE as K } from "../../src/physics/town-layout.ts";
import { TILE, WATER_LEVEL, inside, levelAt, reachableLand, tileCenter } from "./island.ts";

export type FishPlace = "sea" | "mouth" | "river";
const FISH_PLACES: readonly FishPlace[] = ["sea", "mouth", "river"];
/** The four old catches, now rare junk, the boot rarer still. */
export const JUNK: Readonly<Record<string, number>> = {
  marshmallow: 3,
  "soft-caramel": 3,
  "lost-lollipop": 3,
  "licorice-boot": 1,
};
/** One shadow in this many hides junk instead of its fish. */
export const JUNK_ODDS = 12;
/** One shadow for this many tiles of fishable shore, and at least two per place. */
const SHORE_PER_SHADOW = 6;
/** Shadows of one hour keep this far apart, in tiles. */
const SPACING = 3;

export type FishShadow = Readonly<{
  /** Unique for the day: the hour, the place and the draw. */
  id: string;
  place: FishPlace;
  /** The anchor the shadow swims around, on the water. */
  x: number;
  z: number;
  y: number;
  /** How far it strays from its anchor while staying in open water. */
  reach: number;
  /** Shadow size, 1 (tiny) to 6 (huge): the fish's, and also junk's, which hides under a fish's shadow. */
  size: number;
  /** The critter or junk item a successful strike brings in. */
  catch: string;
  phase: number;
}>;

/** Length of a shadow on the water, in metres. */
export const shadowLength = (size: number): number => 0.025 + size * 0.011;
const SIZE_NAMES = [
  "",
  "Toute petite ombre",
  "Petite ombre",
  "Ombre moyenne",
  "Grande ombre",
  "Très grande ombre",
  "Ombre énorme",
] as const;
export const shadowName = (size: number): string => SIZE_NAMES[Math.max(1, Math.min(6, Math.round(size)))]!;

/** How far a line flies from the mascot; a shadow farther out is out of reach. */
export const CAST_REACH = 0.3;
/** Farthest a shadow's anchor lies from the bank it is fished from, leaving room for its swim and a step back. */
const BANK_REACH = CAST_REACH - 0.06;
/** Under a town bridge, or close enough that a shadow would swim beneath it, out of sight and out of reach. */
export const underBridge = (x: number, z: number): boolean =>
  TOWN.bridges.some(
    (b) => Math.abs(x - b.x * K) < TOWN.bridge.hx * K + 0.04 && Math.abs(z - b.z * K) < TOWN.bridge.hz * K + 0.04,
  );
type Shore = Readonly<{ i: number; j: number; place: FishPlace; x: number; z: number; reach: number }>;
const shores = new WeakMap<Habitats, readonly Shore[]>();
/**
 * Water a line reaches from land walked at the town's level or on the beach, past the beach's shelf so a shadow shows.
 * Each tile keeps the widest swim that stays in open water.
 */
export function fishingShores(map: Habitats): readonly Shore[] {
  const known = shores.get(map);
  if (known) return known;
  const { island } = map,
    walk = reachableLand(island),
    out: Shore[] = [],
    n = Math.ceil(BANK_REACH / TILE),
    half = shadowLength(6) / 2;
  const bank = (a: number, b: number) =>
    inside(island, a, b) &&
    walk.has(b * island.width + a) &&
    !isWater(habitatAt(map, a, b)) &&
    levelAt(island, a, b) <= 1;
  for (let j = 0; j < island.depth; j++)
    for (let i = 0; i < island.width; i++) {
      const place = habitatAt(map, i, j);
      if (!isWater(place)) continue;
      const { x, z } = tileCenter(island, i, j);
      if (underBridge(x, z)) continue;
      let near = Infinity;
      for (let b = j - n; b <= j + n; b++)
        for (let a = i - n; a <= i + n; a++)
          if (bank(a, b)) {
            const c = tileCenter(island, a, b);
            near = Math.min(
              near,
              Math.hypot(Math.max(Math.abs(c.x - x) - TILE / 2, 0), Math.max(Math.abs(c.z - z) - TILE / 2, 0)),
            );
          }
      if (near > BANK_REACH) continue;
      const fits = (r: number) =>
        inWater(map, x, z) &&
        Array.from({ length: 8 }, (_, k) => (k * Math.PI) / 4).every((a) =>
          inWater(map, x + Math.cos(a) * (r + half), z + Math.sin(a) * (r + half)),
        );
      const reach = [0.03, 0.02, 0.012, 0.006, 0].find(fits);
      if (reach !== undefined) out.push({ i, j, place: place as FishPlace, x, z, reach });
    }
  shores.set(map, out);
  return out;
}

let last: { map: Habitats; key: string; shadows: readonly FishShadow[] } | null = null;
/** The shadows out at this village day and hour, every place drawn in turn. */
export function fishShadows(map: Habitats, day: string, hour: number): readonly FishShadow[] {
  const h = Math.floor(hour),
    key = `${day}:${h}`;
  if (last?.map === map && last.key === key) return last.shadows;
  const all = fishingShores(map),
    taken: Shore[] = [],
    out: FishShadow[] = [];
  for (const place of FISH_PLACES) {
    const shore = all.filter((s) => s.place === place),
      count = Math.max(2, Math.round(shore.length / SHORE_PER_SHADOW));
    for (let n = 0, attempt = 0; n < count && attempt < count * 64; attempt++) {
      const spot = shore[hash(`${key}:shadow:${place}:${attempt}`) % shore.length];
      if (!spot || taken.some((t) => Math.max(Math.abs(t.i - spot.i), Math.abs(t.j - spot.j)) < SPACING)) continue;
      taken.push(spot);
      const id = `${h}-${place}-${n}`,
        fish = drawCritter("fish", place, day, hour, `shadow:${n}`),
        roll = hash(`${day}:junk:${id}`);
      let catchId = fish?.id ?? "";
      if (!fish || roll % JUNK_ODDS === 0) {
        let pick = (roll >>> 8) % Object.values(JUNK).reduce((a, b) => a + b, 0);
        catchId = Object.keys(JUNK).find((item) => (pick -= JUNK[item]!) < 0)!;
      }
      out.push({
        id,
        place,
        x: spot.x,
        z: spot.z,
        y: WATER_LEVEL,
        reach: spot.reach,
        size: fish?.shadow ?? critter(catchId)?.shadow ?? 2,
        catch: catchId,
        phase: (roll % 6283) / 1000,
      });
      n++;
    }
  }
  last = { map, key, shadows: out };
  return out;
}

/** Where a shadow is at a time, in seconds, and the way it heads. A slow figure of eight around its anchor. */
export function swimAt(shadow: FishShadow, time: number): { x: number; z: number; heading: number } {
  const t = (time * 0.35) / (0.6 + shadow.size * 0.1) + shadow.phase,
    r = shadow.reach;
  const x = shadow.x + Math.sin(t) * r,
    z = shadow.z + Math.sin(2 * t) * r * 0.5;
  return { x, z, heading: Math.atan2(Math.cos(t), Math.cos(2 * t)) };
}
