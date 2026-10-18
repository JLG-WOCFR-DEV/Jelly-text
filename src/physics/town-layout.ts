/**
 * The candy mini-town, in metres (Y-up, centred on the origin). Single source of truth for the
 * Blender model (scripts/build-town.py reads assets/town/layout.json, written from this file by
 * scripts/export-town-layout.mjs) and for the physics. The ground (y = 0) is the river bed; the
 * cream base is raised `base.top` everywhere the river is not.
 */
export type Rect = { x0: number; x1: number; z0: number; z1: number };
export type RiverSegment = Rect & { flow: readonly [number, number] };
export type Roof = "chocolate" | "fondant";
export type Building = { id: string; kind: "house" | "bakery" | "patisserie" | "tea" | "tower" | "hall"; x: number; z: number; w: number; d: number; h: number; roof: Roof };

const TOP = .065;

/**
 * Animal Crossing proportions: houses about three mascots tall, wide streets. The plan below (and the
 * Blender model built from it) is authored at 1; the playable town is this much larger. Physics
 * (`townSolids`, `sceneWaters`) and the town's graphics group apply it; `townToWorld` converts a plan length.
 */
export const TOWN_SCALE = 1.8;
export const townToWorld = (planLength: number): number => planLength * TOWN_SCALE;

export const TOWN = Object.freeze({
  base: { hx: .7, hz: .5, top: TOP, corner: .05 },
  /** An S of three straight reaches; each carries its own current (unit direction, m/s via `speed`). */
  river: {
    level: .042, speed: .05,
    segments: [
      { x0: .26, x1: .42, z0: -.5, z1: -.02, flow: [0, 1] },
      { x0: -.04, x1: .42, z0: -.02, z1: .14, flow: [-1, 0] },
      { x0: -.2, x1: -.04, z0: -.02, z1: .5, flow: [0, 1] },
    ] as readonly RiverSegment[],
  },
  /** Bridges span x over the two north–south reaches (same build as the Rivière rose bridge). */
  bridges: [{ x: .34, z: -.3 }, { x: -.12, z: .32 }] as const,
  bridge: { hx: .13, hz: .05, planks: 8, gap: .003, thickness: .012, endTop: TOP + .005, crownTop: TOP + .025, railRadius: .006, railLift: .045, postRadius: .011, postHeight: .07, postCap: .013, postInset: .005 },
  plaza: { x: -.2, z: -.24, radius: .17 },
  fountain: { x: -.2, z: -.24, radius: .12, rim: .024, rimThickness: .012, level: TOP + .016, pedestal: { radius: .03, height: .035 }, statueScale: 1.5 },
  roofRise: .045,
  wallHeight: .085,
  /** Existing roof ornaments: scripts/town_signatures.py and build-town.py, no model change. */
  roofDecor: {
    cake: { radius: .021, height: .062 },
    tea: { saucerRadius: .042, saucerHeight: .0056, cupRadius: .028, cupBottom: .0042, cupHeight: .0308, teaRadius: .023, teaBottom: .0351, teaHeight: .001 },
    dome: { base: .005, radiusRatio: .5 },
  },
  buildings: [
    { id: "house-1", kind: "house", x: -.56, z: -.37, w: .13, d: .11, h: .085, roof: "chocolate" },
    { id: "house-2", kind: "house", x: -.56, z: -.13, w: .12, d: .1, h: .085, roof: "fondant" },
    { id: "bakery", kind: "bakery", x: -.36, z: -.43, w: .13, d: .1, h: .085, roof: "fondant" },
    { id: "patisserie", kind: "patisserie", x: -.15, z: -.44, w: .12, d: .09, h: .085, roof: "fondant" },
    { id: "tower", kind: "tower", x: .06, z: -.4, w: .1, d: .1, h: .25, roof: "fondant" },
    { id: "tea", kind: "tea", x: .12, z: -.17, w: .14, d: .11, h: .085, roof: "chocolate" },
    { id: "hall", kind: "hall", x: .57, z: -.38, w: .16, d: .1, h: .11, roof: "fondant" },
    { id: "house-3", kind: "house", x: .57, z: -.1, w: .12, d: .11, h: .085, roof: "fondant" },
    { id: "house-4", kind: "house", x: .12, z: .33, w: .12, d: .1, h: .085, roof: "fondant" },
    { id: "house-5", kind: "house", x: .35, z: .31, w: .13, d: .11, h: .085, roof: "chocolate" },
    { id: "house-6", kind: "house", x: .57, z: .2, w: .12, d: .1, h: .085, roof: "chocolate" },
    { id: "house-7", kind: "house", x: -.5, z: .1, w: .12, d: .1, h: .085, roof: "chocolate" },
    { id: "house-8", kind: "house", x: -.48, z: .35, w: .12, d: .11, h: .085, roof: "fondant" },
  ] as readonly Building[],
  tree: { trunkBottom: .016, trunkTop: .011, trunkHeight: .055, canopy: .042 },
  trees: [[-.66, -.24], [-.38, -.24], [-.03, -.3], [.18, -.36], [.5, -.2], [.66, .02], [-.32, .04], [-.62, .45], [.0, .45], [.46, .45], [.22, .21]] as const,
  gumdrop: { radius: .02, height: .026 },
  gumdrops: [[-.44, -.33, "red"], [-.25, -.06, "pink"], [.2, -.07, "red"], [.47, .1, "pink"], [-.6, .25, "red"], [.25, .42, "pink"], [-.32, .44, "red"]] as const,
  benches: [[-.2, -.37, 0], [-.04, -.24, 1], [-.36, -.13, 0]] as const,
  bench: { w: .07, d: .022, seat: .022 },
  posts: [[-.44, -.06], [-.34, -.05], [.0, -.07], [-.26, .12]] as const,
  /** Fence centre lines; the front gate is aligned with the deterministic house door. */
  fences: [
    { house: "house-1", x0: -.66, x1: -.46, z0: -.455, z1: -.285, gateX: -.548, gap: .082, height: .028, thickness: .004 },
    { house: "house-2", x0: -.66, x1: -.46, z0: -.21, z1: -.05, gateX: -.572, gap: .082, height: .028, thickness: .004 },
    { house: "house-5", x0: .245, x1: .455, z0: .225, z1: .395, gateX: .338, gap: .082, height: .028, thickness: .004 },
    { house: "house-6", x0: .485, x1: .665, z0: .13, z1: .28, gateX: .57, gap: .082, height: .028, thickness: .004 },
    { house: "house-8", x0: -.58, x1: -.38, z0: .265, z1: .435, gateX: -.492, gap: .082, height: .028, thickness: .004 },
  ] as const,
  lamps: [
    { x: -.31, z: -.10, height: .10, radius: .003, globe: .01, footRadius: .008, footHeight: .004 },
    { x: -.03, z: -.09, height: .10, radius: .003, globe: .01, footRadius: .008, footHeight: .004 },
    { x: .215, z: -.225, height: .10, radius: .003, globe: .01, footRadius: .008, footHeight: .004 },
    { x: -.28, z: .40, height: .10, radius: .003, globe: .01, footRadius: .008, footHeight: .004 },
  ] as const,
  baskets: [{ x: .543, z: -.38, bottom: .024 }, { x: .57, z: -.38, bottom: .024 }, { x: .597, z: -.38, bottom: .024 }] as const,
});

