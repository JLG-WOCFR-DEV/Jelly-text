// Plan 019, phase 2: the island as a grid of tiles. Pure data, in world metres (Y-up, the town centred on
// the origin). The baked town stays the central district; everything around it is tiles.
import { hash } from "#sim/clock.ts";
import { TOWN, TOWN_SCALE as K, type Rect } from "../../src/physics/town-layout.ts";
import type { SolidBody } from "../../src/physics/solids.ts";
import type { WaterRegion } from "../../src/physics/world.ts";

/** One tile is one furniture slot, about a mascot wide. The town's base spans exactly 28 × 20 tiles. */
export const TILE = 0.09;
/** Tiles per chunk side: the unit the terrain is meshed and rebuilt by. */
export const CHUNK = 16;
export const ISLAND_WIDTH = 72,
  ISLAND_DEPTH = 52;
export type Ground = "sea" | "sand" | "grass" | "river" | "town";
const GROUNDS: readonly Ground[] = ["sea", "sand", "grass", "river", "town"];
/**
 * Walking heights per level: the beach, the town's plateau, the cliff top. The beach meets the meadow
 * flush: a mascot has no step-up, so even a few centimetres would stop every walk to the sea. The sea
 * and rivers share the town river's level.
 */
export const LEVEL_TOP = [TOWN.base.top * K, TOWN.base.top * K, TOWN.base.top * K + 0.09] as const;
export const WATER_LEVEL = TOWN.river.level * K;
/** How far a beach runs out under the sea, from the edge of the walkable sand down to the sea bed. */
export const SHELF = 0.3;
export type Level = 0 | 1 | 2;
/** Water reaching beyond the town, in world metres, flowing like the town reaches it continues. */
export type IslandRiver = Rect & { flow: readonly [number, number] };

export type Island = Readonly<{
  seed: string;
  width: number;
  depth: number;
  /** World position of tile (0,0)'s corner. */
  x0: number;
  z0: number;
  ground: Uint8Array;
  level: Uint8Array;
  /** The baked town, in tiles (end exclusive). */
  district: Readonly<{ i0: number; i1: number; j0: number; j1: number }>;
  rivers: readonly IslandRiver[];
}>;

const index = (island: Pick<Island, "width">, i: number, j: number) => j * island.width + i;
export function inside(island: Pick<Island, "width" | "depth">, i: number, j: number): boolean {
  return i >= 0 && j >= 0 && i < island.width && j < island.depth;
}
export function groundAt(island: Island, i: number, j: number): Ground {
  return inside(island, i, j) ? GROUNDS[island.ground[index(island, i, j)]!]! : "sea";
}
export function levelAt(island: Island, i: number, j: number): Level {
  return (inside(island, i, j) ? island.level[index(island, i, j)]! : 0) as Level;
}
export function tileOf(island: Island, x: number, z: number): { i: number; j: number } | null {
  const i = Math.floor((x - island.x0) / TILE),
    j = Math.floor((z - island.z0) / TILE);
  return inside(island, i, j) ? { i, j } : null;
}
export function tileCenter(island: Island, i: number, j: number): { x: number; z: number } {
  return { x: island.x0 + (i + 0.5) * TILE, z: island.z0 + (j + 0.5) * TILE };
}
/**
 * Height of the beach shelf (drawn by graphics/island-land) over a point: each sand tile slopes from its top at its
 * edge down to the sea bed SHELF beyond, along its sides and round its corners. Never lower than the drawn slope.
 */
