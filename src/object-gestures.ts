export type SceneGestureObject = { id: string; prop?: string };

export function movedPosition(
  origin: readonly [number, number, number],
  delta: readonly [number, number, number],
  minY: number,
): [number, number, number] {
  return [origin[0] + delta[0], Math.max(minY, origin[1] + delta[1]), origin[2] + delta[2]];
}

/** Bounce the selection, or the last jelly object if nothing is selected. Obstacles stay out. */
export function bounceTargetIds(
  selection: readonly string[],
  objects: readonly SceneGestureObject[],
  physicalId: (id: string) => number | null,
): number[] {
  const candidates = selection.length ? selection : objects.filter((object) => !object.prop).map((object) => object.id).slice(-1);
  return candidates.map((id) => physicalId(id)).filter((id): id is number => id !== null);
}
