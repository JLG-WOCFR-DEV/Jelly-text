import { JellyWorld } from "../src/physics/world.ts";
import { sceneSolids } from "../src/physics/scene-solids.ts";
import { createDefaultDocument } from "../src/app/scene.ts";
import { bodyHalfHeight } from "../src/sdf/field.ts";
import { PHYS } from "../src/constants.ts";
import { HOP_MAX } from "../src/physics/mascot-control.ts";
import { BASIN, inBasin } from "../src/physics/water.ts";
import { SALON_POOL_SHIFT_Z, floorWithBasin, hasBasin, hasSalon } from "../src/app/floor.ts";
import { restingHeight } from "../src/object-gestures.ts";
import { validateScene } from "../src/app/scene.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void {
  assertions++;
  if (!ok) throw new Error(message);
}
const scene = createDefaultDocument();
scene.objects = [];
scene.floor = "salon";
function fixture(x: number, z: number) {
  const world = new JellyWorld(),
    body = world.spawnBlob("blueberry", true);
  body.mascot = true;
  body.config.fusionMode = "off";
  body.cage = body.makeCage();
  body.px = x;
  body.pz = z;
  body.py = 0.32;
  world.solids = sceneSolids(scene);
  return { world, body };
}
for (const [name, x, z, top] of [
  ["assise", -0.125, -0.24, 0.101],
  ["accoudoir", -0.226, -0.24, 0.142],
  ["dossier", -0.03, -0.359, 0.196],
  ["table", 0.26, -0.24, 0.094],
] as const) {
  const { world, body } = fixture(x, z);
  for (let i = 0; i < 720; i++) world.step(null, false);
  const bottom = body.py - bodyHalfHeight(body.toSample());
  assert(Math.abs(bottom - top) < 0.006, `${name}: expected support at ${top}, observed ${bottom}`);
  assert(world.grounded(body), `${name}: body can rest on the furniture`);
  const before = body.py;
  for (let i = 0; i < 240; i++) world.step(null, false);
  assert(Math.abs(body.py - before) < 0.002, `${name}: stable support without sinking`);
}
for (const floor of ["wood", "plain", "pool", "ceramic"] as const)
  assert(sceneSolids({ ...scene, floor }).length === 0, `${floor}: no invisible salon furniture`);
function jump() {
  const { world, body } = fixture(-0.125, -0.145);
  body.py = bodyHalfHeight(body.toSample());
  body.vz = -0.22;
  body.config.adhesion = 0;
  body.control = { x: 0, z: -1, running: true, jump: true };
  let peak = body.py,
    climbed = false;
  for (let i = 0; i < 720; i++) {
    if (i === 110) body.control = { x: 0, z: 0, running: false, jump: false };
    world.step(null, false);
    peak = Math.max(peak, body.py);
    climbed ||= !!body.climbing;
  }
  return {
    pose: [body.px, body.py, body.pz],
    peak,
    climbed,
    grounded: world.grounded(body),
    bottom: body.py - bodyHalfHeight(body.toSample()),
  };
}
const a = jump(),
  b = jump();
assert(a.peak > 0.13 && !a.climbed, "jump reaches furniture without relying on wall climbing");
assert(a.grounded && a.bottom > 0.07, "mascot lands above the floor on the furniture");
assert(JSON.stringify(a) === JSON.stringify(b), "fixed-step furniture trajectory repeats identically");
assert(PHYS.step === 1 / 240, "test follows the production physical clock");

