import type { BodySample } from "./field.ts";
import { BLOB_RADIUS } from "../constants.ts";
import { MASCOT_DROP } from "./mascot-profile.ts";
import { mascotShapeFront } from "./mascot-shapes.ts";
const diameters = new Map<string, number>();

/** Linear pigment shared by the smooth skin and the fusion field.
 * The flavor is kept whole. The old 15% mix toward white left the core chalky,
 * and a little headroom stops the blue channel from sitting on 1. */
export function mascotGelColor(surface: readonly [number, number, number]): [number, number, number] {
  const headroom = 0.86;
  return [surface[0] * headroom, surface[1] * headroom, surface[2] * headroom];
}

/** Shared optical diameter for both the parametric skin and implicit union. */
export function mascotOpticalDiameter(body: BodySample): number {
  const shape = body.mascotShape ?? "drop";
  let diameter = diameters.get(shape);
  if (diameter === undefined) { diameter = shape === "drop" ? BLOB_RADIUS * MASCOT_DROP.rx * 2 : mascotShapeFront(0, 0, 0, shape)[2] * 2; diameters.set(shape, diameter); }
  return diameter * (body.geometry?.size ?? 1)
    * Math.max(.04, body.scale * (1 - body.slurp * .88)) / Math.sqrt(Math.max(.42, body.squash));
}
