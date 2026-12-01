/**
 * The candy mini-town, in metres (Y-up, centred on the origin). Single source of truth for the
 * Blender model (scripts/build-town.py reads assets/town/layout.json, written from this file by
 * scripts/export-town-layout.mjs) and for the physics. The ground (y = 0) is the river bed; the
 * cream base is raised `base.top` everywhere the river is not.
 */
export type Rect = { x0: number; x1: number; z0: number; z1: number };
export type RiverSegment = Rect & { flow: readonly [number, number] };
export type Roof = "chocolate" | "fondant";
export type Building = {
  id: string;
  kind: "house" | "bakery" | "patisserie" | "tea" | "tower" | "hall";
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  roof: Roof;
};

const TOP = 0.065;

/**
 * Animal Crossing proportions: houses about three mascots tall, wide streets. The plan below (and the
 * Blender model built from it) is authored at 1; the playable town is this much larger. Physics
 * (`townSolids`, `sceneWaters`) and the town's graphics group apply it; `townToWorld` converts a plan length.
 */
export const TOWN_SCALE = 1.8;
export const townToWorld = (planLength: number): number => planLength * TOWN_SCALE;

export const TOWN = Object.freeze({
  base: { hx: 0.7, hz: 0.5, top: TOP, corner: 0.05 },
  /** An S of three straight reaches; each carries its own current (unit direction, m/s via `speed`). */
  river: {
    level: 0.042,
    speed: 0.05,
    segments: [
      { x0: 0.26, x1: 0.42, z0: -0.5, z1: -0.02, flow: [0, 1] },
      { x0: -0.04, x1: 0.42, z0: -0.02, z1: 0.14, flow: [-1, 0] },
      { x0: -0.2, x1: -0.04, z0: -0.02, z1: 0.5, flow: [0, 1] },
    ] as readonly RiverSegment[],
  },
  /** Bridges span x over the two north–south reaches (same build as the Rivière rose bridge). */
  bridges: [
    { x: 0.34, z: -0.3 },
    { x: -0.12, z: 0.32 },
  ] as const,
  bridge: {
    hx: 0.13,
    hz: 0.05,
    planks: 8,
    gap: 0.003,
    thickness: 0.012,
    endTop: TOP + 0.005,
    crownTop: TOP + 0.025,
    railRadius: 0.006,
    railLift: 0.045,
    postRadius: 0.011,
    postHeight: 0.07,
    postCap: 0.013,
    postInset: 0.005,
  },
  plaza: { x: -0.2, z: -0.24, radius: 0.17 },
  fountain: {
    x: -0.2,
    z: -0.24,
    radius: 0.12,
    rim: 0.024,
    rimThickness: 0.012,
    level: TOP + 0.016,
    pedestal: { radius: 0.03, height: 0.035 },
    statueScale: 1.5,
  },
  roofRise: 0.045,
  wallHeight: 0.085,
  /** Existing roof ornaments: scripts/town_signatures.py and build-town.py, no model change. */
  roofDecor: {
    cake: { radius: 0.021, height: 0.062 },
    tea: {
      saucerRadius: 0.042,
      saucerHeight: 0.0056,
      cupRadius: 0.028,
      cupBottom: 0.0042,
      cupHeight: 0.0308,
      teaRadius: 0.023,
      teaBottom: 0.0351,
      teaHeight: 0.001,
    },
    dome: { base: 0.005, radiusRatio: 0.5 },
  },
  buildings: [
    { id: "house-1", kind: "house", x: -0.56, z: -0.37, w: 0.13, d: 0.11, h: 0.085, roof: "chocolate" },
    { id: "house-2", kind: "house", x: -0.56, z: -0.13, w: 0.12, d: 0.1, h: 0.085, roof: "fondant" },
    { id: "bakery", kind: "bakery", x: -0.36, z: -0.43, w: 0.13, d: 0.1, h: 0.085, roof: "fondant" },
    { id: "patisserie", kind: "patisserie", x: -0.15, z: -0.44, w: 0.12, d: 0.09, h: 0.085, roof: "fondant" },
    { id: "tower", kind: "tower", x: 0.06, z: -0.4, w: 0.1, d: 0.1, h: 0.25, roof: "fondant" },
    { id: "tea", kind: "tea", x: 0.12, z: -0.17, w: 0.14, d: 0.11, h: 0.085, roof: "chocolate" },
    { id: "hall", kind: "hall", x: 0.57, z: -0.38, w: 0.16, d: 0.1, h: 0.11, roof: "fondant" },
    { id: "house-3", kind: "house", x: 0.57, z: -0.1, w: 0.12, d: 0.11, h: 0.085, roof: "fondant" },
    { id: "house-4", kind: "house", x: 0.12, z: 0.33, w: 0.12, d: 0.1, h: 0.085, roof: "fondant" },
    { id: "house-5", kind: "house", x: 0.35, z: 0.31, w: 0.13, d: 0.11, h: 0.085, roof: "chocolate" },
    { id: "house-6", kind: "house", x: 0.57, z: 0.2, w: 0.12, d: 0.1, h: 0.085, roof: "chocolate" },
    { id: "house-7", kind: "house", x: -0.5, z: 0.1, w: 0.12, d: 0.1, h: 0.085, roof: "chocolate" },
    { id: "house-8", kind: "house", x: -0.48, z: 0.35, w: 0.12, d: 0.11, h: 0.085, roof: "fondant" },
  ] as readonly Building[],
  tree: { trunkBottom: 0.016, trunkTop: 0.011, trunkHeight: 0.055, canopy: 0.042 },
  trees: [
    [-0.66, -0.24],
    [-0.38, -0.24],
    [-0.03, -0.3],
    [0.18, -0.36],
    [0.5, -0.2],
    [0.66, 0.02],
    [-0.32, 0.04],
    [-0.62, 0.45],
    [0.0, 0.45],
    [0.46, 0.45],
    [0.22, 0.21],
  ] as const,
  gumdrop: { radius: 0.02, height: 0.026 },
  gumdrops: [
    [-0.44, -0.33, "red"],
    [-0.25, -0.06, "pink"],
    [0.2, -0.07, "red"],
    [0.47, 0.1, "pink"],
    [-0.6, 0.25, "red"],
    [0.25, 0.42, "pink"],
    [-0.32, 0.44, "red"],
  ] as const,
  benches: [
    [-0.2, -0.37, 0],
    [-0.04, -0.24, 1],
    [-0.36, -0.13, 0],
  ] as const,
  bench: { w: 0.07, d: 0.022, seat: 0.022 },
  posts: [
    [-0.44, -0.06],
    [-0.34, -0.05],
    [0.0, -0.07],
    [-0.26, 0.12],
  ] as const,
  /** Fence centre lines; the front gate is aligned with the deterministic house door. */
  fences: [
    {
      house: "house-1",
      x0: -0.66,
      x1: -0.46,
      z0: -0.455,
      z1: -0.285,
      gateX: -0.548,
      gap: 0.082,
      height: 0.028,
      thickness: 0.004,
    },
    {
      house: "house-2",
      x0: -0.66,
      x1: -0.46,
      z0: -0.21,
      z1: -0.05,
      gateX: -0.572,
      gap: 0.082,
      height: 0.028,
      thickness: 0.004,
    },
    {
      house: "house-5",
      x0: 0.245,
      x1: 0.455,
      z0: 0.225,
      z1: 0.395,
      gateX: 0.338,
      gap: 0.082,
      height: 0.028,
      thickness: 0.004,
    },
    {
      house: "house-6",
      x0: 0.485,
      x1: 0.665,
      z0: 0.13,
      z1: 0.28,
      gateX: 0.57,
      gap: 0.082,
      height: 0.028,
      thickness: 0.004,
    },
    {
      house: "house-8",
      x0: -0.58,
      x1: -0.38,
      z0: 0.265,
      z1: 0.435,
      gateX: -0.492,
      gap: 0.082,
      height: 0.028,
      thickness: 0.004,
    },
  ] as const,
  lamps: [
    { x: -0.31, z: -0.1, height: 0.1, radius: 0.003, globe: 0.01, footRadius: 0.008, footHeight: 0.004 },
    { x: -0.03, z: -0.09, height: 0.1, radius: 0.003, globe: 0.01, footRadius: 0.008, footHeight: 0.004 },
    { x: 0.215, z: -0.225, height: 0.1, radius: 0.003, globe: 0.01, footRadius: 0.008, footHeight: 0.004 },
    { x: -0.28, z: 0.4, height: 0.1, radius: 0.003, globe: 0.01, footRadius: 0.008, footHeight: 0.004 },
  ] as const,
  baskets: [
    { x: 0.543, z: -0.38, bottom: 0.024 },
    { x: 0.57, z: -0.38, bottom: 0.024 },
    { x: 0.597, z: -0.38, bottom: 0.024 },
  ] as const,
});

/** Base minus river reaches, as non-overlapping rectangles: the raised cream ground. */
export function townBanks(): Rect[] {
  const { base, river } = TOWN;
  const xs = [...new Set([-base.hx, base.hx, ...river.segments.flatMap((s) => [s.x0, s.x1])])].sort((a, b) => a - b);
  const zs = [...new Set([-base.hz, base.hz, ...river.segments.flatMap((s) => [s.z0, s.z1])])].sort((a, b) => a - b);
  const wet = (x: number, z: number) => river.segments.some((s) => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1);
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
  for (const runs of columns)
    for (const run of runs) {
      const merge = rects.find(
        (r) => Math.abs(r.x1 - run.x0) < 1e-9 && Math.abs(r.z0 - run.z0) < 1e-9 && Math.abs(r.z1 - run.z1) < 1e-9,
      );
      if (merge) merge.x1 = run.x1;
      else rects.push({ ...run });
    }
  return rects;
}

/** Bridge deck height at `dx` from the bridge centre (an arch from bank to bank). */
export function townDeckTop(dx: number): number {
  const { hx, endTop, crownTop } = TOWN.bridge;
  const u = Math.min(1, Math.abs(dx) / hx);
  return endTop + (crownTop - endTop) * (1 - u * u);
}
