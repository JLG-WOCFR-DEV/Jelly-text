import type { SceneDocument } from "../../src/app/types.ts";
import { TOWN, TOWN_SCALE as K } from "../../src/physics/town-layout.ts";
import { NavGrid, NAV_STEP, type Point } from "./navgrid.ts";
import { dryPoint } from "#sim/items.ts";
import type { PralineLeafId } from "#sim/herbarium.ts";
import { sceneSolids } from "../../src/physics/scene-solids.ts";
import { heightOnSolid, type SolidBody } from "../../src/physics/solids.ts";

export type WalkPoint<Id extends string = string> = Point & { id: Id };
export type HerbariumLeaf = WalkPoint<PralineLeafId>;
const teaRoom = TOWN.buildings.find((b) => b.id === "tea")!,
  bridge = TOWN.bridges[0],
  tree = TOWN.trees[6];
const SITES: readonly HerbariumLeaf[] = [
  { id: "river", x: (bridge.x - 0.13) * K, z: (bridge.z + 0.04) * K },
  { id: "tree", x: (tree[0] - 0.02) * K, z: (tree[1] + 0.05) * K },
  { id: "tea", x: (teaRoom.x - 0.05) * K, z: (teaRoom.z + teaRoom.d / 2 + 0.04) * K },
];
export const HERBARIUM_TEA = { x: (teaRoom.x + teaRoom.w * 0.3) * K, z: (teaRoom.z + teaRoom.d / 2 + 0.04) * K };
function locateLeaves<Id extends string>(
  doc: Readonly<SceneDocument>,
  sites: readonly WalkPoint<Id>[],
): { leaves: WalkPoint<Id>[]; routes: Point[][] } {
  const nav = new NavGrid(doc, { clearance: 0.035 }),
    start = nav.nearest({ x: TOWN.plaza.x * K, z: (TOWN.plaza.z + 0.2) * K }),
    result: WalkPoint<Id>[] = [];
  for (const site of sites) {
    const center = nav.nearest(site),
      candidates: Point[] = [];
    for (let dx = -12; dx <= 12; dx++)
      for (let dz = -12; dz <= 12; dz++) candidates.push({ x: center.x + dx * NAV_STEP, z: center.z + dz * NAV_STEP });
    candidates.sort((a, b) => Math.hypot(a.x - site.x, a.z - site.z) - Math.hypot(b.x - site.x, b.z - site.z));
    const point = candidates.find(
      (p) =>
        nav.safe(p) &&
        dryPoint(doc, p.x, p.z, 0.035) &&
        result.every((other) => Math.hypot(other.x - p.x, other.z - p.z) > 0.1) &&
        nav.path(start, p).length > 0,
    );
    if (point) result.push({ id: site.id, ...point });
  }
  return { leaves: result, routes: result.map((p) => nav.path(start, p)) };
}
/** Check new solids against the already qualified walking corridors, including body clearance.
 * Removing a solid cannot invalidate a route. An intersecting addition triggers a full replan. */
function intersectsRoute(solid: SolidBody, route: readonly Point[]): boolean {
  const blocked = (p: Point) =>
    [-0.035, 0, 0.035].some((dx) =>
      [-0.035, 0, 0.035].some((dz) => {
        const h = heightOnSolid(solid, p.x + dx, p.z + dz);
        return h !== null && h > TOWN.base.top * K + 0.012;
      }),
    );
  if (route.some(blocked)) return true;
  for (let n = 1; n < route.length; n++) {
    const a = route[n - 1]!,
      b = route[n]!,
      steps = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.01);
    for (let i = 1; i < steps; i++)
      if (blocked({ x: a.x + ((b.x - a.x) * i) / steps, z: a.z + ((b.z - a.z) * i) / steps })) return true;
  }
  return false;
}
export class WalkPlacement<Id extends string> {
  private solids: Map<string, string> | null = null;
  private leaves: WalkPoint<Id>[] = [];
  private routes: Point[][] = [];
  private sites: readonly WalkPoint<Id>[];
  constructor(sites: readonly WalkPoint<Id>[]) {
    this.sites = sites;
  }
  resolve(doc: Readonly<SceneDocument>): WalkPoint<Id>[] {
    const solids = sceneSolids(doc),
      signatures = new Map(solids.map((s) => [s.id, JSON.stringify(s)]));
    const added = solids.filter((s) => this.solids?.get(s.id) !== signatures.get(s.id));
    if (
      !this.solids ||
      this.leaves.length !== this.sites.length ||
      added.some((s) => this.routes.some((route) => intersectsRoute(s, route)))
    ) {
      const next = locateLeaves(doc, this.sites);
      this.leaves = next.leaves;
      this.routes = next.routes;
    }
    this.solids = signatures;
    return this.leaves.map((p) => ({ ...p }));
  }
}
export class HerbariumPlacement extends WalkPlacement<PralineLeafId> {
  constructor() {
    super(SITES);
  }
}
/** Stateless placement for fixtures; the live runtime retains a corridor cache. */
export const herbariumLeaves = (doc: Readonly<SceneDocument>): HerbariumLeaf[] => new HerbariumPlacement().resolve(doc);
