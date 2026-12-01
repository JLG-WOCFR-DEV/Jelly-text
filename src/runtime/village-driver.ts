import { NavGrid, type Point } from "#world/navgrid.ts";
import { TILE, townIsland } from "#world/island.ts";
import { hash } from "#sim/clock.ts";
import type { SceneDocument } from "../app/types.ts";
import type { JellyBody } from "../physics/world.ts";
import { TOWN, TOWN_SCALE as K } from "../physics/town-layout.ts";
const ISLAND_SPOTS = [
  [-0.75, 0.05],
  [0.78, 0.15],
  [-0.35, 0.82],
  [0.5, 0.75],
  [-0.6, -0.5],
  [0.3, -0.55],
] as const;
type Journey = {
  route: Point[];
  goal: number;
  pause: number;
  check: number;
  last: Point;
  stuck: number;
  failures: number;
};
/** Patrols never replace a resident's authored doorstep when another character finishes playing. */
export function villageAuthoringPositions<T extends { id: string }>(
  doc: Readonly<SceneDocument>,
  positions: readonly T[],
  controlled: string | null = null,
): T[] {
  return positions.filter((p) => p.id === controlled || !doc.objects.find((o) => o.id === p.id)?.villager);
}
/** Only commands the existing mascot motor. Physics and surface ownership stay in the engines. */
export class VillageDriver {
  recoveries = 0;
  readonly nav: NavGrid;
  private journeys = new Map<string, Journey>();
  /** Walk goals on dry land: the plaza, two corners, the benches, the shop doors and the island beyond, so ten residents spread out. */
  readonly goals: readonly Point[];
  constructor(doc: Readonly<SceneDocument>) {
    this.nav = new NavGrid(doc);
    const island = townIsland();
    const door = (id: string) => {
      const b = TOWN.buildings.find((b) => b.id === id)!;
      return { x: b.x * K, z: (b.z + b.d / 2 + 0.05) * K };
    };
    this.goals = [
      { x: (TOWN.plaza.x + 0.15) * K, z: (TOWN.plaza.z + 0.12) * K },
      { x: -0.36 * K, z: -0.32 * K },
      { x: 0.49 * K, z: -0.3 * K },
      ...TOWN.benches.map(([x, z]) => ({ x: x * K, z: (z + 0.04) * K })),
      ...["bakery", "patisserie", "tea", "hall"].map(door),
      // Beyond the town: meadows and beaches all round the island, as fractions of its half extents.
      ...ISLAND_SPOTS.map(([fx, fz]) => ({ x: (fx * island.width * TILE) / 2, z: (fz * island.depth * TILE) / 2 })),
    ].map((p) => this.nav.nearestClear(p));
  }
  step(
    doc: Readonly<SceneDocument>,
    bodyOf: (id: string) => JellyBody | null,
    seconds: number,
    time: number,
    day: string,
    live: boolean,
    controlled: number | null,
    held: number | null,
    stopped: ReadonlySet<string> = new Set(),
  ): void {
    for (const object of doc.objects) {
      if (!object.villager) continue;
      const body = bodyOf(object.id);
      if (!body) continue;
      if (body.id === controlled) {
        body.yielding = false;
        continue;
      }
      if (body.id === held || object.graftedTo) {
        body.yielding = false;
        body.control = { x: 0, z: 0, jump: false, running: false };
        continue;
      }
      body.yielding = true;
      if (!live || stopped.has(object.id)) {
        body.control = { x: 0, z: 0, jump: false, running: false };
        continue;
      }
      let j = this.journeys.get(object.id);
      if (!j) {
        j = { route: [], goal: -1, pause: 1, check: 0, last: { x: body.px, z: body.pz }, stuck: 0, failures: 0 };
        this.journeys.set(object.id, j);
      }
      j.pause = Math.max(0, j.pause - seconds);
      if (j.pause > 0) {
        body.control = { x: 0, z: 0, jump: false, running: false };
        continue;
      }
      // Each resident goes home one walk in four, otherwise to one of the shared goals.
      const turn = hash(`${day}:${object.id}`) + Math.floor(time / 30),
        destination =
          turn % 4 === 3 ? this.goals.length : hash(`${day}:${object.id}:${Math.floor(time / 30)}`) % this.goals.length;
      if (j.goal !== destination || !j.route.length) {
        j.route = this.nav.path(
          { x: body.px, z: body.pz },
          this.goals[destination] ?? { x: object.position[0], z: object.position[2] },
        );
        j.goal = destination;
      }
      while (j.route.length && Math.hypot(j.route[0]!.x - body.px, j.route[0]!.z - body.pz) < 0.008) j.route.shift();
      const target = j.route[0];
      if (!target) {
        j.pause = 3;
        body.control = { x: 0, z: 0, jump: false, running: false };
        continue;
      }
      const dx = target.x - body.px,
        dz = target.z - body.pz,
        n = Math.hypot(dx, dz);
      body.control = { x: (dx / n) * 0.45, z: (dz / n) * 0.45, jump: false, running: false };
      body.asleep = false;
      j.check += seconds;
      if (j.check >= 0.5) {
        const moving = Math.hypot(body.px - j.last.x, body.pz - j.last.z) >= 0.004;
        j.stuck = moving ? 0 : j.stuck + j.check;
        if (moving) j.failures = 0;
        j.check = 0;
        j.last = { x: body.px, z: body.pz };
      }
      if (j.stuck > 2) {
        j.stuck = 0;
        j.route = [];
        j.failures++;
        body.control.jump = true;
        if (j.failures >= 3) {
          const safe = this.nav.nearest({ x: body.px, z: body.pz });
          body.px = safe.x;
          body.pz = safe.z;
          body.py = TOWN.base.top * K + 0.045;
          body.vx = body.vy = body.vz = 0;
          j.failures = 0;
          this.recoveries++;
        }
      }
    }
  }
}
