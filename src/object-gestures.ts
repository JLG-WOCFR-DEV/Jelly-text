import { heightOnSolid, type SolidBody } from "./physics/solids.ts";

export type SceneGestureObject = { id: string; prop?: string };

export function movedPosition(
  origin: readonly [number, number, number],
  delta: readonly [number, number, number],
  minY: number,
): [number, number, number] {
  return [origin[0] + delta[0], Math.max(minY, origin[1] + delta[1]), origin[2] + delta[2]];
}

/** Lowest centre height that keeps a dragged object on the furniture or obstacle below it, never inside. */
export function restingHeight(
  x: number,
  z: number,
  half: number,
  solids: readonly SolidBody[],
  exclude: string,
): number {
  let floor = 0;
  for (const solid of solids) {
    if (solid.id === exclude || solid.surface === "wall") continue;
    const top = heightOnSolid(solid, x, z);
    if (top !== null) floor = Math.max(floor, top);
  }
  return floor + half;
}

/** Bounce the selection, or the last jelly object if nothing is selected. Obstacles stay out. */
export function bounceTargetIds(
  selection: readonly string[],
  objects: readonly SceneGestureObject[],
  physicalId: (id: string) => number | null,
): number[] {
  const candidates = selection.length
    ? selection
    : objects
        .filter((object) => !object.prop)
        .map((object) => object.id)
        .slice(-1);
  return candidates.map((id) => physicalId(id)).filter((id): id is number => id !== null);
}