export function shelfTop(island: Island, x: number, z: number): number {
  const i = Math.floor((x - island.x0) / TILE),
    j = Math.floor((z - island.z0) / TILE),
    n = Math.ceil(SHELF / TILE);
  let top = 0;
  for (let b = j - n; b <= j + n; b++)
    for (let a = i - n; a <= i + n; a++) {
      if (groundAt(island, a, b) !== "sand") continue;
      const x0 = island.x0 + a * TILE,
        z0 = island.z0 + b * TILE,
        d = Math.hypot(Math.max(x0 - x, 0, x - x0 - TILE), Math.max(z0 - z, 0, z - z0 - TILE));
      if (d < SHELF) top = Math.max(top, LEVEL_TOP[levelAt(island, a, b)] * (1 - d / SHELF));
    }
  return top;
}
/** Land a mascot walks on outside the town: sand and grass. The town's own walking surface is its solids. */
export const isLand = (ground: Ground): boolean => ground === "sand" || ground === "grass";
/** Chunks covering the island, row by row; the last row and column may be partial. */
export function chunks(
  island: Pick<Island, "width" | "depth">,
): { ci: number; cj: number; i0: number; i1: number; j0: number; j1: number }[] {
  const out = [];
  for (let cj = 0; cj * CHUNK < island.depth; cj++)
    for (let ci = 0; ci * CHUNK < island.width; ci++)
      out.push({
        ci,
        cj,
        i0: ci * CHUNK,
        i1: Math.min(island.width, (ci + 1) * CHUNK),
        j0: cj * CHUNK,
        j1: Math.min(island.depth, (cj + 1) * CHUNK),
      });
  return out;
}

/** A smooth, deterministic wobble of the coast by angle (eight harmonics of the seed). */
function coast(seed: string, angle: number): number {
  let r = 0;
  for (let k = 2; k <= 5; k++) {
    const h = hash(`${seed}:coast:${k}`);
    r += Math.sin(angle * k + (h % 6283) / 1000) * ((0.035 / k) * 2) * (((h >>> 13) % 100) / 100 + 0.5);
  }
  return r;
}

/**
 * The island around the town: a rounded coast with a sandy beach all round, grass at the town's
 * level, the town in the middle, a cliff plateau to the north, and the town's river carried on to
 * the sea at both ends.
 */
export function generateIsland(seed = "bonbon", width = ISLAND_WIDTH, depth = ISLAND_DEPTH): Island {
  const x0 = (-width / 2) * TILE,
    z0 = (-depth / 2) * TILE;
  const ground = new Uint8Array(width * depth),
    level = new Uint8Array(width * depth);
  const district = {
    i0: Math.round((-TOWN.base.hx * K - x0) / TILE),
    i1: Math.round((TOWN.base.hx * K - x0) / TILE),
    j0: Math.round((-TOWN.base.hz * K - z0) / TILE),
    j1: Math.round((TOWN.base.hz * K - z0) / TILE),
  };
  // The town's river enters across its north edge and leaves across its south edge; carry both on to the island's coast.
  const reaches = TOWN.river.segments.map((s) => ({
    x0: s.x0 * K,
    x1: s.x1 * K,
    z0: s.z0 * K,
    z1: s.z1 * K,
    flow: s.flow,
  }));
  const north = reaches.find((r) => Math.abs(r.z0 + TOWN.base.hz * K) < 1e-9)!,
    south = reaches.find((r) => Math.abs(r.z1 - TOWN.base.hz * K) < 1e-9)!;
  const rivers: IslandRiver[] = [
    { x0: north.x0, x1: north.x1, z0: z0, z1: north.z0, flow: north.flow },
    { x0: south.x0, x1: south.x1, z0: south.z1, z1: z0 + depth * TILE, flow: south.flow },
  ];
  const rx = width / 2 - 2.5,
    rz = depth / 2 - 2.5;
  const land = (i: number, j: number) => {
    const dx = (i + 0.5 - width / 2) / rx,
      dz = (j + 0.5 - depth / 2) / rz,
      angle = Math.atan2(dz, dx);
    return dx ** 4 + dz ** 4 < (1 + coast(seed, angle)) ** 4;
  };
  const isLandTile = new Uint8Array(width * depth);
  for (let j = 0; j < depth; j++) for (let i = 0; i < width; i++) isLandTile[j * width + i] = land(i, j) ? 1 : 0;
  // Distance to the sea, in tiles (4-neighbour), for the beach and the cliffs.
  const distance = new Int32Array(width * depth).fill(-1),
    queue: number[] = [];
  for (let n = 0; n < width * depth; n++)
    if (!isLandTile[n]) {
      distance[n] = 0;
      queue.push(n);
    }
  for (let q = 0; q < queue.length; q++) {
    const n = queue[q]!,
      i = n % width,
      j = (n - i) / width;
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const a = i + di,
        b = j + dj;
      if (a < 0 || b < 0 || a >= width || b >= depth) continue;
      const m = b * width + a;
      if (distance[m] !== -1) continue;
      distance[m] = distance[n]! + 1;
      queue.push(m);
    }
  }
  for (let j = 0; j < depth; j++)
    for (let i = 0; i < width; i++) {
      const n = j * width + i,
        c = tileCenterRaw(x0, z0, i, j);
      let g: Ground,
        l: Level = 1;
      if (i >= district.i0 && i < district.i1 && j >= district.j0 && j < district.j1) g = "town";
      else if (!isLandTile[n]) ((g = "sea"), (l = 0));
      else if (rivers.some((r) => c.x > r.x0 && c.x < r.x1 && c.z > r.z0 && c.z < r.z1)) ((g = "river"), (l = 0));
      else if (distance[n]! <= 2) ((g = "sand"), (l = 0));
      else {
        g = "grass";
        // Two plateaus north of the town, clear of the beach by four tiles, of the town by three, and of the
        // river by a three-tile valley.
        const valley = c.x > rivers[0]!.x0 - 3 * TILE && c.x < rivers[0]!.x1 + 3 * TILE;
        if (j < district.j0 - 3 && distance[n]! >= 4 && !valley) l = 2;
      }
      ground[n] = GROUNDS.indexOf(g);
      level[n] = l;
    }
  return { seed, width, depth, x0, z0, ground, level, district, rivers };
}
function tileCenterRaw(x0: number, z0: number, i: number, j: number) {
  return { x: x0 + (i + 0.5) * TILE, z: z0 + (j + 0.5) * TILE };
}