// Walking into the sofa hops onto the seat; furniture is never climbed like a wall.
function walk(floor: "salon" | "salon-pool", x: number, z: number, seconds: number, shape?: string) {
  const world = new JellyWorld(),
    body = world.spawnBlob("blueberry", true);
  body.mascot = true;
  if (shape) body.mascotShape = shape as never;
  body.config.fusionMode = "off";
  body.cage = body.makeCage();
  body.px = x;
  body.pz = z;
  body.py = floor === "salon-pool" && inBasin(x, z) ? 0.12 : bodyHalfHeight(body.toSample());
  world.solids = sceneSolids({ ...scene, floor });
  world.setBasin(hasBasin(floor));
  let furnitureGrip = false,
    peak = 0;
  const trace: number[] = [];
  for (let i = 0; i < Math.round(seconds / PHYS.step); i++) {
    body.control = { x: 0, z: -1, running: false, jump: false };
    world.step(null, false);
    furnitureGrip ||= !!body.climbing?.id.match(/sofa|table|lamp|plant|book|cup/);
    peak = Math.max(peak, body.py);
    trace.push(body.py - bodyHalfHeight(body.toSample()));
  }
  return { world, body, furnitureGrip, peak, trace };
}
const seat = walk("salon", -0.046, 0, 2);
assert(!seat.furnitureGrip, "furniture is hopped onto, not climbed");
assert(
  seat.trace.some((feet) => Math.abs(feet - 0.101) < 0.006),
  "walking into the sofa lands on the seat",
);
assert(HOP_MAX >= 0.101 && HOP_MAX < 0.142, "the seat and table are within a walking hop; the armrest needs a jump");
for (const shape of ["ghost", "drop", "cloud"]) {
  const world = new JellyWorld(),
    body = world.spawnBlob("blueberry", true);
  body.mascot = true;
  body.mascotShape = shape as never;
  body.config.fusionMode = "off";
  body.cage = body.makeCage();
  body.px = -0.046;
  body.pz = 0;
  body.py = bodyHalfHeight(body.toSample());
  world.solids = sceneSolids(scene);
  for (let i = 0; i < 360; i++) {
    body.control = { x: -0.41, z: -0.91, running: false, jump: false };
    world.step(null, false);
  }
  body.control = { x: 0, z: 0, running: false, jump: false };
  for (let i = 0; i < 240; i++) world.step(null, false);
  assert(
    Math.abs(body.py - bodyHalfHeight(body.toSample()) - 0.101) < 0.004,
    `${shape}: a diagonal approach clears the sofa base and lands on the seat`,
  );
}
const table = walk("salon", 0.293, 0, 2.2);
assert(
  table.trace.some((feet) => Math.abs(feet - 0.094) < 0.006),
  "walking into the side table lands on it",
);
// Room walls can be climbed but never crested: the mascot cannot leave the living room.
for (const seconds of [4, 8]) {
  const wall = walk("salon", -0.046, 0, seconds);
  assert(
    wall.body.pz > -0.425 && wall.peak < 0.43,
    `after ${seconds}s the mascot stays inside the room (z=${wall.body.pz.toFixed(3)})`,
  );
}
// The basin settles in the living room; the room steps back to make space in front of the sofa.
assert(
  hasSalon("salon-pool") && hasBasin("salon-pool") && !hasBasin("salon") && !hasSalon("pool"),
  "salon-pool combines the room and the water",
);
assert(
  floorWithBasin("salon") === "salon-pool" &&
    floorWithBasin("wood") === "pool" &&
    floorWithBasin("salon-pool") === "salon-pool",
  "adding a basin keeps the living room",
);
const shifted = sceneSolids({ ...scene, floor: "salon-pool" }),
  plain = sceneSolids(scene);
assert(
  shifted.length === plain.length &&
    shifted.every((solid, i) => Math.abs(solid.pz - plain[i]!.pz - SALON_POOL_SHIFT_Z) < 1e-12),
  "every salon support follows the shifted room",
);
const sofaFront = Math.max(
  ...shifted.filter((solid) => solid.id.startsWith("salon:sofa")).map((solid) => solid.pz + solid.hz),
);
assert(sofaFront < -BASIN.rz * BASIN.outer, "the basin coping stays clear of the sofa");
assert(sofaFront > -BASIN.rz * BASIN.outer - 0.06, "the sofa stays close enough to plunge from the seat");
assert(
  validateScene({ ...scene, floor: "salon-pool" }).floor === "salon-pool",
  "saved compositions accept the living room with a basin",
);
// Swimming into the wall hauls every shape onto the coping.
for (const shape of ["drop", "ghost", "mochi", "cloud", "bunny", "star"]) {
  const swim = walk("salon-pool", 0, 0, 5, shape);
  assert(!inBasin(swim.body.px, swim.body.pz), `${shape} swims out of the living-room basin`);
}
// Walking steps onto the coping and into the water, from the floor or straight off the sofa seat.
for (const [label, x, y, z, dz] of [
  ["floor", 0, 0, 0.4, -1],
  ["seat", -0.125, 0.16, -0.28 + SALON_POOL_SHIFT_Z, 1],
] as const) {
  const world = new JellyWorld(),
    body = world.spawnBlob("blueberry", true);
  body.mascot = true;
  body.mascotShape = "ghost";
  body.config.fusionMode = "off";
  body.cage = body.makeCage();
  body.px = x;
  body.pz = z;
  body.py = y || bodyHalfHeight(body.toSample());
  world.solids = sceneSolids({ ...scene, floor: "salon-pool" });
  world.setBasin(true);
  for (let i = 0; i < 240; i++) world.step(null, false);
  let swam = false;
  for (let i = 0; i < 480; i++) {
    body.control = { x: 0, z: dz, running: false, jump: false };
    world.step(null, false);
    swam ||= world.swimming(body);
  }
  assert(swam, `walking from the ${label} reaches the water without a jump`);
}
// Dropping onto furniture rests on it, never inside; walls are not supports.
assert(Math.abs(restingHeight(-0.125, -0.28, 0.03, plain, "x") - 0.131) < 1e-9, "a drag over the seat rests on it");
assert(restingHeight(0.0, 0.1, 0.03, plain, "x") === 0.03, "open floor keeps floor height");
assert(
  restingHeight(0.08, -0.425, 0.03, plain, "x") === 0.03,
  "the back wall never lifts a dragged object onto its top",
);
console.log(`verify-salon-furniture: ${assertions} assertions passed`, JSON.stringify(a));
