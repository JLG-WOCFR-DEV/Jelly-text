import type { BodySample } from "./field.ts";
import { BLOB_RADIUS } from "../constants.ts";
import { MASCOT_DROP } from "./mascot-profile.ts";
import { mascotShapeFront } from "./mascot-shapes.ts";
const diameters = new Map<string, number>();

/** Linear pigment shared by the smooth skin and the fusion field.
 * Concentrate the pastel flavor without adding white or clipping its peak.
 * This curve is mascot-only; letter/drop pigments keep the original flavor. */
export function mascotGelColor(surface: readonly [number, number, number]): [number, number, number] {
  const headroom = 0.86;
  return [surface[0] ** 1.35 * headroom, surface[1] ** 1.35 * headroom, surface[2] ** 1.35 * headroom];
}

/** Shared optical diameter for both the parametric skin and implicit union. */
export function mascotOpticalDiameter(body: BodySample): number {
  const shape = body.mascotShape ?? "drop";
  let diameter = diameters.get(shape);
  if (diameter === undefined) {
    diameter = shape === "drop" ? BLOB_RADIUS * MASCOT_DROP.rx * 2 : mascotShapeFront(0, 0, 0, shape)[2] * 2;
    diameters.set(shape, diameter);
  }
  return (
    (diameter * (body.geometry?.size ?? 1) * Math.max(0.04, body.scale * (1 - body.slurp * 0.88))) /
    Math.sqrt(Math.max(0.42, body.squash))
  );
}
