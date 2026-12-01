import { TILE } from "#world/island.ts";

/**
 * The game's framing, in island tiles. The camera dives at a fixed `pitch` and looks north; its distance is
 * set so the ground runs `ahead` tiles from the player to the top edge of the picture (the status banner
 * covers about a tile and a half of that on a desktop), the wheel may come in to `closest`, never further out.
 * On a tall screen the width decides instead: at least `wide` tiles across at the player's depth.
 * `look` is how high above the ground the camera aims: the player's centre.
 */
export const GAME_CAMERA = { pitch: Math.PI / 4, ahead: 8, closest: 6, wide: 4.5, look: 0.036 } as const;

const half = (fov: number): number => (fov * Math.PI) / 360;
/** Ground tiles between the player and the top edge of the picture, for a camera `distance` metres from its target. */
export function tilesAhead(distance: number, fov: number): number {
  const { pitch, look } = GAME_CAMERA,
    top = Math.tan(pitch - half(fov));
  return ((look + Math.sin(pitch) * distance) / top - Math.cos(pitch) * distance) / TILE;
}
/** The distance that shows this many tiles ahead. */
export function distanceAhead(tiles: number, fov: number): number {
  const { pitch, look } = GAME_CAMERA,
    top = Math.tan(pitch - half(fov));
  return (tiles * TILE - look / top) / (Math.sin(pitch) / top - Math.cos(pitch));
}
/** Tiles across the picture at the player's depth. */
export function tilesAcross(distance: number, fov: number, aspect: number): number {
  return (2 * distance * Math.tan(half(fov)) * aspect) / TILE;
}
/** Where the game camera stands, and how far the wheel may bring it in, for this lens and screen shape. */
export function gameCameraRange(fov: number, aspect: number): { distance: number; min: number; max: number } {
  const width = (GAME_CAMERA.wide * TILE) / (2 * Math.tan(half(fov)) * aspect);
  const distance = Math.max(distanceAhead(GAME_CAMERA.ahead, fov), width);
  return { distance, min: Math.min(distance, Math.max(distanceAhead(GAME_CAMERA.closest, fov), width)), max: distance };
}

/**
 * With the world bent (graphics/world-bend.ts, `curve` metres of drop per square metre), the ground rolls away:
 * tiles between the player and the top edge of the picture. NaN when the top edge looks past the horizon.
 */
export function tilesAheadBent(distance: number, fov: number, curve: number): number {
  if (curve <= 0) return tilesAhead(distance, fov);
  const { pitch, look } = GAME_CAMERA,
    slope = Math.tan(pitch - half(fov)),
    height = look + Math.sin(pitch) * distance,
    back = Math.cos(pitch) * distance;
  // The top ray, y = height − slope·(d + back), meets the bent ground −curve·d².
  const root = slope * slope - 4 * curve * (height - slope * back);
  return root < 0 ? NaN : (slope - Math.sqrt(root)) / (2 * curve) / TILE;
}
/**
 * Where the bent ground turns over: how many tiles ahead, and how far under the top edge of the picture
 * the horizon shows, as a share of the picture's height (negative: above the picture, not seen).
 */
export function bentHorizon(distance: number, fov: number, curve: number): { tiles: number; fromTop: number } {
  const { pitch, look } = GAME_CAMERA,
    height = look + Math.sin(pitch) * distance,
    back = Math.cos(pitch) * distance;
  // The ray that just grazes the bent ground: slope² + 4·curve·back·slope − 4·curve·height = 0.
  const slope = (-4 * curve * back + Math.sqrt(16 * curve * curve * back * back + 16 * curve * height)) / 2;
  return {
    tiles: slope / (2 * curve) / TILE,
    fromTop: (1 - Math.tan(pitch - Math.atan(slope)) / Math.tan(half(fov))) / 2,
  };
}
