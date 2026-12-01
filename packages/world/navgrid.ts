import type { SceneDocument } from "../../src/app/types.ts";
import { sceneSolids } from "../../src/physics/scene-solids.ts";
import { sceneWaters } from "../../src/physics/scene-waters.ts";
import { heightOnSolid } from "../../src/physics/solids.ts";
import { TOWN, TOWN_SCALE as K } from "../../src/physics/town-layout.ts";
import {
  DECOR_SIZE,
  groundAt,
  isLand,
  islandDecor,
  islandRivers,
  levelAt,
  tileOf,
  townIsland,
  TILE,
  type Island,
  type IslandDecor,
  type IslandRiver,
} from "./island.ts";
export type Point = { x: number; z: number };
export const NAV_STEP = 0.04;
// Align the 4 cm cells with the narrow streets, rather than their fence edges.
export const NAV_ORIGIN = { x: 0.01, z: 0.03 };
/** The eight neighbour steps; the opposite of step d is step 7 - d. */
const STEPS = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
] as const;
export class NavGrid {
  private points: Point[] = [];
  /** Point index per 4 cm cell (-1: not walkable), and each point's cell. Numbers, not string keys: island walks search thousands of cells. */
  private grid: Int32Array;
  private columns: number;
  private cellOf: number[] = [];
  /** Per point and step: 0 unknown, 1 open, 2 blocked. */
  private edges: Int8Array = new Int8Array(0);
  private detour: Float32Array = new Float32Array(0);
  private paths = new Map<string, Point[]>();
  private solids: ReturnType<typeof sceneSolids>;
  private waters: ReturnType<typeof sceneWaters>;
  private decks: ReturnType<typeof sceneSolids>;
  private letters: { x: number; z: number }[];
  private origin: Point;
  private clearance: number;
  private island: Island;
  private rivers: IslandRiver[];
  private decor: IslandDecor[];
  constructor(doc: Readonly<SceneDocument>, options: { origin?: Point; clearance?: number } = {}) {
    this.origin = options.origin ?? NAV_ORIGIN;
    this.clearance = options.clearance ?? 0.03;
    this.island = townIsland();
    this.rivers = islandRivers(this.island);
    this.decor = islandDecor(this.island);
    // The island's cliffs are read from its grid; only the town's own obstacles are probed as solids.
    const all = sceneSolids(doc).filter((s) => !s.id.startsWith("island:"));
    this.solids = all.filter((s) => s.thickness === undefined && s.py + s.hy > TOWN.base.top * K + 0.012);
    // Gel letters are a soft routing cost, not a wall that can seal the square.
    this.letters = doc.objects.filter((o) => o.char !== "blob").map((o) => ({ x: o.position[0], z: o.position[2] }));
    this.decks = all.filter((s) => s.thickness !== undefined);
    this.waters = sceneWaters(doc);
    const { x0, z0, width, depth } = this.island;
    const ix0 = Math.ceil((x0 - this.origin.x) / NAV_STEP),
      ix1 = Math.floor((x0 + width * TILE - this.origin.x) / NAV_STEP);
    const iz0 = Math.ceil((z0 - this.origin.z) / NAV_STEP),
      iz1 = Math.floor((z0 + depth * TILE - this.origin.z) / NAV_STEP);
    this.columns = ix1 - ix0 + 1;
    this.grid = new Int32Array(this.columns * (iz1 - iz0 + 1)).fill(-1);
    for (let ix = ix0; ix <= ix1; ix++)
      for (let iz = iz0; iz <= iz1; iz++) {
        const point = { x: ix * NAV_STEP + this.origin.x, z: iz * NAV_STEP + this.origin.z };
        if (!this.safe(point)) continue;
        const cell = (iz - iz0) * this.columns + (ix - ix0);
        this.grid[cell] = this.points.length;
        this.cellOf.push(cell);
        this.points.push(point);
      }
    this.edges = new Int8Array(this.points.length * 8);
    this.detour = Float32Array.from(this.points, (p) => (this.nearLetter(p) ? 0.08 : 0));
  }
  private neighbour(n: number, step: number): number {
    const cell = this.cellOf[n]!,
      i = (cell % this.columns) + STEPS[step]![0],
      j = (cell - (cell % this.columns)) / this.columns + STEPS[step]![1];
    if (i < 0 || i >= this.columns || j < 0 || j * this.columns >= this.grid.length) return -1;
    return this.grid[j * this.columns + i]!;
  }
  private nearestIndex(p: Point): number {
    if (!this.points.length) throw Error("Aucun point de marche disponible.");
    let best = 0,
      distance = Infinity;
    for (let n = 0; n < this.points.length; n++) {
      const q = this.points[n]!,
        d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
      if (d < distance) {
        distance = d;
        best = n;
      }
    }
    return best;
  }
  /** `safe` remembered on a 1 cm raster over the island (0 unknown, 1 safe, 2 blocked): smoothing re-asks the same spots. */
  private memo: Int8Array | null = null;
  safe(p: Point): boolean {
    const { x0, z0, width, depth } = this.island,
      columns = Math.ceil((width * TILE) / 0.01),
      rows = Math.ceil((depth * TILE) / 0.01);
    const ci = Math.round((p.x - x0) / 0.01),
      cj = Math.round((p.z - z0) / 0.01);
    if (ci < 0 || cj < 0 || ci >= columns || cj >= rows) return false;
    this.memo ??= new Int8Array(columns * rows);
    const n = cj * columns + ci,
      known = this.memo[n]!;
    if (known) return known === 1;
    const safe = this.probe({ x: x0 + ci * 0.01, z: z0 + cj * 0.01 });
    this.memo[n] = safe ? 1 : 2;
    return safe;
  }
  /** Town solids on a 10 cm grid, so a probe only measures what stands near it. */
  private nearby: Map<string, ReturnType<typeof sceneSolids>> | null = null;
  private solidsNear(x: number, z: number): ReturnType<typeof sceneSolids> {
    if (!this.nearby) {
      this.nearby = new Map();
      for (const s of this.solids)
        for (let i = Math.floor((s.px - s.hx) / 0.1); i <= Math.floor((s.px + s.hx) / 0.1); i++)
          for (let j = Math.floor((s.pz - s.hz) / 0.1); j <= Math.floor((s.pz + s.hz) / 0.1); j++) {
            const k = `${i},${j}`,
              l = this.nearby.get(k);
            if (l) l.push(s);
            else this.nearby.set(k, [s]);
          }
    }
    return this.nearby.get(`${Math.floor(x / 0.1)},${Math.floor(z / 0.1)}`) ?? [];
  }
  private probe(p: Point): boolean {
    const r = this.clearance,
      base = TOWN.base.top * K;
    for (const dx of [-r, 0, r])
      for (const dz of [-r, 0, r]) {
        const x = p.x + dx,
          z = p.z + dz;
        // Beyond the town: beach and meadow at the town's level; the sea, rivers and cliff tops are off the walk.
        if (Math.abs(x) >= TOWN.base.hx * K || Math.abs(z) >= TOWN.base.hz * K) {
          const tile = tileOf(this.island, x, z);
          if (!tile || !isLand(groundAt(this.island, tile.i, tile.j)) || levelAt(this.island, tile.i, tile.j) > 1)
            return false;
          // A land tile beside a river can reach into its channel by a few centimetres.
          if (this.rivers.some((w) => x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1)) return false;
          // Trunks and gumdrops stand in the way, as the town's do.
          if (
            this.decor.some(
              (d) =>
                Math.hypot(x - d.x, z - d.z) <
                (d.kind === "tree" ? DECOR_SIZE.trunk : DECOR_SIZE.gumdrop) * d.scale + 0.005,
            )
          )
            return false;
          continue;
        }
        const deck = this.decks.reduce<number | null>((top, s) => {
          const h = heightOnSolid(s, x, z);
          return h === null ? top : Math.max(top ?? base, h);
        }, null);
        if (
          deck === null &&
          this.waters.some((w) =>
            w.kind === "reach"
              ? x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1
              : Math.hypot(x - w.x, z - w.z) <= w.radius,
          )
        )
          return false;
        // A roof or lollipop above the head is not a wall on the walking plane.
        if (
          this.solidsNear(x, z).some((s) => {
            if (s.py - s.hy > (deck ?? base) + 0.09) return false;
            const h = heightOnSolid(s, x, z);
            return h !== null && h > (deck ?? base) + (s.id.includes(":fence-") ? 0.012 : 0.075);
          })
        )
          return false;
      }
    return true;
  }
  nearest(p: Point): Point {
    return this.points[this.nearestIndex(p)]!;
  }
  /** Nearest walking point clear of the gel letters: a place where residents gather must not shove the sign. */
  nearestClear(p: Point): Point {
    const clear = this.points.filter((q) => !this.nearLetter(q));
    return (clear.length ? clear : this.points).reduce((best, q) =>
      (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (best.x - p.x) ** 2 + (best.z - p.z) ** 2 ? q : best,
    );
  }
  private nearLetter(p: Point): boolean {
    return this.letters.some((l) => Math.abs(p.x - l.x) < 0.075 && Math.abs(p.z - l.z) < 0.05);
  }
  /** Far from the town, the island has no thin obstacle a neighbour step could slip through. */
  private open(p: Point): boolean {
    const m = this.clearance + NAV_STEP;
    return Math.abs(p.x) > TOWN.base.hx * K + m || Math.abs(p.z) > TOWN.base.hz * K + m;
  }
  private straight(a: Point, b: Point, avoidLetters = false): boolean {
    if (!avoidLetters && this.open(a) && this.open(b) && Math.hypot(a.x - b.x, a.z - b.z) <= NAV_STEP * 1.5)
      return true;
    const steps = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.01);
    for (let i = 0; i <= steps; i++) {
      const p = { x: a.x + ((b.x - a.x) * i) / Math.max(1, steps), z: a.z + ((b.z - a.z) * i) / Math.max(1, steps) };
      if (!this.safe(p) || (avoidLetters && this.nearLetter(p))) return false;
    }
    return true;
  }
  path(from: Point, to: Point): Point[] {
    const start = this.nearestIndex(from),
      goal = this.nearestIndex(to),
      target = this.points[goal]!;
    const cacheKey = start + ";" + goal,
      cached = this.paths.get(cacheKey);
    if (cached) return cached.map((p) => ({ ...p }));
    const n = this.points.length,
      g = new Float64Array(n).fill(Infinity),
      parents = new Int32Array(n).fill(-1);
    const heuristic = (i: number) => {
      const p = this.points[i]!;
      return Math.hypot(p.x - target.x, p.z - target.z);
    };
    // A binary heap of (index, cost, score) triples in parallel arrays.
    const items: number[] = [],
      costs: number[] = [],
      scores: number[] = [];
    const swap = (a: number, b: number) => {
      [items[a], items[b]] = [items[b]!, items[a]!];
      [costs[a], costs[b]] = [costs[b]!, costs[a]!];
      [scores[a], scores[b]] = [scores[b]!, scores[a]!];
    };
    const push = (i: number, cost: number) => {
      let k = items.length;
      items.push(i);
      costs.push(cost);
      scores.push(cost + heuristic(i));
      while (k) {
        const up = (k - 1) >> 1;
        if (scores[up]! <= scores[k]!) break;
        swap(up, k);
        k = up;
      }
    };
    const pop = () => {
      const i = items[0]!,
        cost = costs[0]!,
        last = items.length - 1;
      swap(0, last);
      items.pop();
      costs.pop();
      scores.pop();
      let k = 0;
      while (true) {
        let child = k * 2 + 1;
        if (child >= items.length) break;
        if (child + 1 < items.length && scores[child + 1]! < scores[child]!) child++;
        if (scores[k]! <= scores[child]!) break;
        swap(k, child);
        k = child;
      }
      return [i, cost] as const;
    };
    g[start] = 0;
    push(start, 0);
    while (items.length) {
      const [i, cost] = pop();
      if (cost > g[i]! + 1e-8) continue;
      if (i === goal) {
        const route = [target];
        let k = goal;
        while (k !== start) {
          k = parents[k]!;
          route.unshift(this.points[k]!);
        }
        // String pulling forwards: from each kept corner, walk on while the line stays clear. Long island
        // walks would make a search from the far end quadratic.
        const smooth = [route[0]!];
        let a = 0;
        while (a < route.length - 1) {
          let b = a + 1;
          while (b + 1 < route.length && this.straight(route[a]!, route[b + 1]!, true)) b++;
          smooth.push(route[b]!);
          a = b;
        }
        this.paths.set(cacheKey, smooth);
        return smooth.map((p) => ({ ...p }));
      }
      for (let step = 0; step < 8; step++) {
        const q = this.neighbour(i, step);
        if (q < 0) continue;
        if (!this.edges[i * 8 + step]) {
          const open = this.straight(this.points[i]!, this.points[q]!) ? 1 : 2;
          this.edges[i * 8 + step] = open;
          this.edges[q * 8 + 7 - step] = open;
        }
        if (this.edges[i * 8 + step] !== 1) continue;
        const [dx, dz] = STEPS[step]!,
          score = g[i]! + Math.hypot(dx, dz) * NAV_STEP + this.detour[q]!;
        if (score + 1e-8 < g[q]!) {
          g[q] = score;
          parents[q] = i;
          push(q, score);
        }
      }
    }
    return [];
  }
}
