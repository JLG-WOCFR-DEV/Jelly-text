// Plan 020, B4: what stands on the island touches its ground. The ground under a point, and the contact shadows that
// lie on it in the village (they used to lie on the salon's floor, at y = 0, under the island's ground).
import * as THREE from "three/webgpu";
import {
  LEVEL_TOP,
  WATER_LEVEL,
  groundAt,
  groundHeight,
  landBlocks,
  levelAt,
  tileCenter,
  townIsland,
} from "#world/island.ts";
import {
  CONTACT_LIFT,
  SalonContactShadows,
  VILLAGE_CAP,
  VILLAGE_SPREAD,
  contactShadowGeometry,
} from "../src/graphics/contact-shadows.ts";
import { bodyHalfHeight, type BodySample } from "../src/sdf/field.ts";
import type { SolidBody } from "../src/physics/solids.ts";
import { BEND } from "../src/graphics/world-bend.ts";
let assertions = 0;
function assert(ok: unknown, message: string): asserts ok {
  assertions++;
  if (!ok) throw new Error(message);
}
const near = (a: number, b: number, e = 1e-6) => Math.abs(a - b) <= e;

// 1. The ground under a point.
const island = townIsland(),
  find = (test: (i: number, j: number) => boolean) => {
    for (let j = 0; j < island.depth; j++)
      for (let i = 0; i < island.width; i++) if (test(i, j)) return tileCenter(island, i, j);
    throw Error("no such tile");
  };
const town = find((i, j) => groundAt(island, i, j) === "town"),
  meadow = find((i, j) => groundAt(island, i, j) === "grass" && levelAt(island, i, j) === 1),
  plateau = find((i, j) => groundAt(island, i, j) === "grass" && levelAt(island, i, j) === 2);
const beach = find((i, j) => groundAt(island, i, j) === "sand"),
  river = find((i, j) => groundAt(island, i, j) === "river"),
  sea = find(
    (i, j) =>
      groundAt(island, i, j) === "sea" &&
      groundAt(island, i + 3, j) === "sea" &&
      groundAt(island, i - 3, j) === "sea" &&
      groundAt(island, i, j + 3) === "sea" &&
      groundAt(island, i, j - 3) === "sea",
  );
assert(groundHeight(island, town.x, town.z) === LEVEL_TOP[1], "in town: the town's base");
assert(
  groundHeight(island, meadow.x, meadow.z) === LEVEL_TOP[1] &&
    groundHeight(island, plateau.x, plateau.z) === LEVEL_TOP[2],
  "in a meadow its level, on a plateau a level higher",
);
assert(
  groundHeight(island, beach.x, beach.z) ===
    LEVEL_TOP[levelAt(island, Math.floor((beach.x - island.x0) / 0.09), Math.floor((beach.z - island.z0) / 0.09))],
  "on a beach its level",
);
assert(
  groundHeight(island, river.x, river.z) === null &&
    groundHeight(island, sea.x, sea.z) === null &&
    groundHeight(island, 99, 99) === null,
  "over a river, the open sea or off the island: no ground, so no shadow",
);
// The beach's shelf slopes into the sea: a little beyond the sand, the ground is still there, lower.
const edge = find((i, j) => groundAt(island, i, j) === "sand" && groundAt(island, i - 1, j) === "sea"),
  shelf = groundHeight(island, edge.x - 0.045 - 0.02, edge.z);
assert(shelf !== null && shelf < LEVEL_TOP[1] && shelf > WATER_LEVEL, `just off the beach, the shelf (${shelf})`);
// Every piece of land the physics stands on has its ground: the dry strips beside a river channel too (Astra's review
// of B4 found a gel standing on two of them, at (0.459, -1.980) and (0.459, -1.395), with no shadow).
const blocks = landBlocks(island),
  missing = blocks.filter((b) => groundHeight(island, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2) !== b.top);
assert(
  missing.length === 0,
  `each of the ${blocks.length} land blocks, bank strips included, has its own top as ground (${missing.length} without)`,
);
assert(
  [
    [0.459, -1.98],
    [0.459, -1.395],
  ].every(([x, z]) => groundHeight(island, x!, z!) !== null),
  "the two bank strips of the review have a ground",
);

// 2. Shadows on that ground. A gel standing on a plateau, one in the air above a meadow, one swimming, one in the salon.
const blob = (px: number, py: number, pz: number, id: number): BodySample => ({
  id,
  char: "blob",
  flavor: "strawberry",
  px,
  py,
  pz,
  squash: 1,
  scale: 1,
  slurp: 0,
  grabbing: false,
  grabLocalX: 0,
  grabLocalY: 0,
  grabLocalZ: 0,
  grabDispX: 0,
  grabDispY: 0,
  grabDispZ: 0,
  fusion: 0,
  radius: 0.03,
});
const half = bodyHalfHeight(blob(0, 0, 0, 0));
const standing = blob(plateau.x, LEVEL_TOP[2] + half + 0.001, plateau.z, 1),
  jumping = blob(meadow.x, LEVEL_TOP[1] + half + 0.05, meadow.z, 2),
  swimming = blob(river.x, WATER_LEVEL, river.z, 3);
