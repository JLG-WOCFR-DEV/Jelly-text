import { TOWN } from "./town-layout.ts";

/** DA v2 additions, in the same plan metres as the existing town and its baked model. */
export const TOWN_ART = Object.freeze({
  fountain: {
    x: TOWN.fountain.x,
    z: TOWN.fountain.z,
    ground: TOWN.base.top,
    pedestalHeight: 0.055,
    footRadius: 0.03,
    columnRadius: 0.017,
    plateRadius: 0.047,
    plateThickness: 0.009,
    bearHeight: 0.108,
    bearHalfWidth: 0.036,
    jets: 4,
  },
  lollipop: { radius: 0.019, depth: 0.007, poleRadius: 0.004, spiralTurns: 2.35 },
  garland: {
    postIndices: [0],
    posts: [
      [-0.44, -0.06],
      [-0.16, -0.06],
    ],
    height: 0.175,
    sag: 0.032,
    candyCount: 5,
    candyRadius: 0.01,
    hook: 0.014,
  },
});

export function garlandCandyPosition(index: number): readonly [number, number, number] {
  const g = TOWN_ART.garland,
    a = g.posts[0]!,
    b = g.posts[1]!;
  const t = (index + 1) / (g.candyCount + 1);
  return [
    a[0] + (b[0] - a[0]) * t,
    TOWN.base.top + g.height - 4 * g.sag * t * (1 - t) - g.hook,
    a[1] + (b[1] - a[1]) * t,
  ];
}

/** Remove only the old pieces replaced by the supplemental model, preserving the atlas/UVs. */
export function replacedTownPoint(x: number, y: number, z: number): boolean {
  const ground = TOWN.base.top;
  if (y < ground - 0.0005) return false;
  if (y <= ground + 0.041 && Math.hypot(x - TOWN.fountain.x, z - TOWN.fountain.z) < 0.036) return true;
  if (TOWN.lamps.some((l) => y <= ground + l.height + l.globe * 2 + 0.006 && Math.hypot(x - l.x, z - l.z) < 0.013))
    return true;
  return TOWN_ART.garland.postIndices.some((i) => {
    const post = TOWN.posts[i]!;
    return y <= ground + 0.061 && Math.hypot(x - post[0], z - post[1]) < 0.012;
  });
}
