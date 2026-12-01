/**
 * The candy-river diorama, in metres (Y-up, centred on the origin). One source of truth:
 * scripts/build-candy.py models from `assets/candy/layout.json`, written from this file by
 * scripts/export-candy-layout.mjs, and the physics below uses the very same numbers.
 * The ground (y = 0) is the river bed; the cream banks are the raised slabs either side.
 */
export const CANDY = Object.freeze({
  base: { hx: 0.42, hz: 0.32, top: 0.065, corner: 0.03 },
  river: { hx: 0.08, bed: 0, level: 0.042, flow: 0.05 },
  bridge: {
    hx: 0.13,
    hz: 0.05,
    planks: 8,
    gap: 0.003,
    thickness: 0.012,
    endTop: 0.07,
    crownTop: 0.09,
    railRadius: 0.006,
    railLift: 0.045,
  },
  post: { radius: 0.011, height: 0.07, cap: 0.013 },
  posts: [
    [-0.135, -0.056],
    [0.135, -0.056],
    [-0.135, 0.056],
    [0.135, 0.056],
  ] as const,
  tree: { trunkBottom: 0.02, trunkTop: 0.013, trunkHeight: 0.07, canopy: 0.05 },
  trees: [
    [-0.26, -0.17],
    [0.27, 0.1],
  ] as const,
  gumdrop: { radius: 0.035, height: 0.045 },
  gumdrops: [
    [-0.29, 0.08, "red"],
    [0.16, 0.22, "pink"],
    [0.3, -0.12, "red"],
  ] as const,
});

/** Height of the bridge deck's walking surface at x (an arch from bank to bank). */
export function bridgeDeckTop(x: number): number {
  const { hx, endTop, crownTop } = CANDY.bridge;
  const u = Math.min(1, Math.abs(x) / hx);
  return endTop + (crownTop - endTop) * (1 - u * u);
}