const shadows = new SalonContactShadows(),
  count = (): number => shadows.mesh.count,
  ground = (x: number, z: number) => groundHeight(island, x, z);
const read = (n: number) => {
  const m = new THREE.Matrix4();
  shadows.mesh.getMatrixAt(n, m);
  const p = new THREE.Vector3(),
    s = new THREE.Vector3();
  m.decompose(p, new THREE.Quaternion(), s);
  return { p, s, strength: (shadows.mesh.geometry.getAttribute("contactStrength") as THREE.BufferAttribute).getX(n) };
};
shadows.update([standing, jumping, swimming], false, [], undefined, 0, ground);
assert(count() === 2, `the swimming gel casts no shadow on the river's bed (${count()} shadows)`);
const onPlateau = read(0),
  inAir = read(1);
assert(
  near(onPlateau.p.y, LEVEL_TOP[2] + CONTACT_LIFT) && near(onPlateau.p.x, plateau.x) && near(onPlateau.p.z, plateau.z),
  `the standing gel's shadow lies on the plateau, at ${onPlateau.p.y.toFixed(4)} m`,
);
assert(near(inAir.p.y, LEVEL_TOP[1] + CONTACT_LIFT), "the jumping gel's shadow stays on the meadow below it");
assert(
  inAir.strength < onPlateau.strength * 0.5 && inAir.s.x > onPlateau.s.x,
  "and is fainter and wider, as it is high",
);
assert(
  onPlateau.strength <= VILLAGE_CAP + 1e-6 && onPlateau.strength > 0.8,
  `on the island's pale ground a standing gel's shadow is dark, below black (${onPlateau.strength})`,
);
// The same gel in the salon: on the floor at y = 0, at the salon's strength and size.
shadows.update([blob(0, half + 0.001, 0, 4)], false);
const salon = read(0);
assert(salon.p.y < 0.001 && salon.strength < 0.45, "in the salon the shadow keeps the floor and its strength");
shadows.update([blob(meadow.x, LEVEL_TOP[1] + half + 0.001, meadow.z, 5)], false, [], undefined, 0, ground);
assert(
  near(read(0).s.x / salon.s.x, VILLAGE_SPREAD, 1e-3),
  "and in the village it reaches out further, round the gel that hides its middle",
);
// A bench on the meadow: its shadow under it, at its foot.
const bench = {
  id: "bench",
  kind: "box" as const,
  px: meadow.x,
  py: LEVEL_TOP[1] + 0.02,
  pz: meadow.z,
  hx: 0.04,
  hy: 0.02,
  hz: 0.015,
} as unknown as SolidBody;
shadows.update([], false, [bench], undefined, 0, ground);
assert(
  count() === 1 && near(read(0).p.y, LEVEL_TOP[1] + CONTACT_LIFT),
  "a bench set down in the meadow has its shadow at its foot",
);
shadows.dispose();

// 3. The disc follows the bend of the game's world: cut finely, no part of it sinks below the curved ground.
const g = contactShadowGeometry(),
  p = g.getAttribute("position");
let widest = 0;
for (let i = 0; i < p.count; i++)
  for (let k = 0; k < p.count; k++)
    if (Math.abs(p.getX(i) - p.getX(k)) < 1e-9) widest = Math.max(widest, Math.abs(p.getZ(i) - p.getZ(k)));
// The widest gap between rows decides the worst sag (Astra's review of B4: the narrowest would let one fine row hide a wide one).
let step = 0;
const zs = [...new Set(Array.from({ length: p.count }, (_, i) => +p.getZ(i).toFixed(6)))].sort((a, b) => a - b);
for (let n = 1; n < zs.length; n++) step = Math.max(step, zs[n]! - zs[n - 1]!);
// The widest disc drawn: a tree's, 2.6 canopies wide at scale 1.25.
const widestDisc = 0.042 * 2.6 * 1.8 * 1.25,
  sink = BEND.curve * ((widestDisc * step) / 2) ** 2;
assert(
  sink < CONTACT_LIFT / 10,
  `cut into steps of ${(widestDisc * step * 100).toFixed(1)} cm, the widest disc sinks ${(sink * 1000).toFixed(3)} mm at most below the curve, well under its ${CONTACT_LIFT * 1000} mm lift`,
);
assert(
  near(widest, 1) &&
    near(BEND.curve * (widestDisc / 2) ** 2, BEND.curve * (widestDisc / 2) ** 2) &&
    BEND.curve * (widestDisc / 2) ** 2 > CONTACT_LIFT,
  "uncut, the same disc would sink below the ground and show only its edge",
);

console.log(`verify-anchoring: ${assertions} assertions passed`);