/** Land tiles reachable from the town on foot, rivers being crossed only inside the town (on its bridges). */
export function reachableLand(island: Island): Set<number> {
  const seen = new Set<number>(),
    queue: number[] = [];
  const { i0, j0 } = island.district;
  seen.add(index(island, i0, j0));
  queue.push(index(island, i0, j0));
  for (let q = 0; q < queue.length; q++) {
    const n = queue[q]!,
      i = n % island.width,
      j = (n - i) / island.width;
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const a = i + di,
        b = j + dj;
      if (!inside(island, a, b)) continue;
      const m = index(island, a, b);
      if (seen.has(m)) continue;
      const g = groundAt(island, a, b);
      if (g !== "town" && !isLand(g)) continue;
      seen.add(m);
      queue.push(m);
    }
  }
  return seen;
}

/** A block of land outside the town: its top and its ground; its sides are cliffs or shores. */
export type LandBlock = Rect & { top: number; ground: "sand" | "grass"; level: Level };

/** Greedy merge of tiles sharing a key into rectangles, row runs first, then equal runs stacked. */
function mergeTiles<T extends string>(
  island: Island,
  key: (i: number, j: number) => T | null,
): { key: T; i0: number; i1: number; j0: number; j1: number }[] {
  const open = new Map<string, { key: T; i0: number; i1: number; j0: number; j1: number }>(),
    done: { key: T; i0: number; i1: number; j0: number; j1: number }[] = [];
  for (let j = 0; j < island.depth; j++) {
    const runs: { key: T; i0: number; i1: number }[] = [];
    for (let i = 0; i < island.width; i++) {
      const k = key(i, j);
      if (k === null) continue;
      const last = runs.at(-1);
      if (last && last.key === k && last.i1 === i) last.i1 = i + 1;
      else runs.push({ key: k, i0: i, i1: i + 1 });
    }
    const next = new Map<string, { key: T; i0: number; i1: number; j0: number; j1: number }>();
    for (const run of runs) {
      const id = `${run.key}:${run.i0}:${run.i1}`,
        rect = open.get(id);
      if (rect) {
        rect.j1 = j + 1;
        next.set(id, rect);
        open.delete(id);
      } else next.set(id, { ...run, j0: j, j1: j + 1 });
    }
    done.push(...open.values());
    open.clear();
    for (const [id, rect] of next) open.set(id, rect);
  }
  return [...done, ...open.values()];
}

