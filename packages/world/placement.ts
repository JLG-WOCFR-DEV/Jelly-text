import type { SceneDocument, Vec3 } from "../../src/app/types.ts";
import { TOWN, TOWN_SCALE as K } from "../../src/physics/town-layout.ts";
import { solidExtents } from "../../src/physics/solids.ts";
import { dryPoint } from "#sim/items.ts";
import { decorSpec, type DecorItemId } from "#sim/catalogue.ts";
export const PLACEMENT_STEP = 0.05 * K;
export function placement(
  doc: Readonly<SceneDocument>,
  id: DecorItemId,
  x: number,
  z: number,
): { position: Vec3; reason: string | null } {
  x = Math.round(x / PLACEMENT_STEP) * PLACEMENT_STEP;
  z = Math.round(z / PLACEMENT_STEP) * PLACEMENT_STEP;
  const spec = decorSpec(id),
    extent = solidExtents(spec.prop, spec.size),
    radius = Math.max(extent.hx, extent.hz) + 0.008,
    position: Vec3 = [x, TOWN.base.top * K + extent.hy, z];
  for (const b of TOWN.buildings) {
    const gate = TOWN.fences.find((f) => f.house === b.id),
      doorX = (gate?.gateX ?? b.x) * K,
      front = (b.z + b.d / 2) * K;
    if (Math.abs(x - doorX) < 0.035 * K + radius && z + radius > front - 0.01 * K && z - radius < front + 0.1 * K)
      return { position, reason: "Laisse la porte et son passage libres." };
  }
  if (!dryPoint(doc, x, z, radius)) return { position, reason: "Choisis un endroit sec et libre, sur la terre ferme." };
  if (
    doc.objects.some(
      (o) =>
        !o.prop &&
        !o.mascot &&
        Math.abs(x - o.position[0]) < radius + 0.04 &&
        Math.abs(z - o.position[2]) < radius + 0.04,
    )
  )
    return { position, reason: "Garde un peu de place autour des lettres." };
  return { position, reason: null };
}
