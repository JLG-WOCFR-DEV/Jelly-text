import type { FloorKind } from "./app/types.ts";
import { ISLAND_DEPTH, ISLAND_WIDTH, TILE } from "#world/island.ts";
export const EXPLORE_RECOVER_RADIUS = 0.92;
export const EXPLORE_RECOVER_FLOOR = -0.05;
export const EXPLORE_SAFE_HEIGHT = 0.18;

export type ExplorePose = {
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
};

export type ExploreOrigin = { px: number; py: number; pz: number };

/** How far an embodied mascot may roam before it counts as escaped: the larger town reaches further. */
export function exploreRecoverRadius(floor: FloorKind): number {
  // The town stands on its island: the whole grid is playable.
  return floor === "town" ? (Math.hypot(ISLAND_WIDTH, ISLAND_DEPTH) * TILE) / 2 + 0.15 : EXPLORE_RECOVER_RADIUS;
}

/** Teleport a fallen or escaped mascot back to the explore start. Mutates and returns whether it recovered. */
export function recoverExplorePose(
  body: ExplorePose,
  start: ExploreOrigin | null,
  radius = EXPLORE_RECOVER_RADIUS,
): boolean {
  if (body.py >= EXPLORE_RECOVER_FLOOR && Math.hypot(body.px, body.pz) <= radius) return false;
  const safe = start ?? { px: 0, py: EXPLORE_SAFE_HEIGHT, pz: 0 };
  body.px = safe.px;
  body.py = Math.max(EXPLORE_SAFE_HEIGHT, safe.py);
  body.pz = safe.pz;
  body.vx = body.vy = body.vz = 0;
  return true;
}

export function followLookHeight(py: number): number {
  return Math.max(0.02, py);
}

export const EXPLORE_NEED_MASCOT = "Ajoute une mascotte pour l’incarner.";

export function exploreMascotId(
  objects: readonly { id: string; mascot?: boolean }[],
  selection: readonly string[] = [],
): string | null {
  return (
    objects.find((object) => object.mascot && selection.includes(object.id))?.id ??
    objects.find((object) => object.mascot)?.id ??
    null
  );
}

type RecordedWalk = { x: number; z: number; running?: boolean };
export function walkSignature(walk: RecordedWalk): string {
  return `${walk.x},${walk.z}${walk.running ? ",run" : ""}`;
}

/** Direction changes (and the first stop after motion) are the only walk events a clip needs. */
export function walkRecordingDelta(previous: string, walk: RecordedWalk): { sig: string; emit: RecordedWalk | null } {
  const sig = walkSignature(walk);
  if (sig === previous) return { sig, emit: null };
  if (sig === "0,0" && previous === "") return { sig, emit: null };
  return { sig, emit: walk };
}