/** River reaches outside the town, cut where their channel meets the sea. */
export function islandRivers(island: Island): IslandRiver[] {
  return island.rivers.map((r) => {
    const column = Math.floor(((r.x0 + r.x1) / 2 - island.x0) / TILE);
    let j0 = island.depth,
      j1 = 0;
    for (let j = 0; j < island.depth; j++)
      if (groundAt(island, column, j) === "river") {
        j0 = Math.min(j0, j);
        j1 = Math.max(j1, j + 1);
      }
    return { ...r, z0: Math.max(r.z0, island.z0 + j0 * TILE), z1: Math.min(r.z1, island.z0 + j1 * TILE) };
  });
}

/**
 * Land outside the town as blocks rising from the sea bed. Tiles are merged, then cut exactly
 * along the river banks so the channel continues the town's reaches without a step.
 */
export function landBlocks(island: Island): LandBlock[] {
  const rivers = islandRivers(island);
  const merged = mergeTiles(island, (i, j) => {
    const g = groundAt(island, i, j);
    return g === "sand" || g === "grass" ? (`${g}:${levelAt(island, i, j)}` as const) : null;
  });
  const blocks: LandBlock[] = [];
  for (const m of merged) {
    const [ground, level] = m.key.split(":") as ["sand" | "grass", string];
    let pieces: Rect[] = [
      {
        x0: island.x0 + m.i0 * TILE,
        x1: island.x0 + m.i1 * TILE,
        z0: island.z0 + m.j0 * TILE,
        z1: island.z0 + m.j1 * TILE,
      },
    ];
    for (const r of rivers)
      pieces = pieces.flatMap((p) => {
        if (p.x1 <= r.x0 || p.x0 >= r.x1 || p.z1 <= r.z0 || p.z0 >= r.z1) return [p];
        const out: Rect[] = [];
        if (p.x0 < r.x0) out.push({ ...p, x1: r.x0 });
        if (p.x1 > r.x1) out.push({ ...p, x0: r.x1 });
        if (p.z0 < r.z0) out.push({ x0: Math.max(p.x0, r.x0), x1: Math.min(p.x1, r.x1), z0: p.z0, z1: r.z0 });
        if (p.z1 > r.z1) out.push({ x0: Math.max(p.x0, r.x0), x1: Math.min(p.x1, r.x1), z0: r.z1, z1: p.z1 });
        return out;
      });
    const l = Number(level) as Level;
    for (const p of pieces)
      if (p.x1 - p.x0 > 1e-9 && p.z1 - p.z0 > 1e-9) blocks.push({ ...p, top: LEVEL_TOP[l], ground, level: l });
  }
  // A river tile straddling a bank leaves a strip between the bank and its land neighbour: that strip is the neighbour's land.
  const strips: LandBlock[] = [];
  for (let j = 0; j < island.depth; j++)
    for (let i = 0; i < island.width; i++) {
      if (groundAt(island, i, j) !== "river") continue;
      const x0 = island.x0 + i * TILE,
        x1 = x0 + TILE,
        z0 = island.z0 + j * TILE,
        z1 = z0 + TILE,
        r = rivers.find((r) => x1 > r.x0 && x0 < r.x1 && z1 > r.z0 && z0 < r.z1);
      if (!r) continue;
      for (const [side, a, b] of [
        [i - 1, x0, r.x0],
        [i + 1, r.x1, x1],
      ] as const) {
        const g = groundAt(island, side, j);
        if (b - a <= 1e-9 || (g !== "sand" && g !== "grass")) continue;
        const l = levelAt(island, side, j),
          last = strips.find(
            (s) => s.x0 === a && s.x1 === b && s.ground === g && s.level === l && Math.abs(s.z1 - z0) < 1e-9,
          );
        if (last) last.z1 = z1;
        else strips.push({ x0: a, x1: b, z0, z1, top: LEVEL_TOP[l], ground: g, level: l });
      }
    }
  return [...blocks, ...strips];
}

/** Open sea as rectangles over sea tiles only, so no land ever reads as water. */
export function seaRects(island: Island): Rect[] {
  return mergeTiles(island, (i, j) => (groundAt(island, i, j) === "sea" ? "sea" : null)).map((m) => ({
    x0: island.x0 + m.i0 * TILE,
    x1: island.x0 + m.i1 * TILE,
    z0: island.z0 + m.j0 * TILE,
    z1: island.z0 + m.j1 * TILE,
  }));
}