/** Base minus river reaches, as non-overlapping rectangles: the raised cream ground. */
export function townBanks(): Rect[] {
  const { base, river } = TOWN;
  const xs = [...new Set([-base.hx, base.hx, ...river.segments.flatMap(s => [s.x0, s.x1])])].sort((a, b) => a - b);
  const zs = [...new Set([-base.hz, base.hz, ...river.segments.flatMap(s => [s.z0, s.z1])])].sort((a, b) => a - b);
  const wet = (x: number, z: number) => river.segments.some(s => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1);
  // Grid cells, then merge each column's dry runs and identical neighbouring columns.
  const columns: Rect[][] = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const runs: Rect[] = [];
    for (let j = 0; j < zs.length - 1; j++) {
      if (wet((xs[i]! + xs[i + 1]!) / 2, (zs[j]! + zs[j + 1]!) / 2)) continue;
      const last = runs.at(-1);
      if (last && Math.abs(last.z1 - zs[j]!) < 1e-9) last.z1 = zs[j + 1]!;
      else runs.push({ x0: xs[i]!, x1: xs[i + 1]!, z0: zs[j]!, z1: zs[j + 1]! });
    }
    columns.push(runs);
  }
  const rects: Rect[] = [];
  for (const runs of columns) for (const run of runs) {
    const merge = rects.find(r => Math.abs(r.x1 - run.x0) < 1e-9 && Math.abs(r.z0 - run.z0) < 1e-9 && Math.abs(r.z1 - run.z1) < 1e-9);
    if (merge) merge.x1 = run.x1; else rects.push({ ...run });
  }
  return rects;
}

/** Bridge deck height at `dx` from the bridge centre (an arch from bank to bank). */
export function townDeckTop(dx: number): number {
  const { hx, endTop, crownTop } = TOWN.bridge;
  const u = Math.min(1, Math.abs(dx) / hx);
  return endTop + (crownTop - endTop) * (1 - u * u);
}
