/**
 * The candy-river diorama, in metres (Y-up, centred on the origin). One source of truth:
 * scripts/build-candy.py models from `assets/candy/layout.json`, written from this file by
 * scripts/export-candy-layout.mjs, and the physics below uses the very same numbers.
 * The ground (y = 0) is the river bed; the cream banks are the raised slabs either side.
 */
export const CANDY = Object.freeze({
  base: { hx: .42, hz: .32, top: .065, corner: .03 },
  river: { hx: .08, bed: 0, level: .042, flow: .05 },
  bridge: { hx: .13, hz: .05, planks: 8, gap: .003, thickness: .012, endTop: .07, crownTop: .09, railRadius: .006, railLift: .045 },
  post: { radius: .011, height: .07, cap: .013 },
  posts: [[-.135, -.056], [.135, -.056], [-.135, .056], [.135, .056]] as const,
  tree: { trunkBottom: .02, trunkTop: .013, trunkHeight: .07, canopy: .05 },
  trees: [[-.26, -.17], [.27, .1]] as const,
  gumdrop: { radius: .035, height: .045 },
  gumdrops: [[-.29, .08, "red"], [.16, .22, "pink"], [.3, -.12, "red"]] as const,
});

/** Height of the bridge deck's walking surface at x (an arch from bank to bank). */
export function bridgeDeckTop(x: number): number {
  const { hx, endTop, crownTop } = CANDY.bridge;
  const u = Math.min(1, Math.abs(x) / hx);
  return endTop + (crownTop - endTop) * (1 - u * u);
}