/** A cotton-candy tree or a gumdrop standing on the island, as the town's own (scripts/candy_kit.py). */
export type IslandDecor = {
  id: string;
  kind: "tree" | "gumdrop";
  x: number;
  z: number;
  ground: number;
  yaw: number;
  scale: number;
  puffs: 3 | 5;
  flavor: "red" | "pink";
};
/** Trunk and gumdrop footprints in world metres at scale 1, from the town's layout. */
export const DECOR_SIZE = {
  trunk: TOWN.tree.trunkBottom * K,
  trunkHeight: TOWN.tree.trunkHeight * K,
  gumdrop: TOWN.gumdrop.radius * K,
  gumdropHeight: TOWN.gumdrop.height * K,
} as const;

/**
 * The island's trees and gumdrops, sown on a jittered grid of 4 × 4 tiles: on meadows clear of the
 * town by three tiles, of rivers and the beach by two, and of cliff edges, so every walk and every
 * shore stays open.
 */
export function islandDecor(island: Island): IslandDecor[] {
  const out: IslandDecor[] = [],
    step = 4,
    { i0, i1, j0, j1 } = island.district;
  const clear = (i: number, j: number, level: number) => {
    if (i >= i0 - 3 && i < i1 + 3 && j >= j0 - 3 && j < j1 + 3) return false;
    for (let dj = -2; dj <= 2; dj++)
      for (let di = -2; di <= 2; di++) {
        const g = groundAt(island, i + di, j + dj);
        if (g === "sea" || g === "sand" || g === "river") return false;
        if (Math.abs(di) <= 1 && Math.abs(dj) <= 1 && (g !== "grass" || levelAt(island, i + di, j + dj) !== level))
          return false;
      }
    return true;
  };
  for (let bj = 0; bj < island.depth; bj += step)
    for (let bi = 0; bi < island.width; bi += step) {
      const h = hash(`${island.seed}:decor:${bi}:${bj}`),
        roll = h % 100;
      if (roll >= 80) continue;
      const i = bi + ((h >>> 8) % step),
        j = bj + ((h >>> 12) % step);
      if (groundAt(island, i, j) !== "grass") continue;
      const level = levelAt(island, i, j);
      if (!clear(i, j, level)) continue;
      const c = tileCenter(island, i, j),
        kind = roll < 64 ? "tree" : "gumdrop";
      if (out.some((d) => Math.hypot(d.x - c.x, d.z - c.z) < 2.5 * TILE)) continue;
      out.push({
        id: `${kind}-${i}-${j}`,
        kind,
        x: c.x + (((h >>> 16) % 9) - 4) * 0.005,
        z: c.z + (((h >>> 20) % 9) - 4) * 0.005,
        ground: LEVEL_TOP[level],
        yaw: (((h >>> 4) % 360) * Math.PI) / 180,
        scale: 0.88 + ((h >>> 24) % 28) / 100,
        puffs: (h >>> 6) % 3 === 0 ? 3 : 5,
        flavor: (h >>> 10) % 2 ? "red" : "pink",
      });
    }
  return out;
}

let shared: Island | null = null;
/** The island every town scene stands on, drawn once. */
export function townIsland(): Island {
  return (shared ??= generateIsland());
}

/** Physical land: each block from the sea bed to its top, and walls at the grid's edge so nobody swims away. */
export function islandSolids(island: Island): SolidBody[] {
  const solids: SolidBody[] = landBlocks(island).map((b, n) => ({
    id: `island:${b.ground}-${n}`,
    kind: "block",
    px: (b.x0 + b.x1) / 2,
    py: b.top / 2,
    pz: (b.z0 + b.z1) / 2,
    hx: (b.x1 - b.x0) / 2,
    hy: b.top / 2,
    hz: (b.z1 - b.z0) / 2,
  }));
  const w = island.width * TILE,
    d = island.depth * TILE,
    h = 0.6,
    t = 0.05;
  solids.push(
    {
      id: "island:edge-north",
      kind: "block",
      px: 0,
      py: h / 2,
      pz: island.z0 - t,
      hx: w / 2 + 2 * t,
      hy: h / 2,
      hz: t,
      surface: "wall",
    },
    {
      id: "island:edge-south",
      kind: "block",
      px: 0,
      py: h / 2,
      pz: island.z0 + d + t,
      hx: w / 2 + 2 * t,
      hy: h / 2,
      hz: t,
      surface: "wall",
    },
    {
      id: "island:edge-west",
      kind: "block",
      px: island.x0 - t,
      py: h / 2,
      pz: 0,
      hx: t,
      hy: h / 2,
      hz: d / 2 + 2 * t,
      surface: "wall",
    },
    {
      id: "island:edge-east",
      kind: "block",
      px: island.x0 + w + t,
      py: h / 2,
      pz: 0,
      hx: t,
      hy: h / 2,
      hz: d / 2 + 2 * t,
      surface: "wall",
    },
  );
  // Trunks and gumdrops are furniture-like posts, as in the town: hopped onto, never climbed.
  for (const d of islandDecor(island)) {
    if (d.kind === "tree")
      solids.push({
        id: `island:trunk-${d.id}`,
        kind: "post",
        px: d.x,
        py: d.ground + (DECOR_SIZE.trunkHeight * d.scale) / 2,
        pz: d.z,
        hx: DECOR_SIZE.trunk * d.scale,
        hy: (DECOR_SIZE.trunkHeight * d.scale) / 2,
        hz: DECOR_SIZE.trunk * d.scale,
        surface: "furniture",
      });
    else
      solids.push({
        id: `island:gumdrop-${d.id}`,
        kind: "post",
        px: d.x,
        py: d.ground + (DECOR_SIZE.gumdropHeight * d.scale) / 2,
        pz: d.z,
        hx: DECOR_SIZE.gumdrop * 0.9 * d.scale,
        hy: (DECOR_SIZE.gumdropHeight * d.scale) / 2,
        hz: DECOR_SIZE.gumdrop * 0.9 * d.scale,
        surface: "furniture",
      });
  }
  return solids;
}

/** The island's water after the town's own: its rivers keep the town's current, the sea lies still. */
export function islandWaters(island: Island): WaterRegion[] {
  return [
    ...islandRivers(island).map((r) => ({
      kind: "reach" as const,
      x0: r.x0,
      x1: r.x1,
      z0: r.z0,
      z1: r.z1,
      level: WATER_LEVEL,
      fx: r.flow[0] * TOWN.river.speed,
      fz: r.flow[1] * TOWN.river.speed,
    })),
    ...seaRects(island).map((r) => ({ kind: "reach" as const, ...r, level: WATER_LEVEL, fx: 0, fz: 0 })),
  ];
}

/**
 * Plan 020, B4: the height of what stands under a point of the island, for what is drawn on the ground (contact
 * shadows): the town's base, a meadow or a beach at its level, the beach's shelf sloping into the sea. Null over
 * open water and rivers: nothing is drawn there. The town's own raised parts (bridges, plinths) are not known here.
 */
export function groundHeight(island: Island, x: number, z: number): number | null {
  const t = tileOf(island, x, z);
  if (!t) {
    const shelf = shelfTop(island, x, z);
    return shelf > WATER_LEVEL ? shelf : null;
  }
  const ground = groundAt(island, t.i, t.j);
  if (ground === "town") return LEVEL_TOP[1];
  if (isLand(ground)) return LEVEL_TOP[levelAt(island, t.i, t.j)];
  if (ground === "sea") {
    const shelf = shelfTop(island, x, z);
    return shelf > WATER_LEVEL ? shelf : null;
  }
  // A river tile is water only inside the channel: the strip between the bank and the land beside it is that land
  // (`landBlocks`), and a body standing there needs its shadow (Astra's review of B4).
  if (ground === "river" && !islandRivers(island).some((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1)) {
    const r = islandRivers(island).find(
        (r) => z >= r.z0 && z <= r.z1 && Math.abs(x < r.x0 ? r.x0 - x : x - r.x1) < TILE,
      ),
      side = r ? t.i + (x < r.x0 ? -1 : 1) : -1,
      g = side >= 0 ? groundAt(island, side, t.j) : null;
    if (r && (g === "sand" || g === "grass")) return LEVEL_TOP[levelAt(island, side, t.j)];
  }
  return null;
}
