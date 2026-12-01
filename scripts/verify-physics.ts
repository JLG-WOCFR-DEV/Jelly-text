import { JellyWorld, BOUNCE_WINDUP, SWALLOW_SECONDS, type GrabState, type BodyEvent } from "../src/physics/world.ts";
import { bodySdf, evalDistance, bodyHalfHeight, glyphVerticalBounds } from "../src/sdf/field.ts";
import { surfaceContact, worldAnchor } from "../src/sdf/topology.ts";
import { yawWorldXZ } from "../src/sdf/mascot-profile.ts";
import { createCage, stepCage, cageVolume, cageEnergy } from "../src/physics/cage.ts";
import { FixedStepper } from "../src/physics/fixed-step.ts";
import { PHYS } from "../src/constants.ts";
import { DEFAULT_FLAVOR } from "../src/flavors.ts";
import { heightOnSolid, raycastSolid, solidFromPosition } from "../src/physics/solids.ts";
import { applyWalk, EXPLORE_JUMP } from "../src/explore.ts";
function assert(value: unknown, message: string): void {
  if (!value) throw new Error(message);
}
function close(a: number, b: number, tolerance: number, message: string) {
  assert(Math.abs(a - b) <= tolerance, `${message}: ${a} vs ${b}`);
}
function steps(world: JellyWorld, count: number, grab: GrabState | null = null, reduced = true) {
  for (let i = 0; i < count; i++) world.step(grab, reduced);
}
function pair(mode: "off" | "contact" | "slow" = "contact") {
  const w = new JellyWorld();
  w.configure({ fusionMode: mode, preserveLetters: 1, melt: 0 });
  const a = w.spawn("O", DEFAULT_FLAVOR, true)!,
    b = w.spawn("O", "blueberry", true)!;
  a.px = -0.0355;
  b.px = 0.0355;
  a.py = b.py = 0.045;
  a.asleep = b.asleep = true;
  return { w, a, b };
}
const repeats = new JellyWorld();

// The same rest-space grab must behave identically after turning the body.
function rotatedGrab(yaw: number, pull: boolean, squash = 1) {
  const world = new JellyWorld();
  const body = world.spawnBlob(DEFAULT_FLAVOR, true)!;
  body.mascot = true;
  body.cage = body.makeCage();
  body.px = 0;
  body.py = 0.2;
  body.pz = 0;
  body.scale = 1;
  body.scaleV = 0;
  body.vx = body.vy = body.vz = 0;
  body.squash = squash;
  body.squashV = 0;
  body.yaw = yaw;
  const hit = worldAnchor(body.toSample(), [0.012, 0.008, 0.016]);
  world.beginGrab(body.id, ...hit);
  const offset = yawWorldXZ(pull ? 0.025 : 0, pull ? 0.012 : 0, yaw);
  const grab: GrabState = {
    bodyId: body.id,
    targetX: hit[0] + offset[0],
    targetY: hit[1],
    targetZ: hit[2] + offset[1],
    velX: 0,
    velY: 0,
    velZ: 0,
  };
  world.step(grab, false);
  return body;
}
for (const yaw of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
  const held = rotatedGrab(yaw, false);
  close(Math.hypot(held.px, held.py - 0.2, held.pz), 0, 1e-9, `stationary grab does not shift a body at yaw ${yaw}`);
  for (const squash of [1, 0.7, 1.3]) {
    const reference = rotatedGrab(0, true, squash),
      turned = rotatedGrab(yaw, true, squash);
    const expected = yawWorldXZ(reference.px, reference.pz, yaw);
    close(turned.px, expected[0], 1e-9, "grab centre is rotation-equivariant (x)");
    close(turned.pz, expected[1], 1e-9, "grab centre is rotation-equivariant (z)");
    turned.cage.displacements.forEach((value, i) =>
      close(value, reference.cage.displacements[i]!, 1e-9, "local deformation follows the rotated grab"),
    );
  }
}
for (const char of "JELLYAAAA") repeats.spawn(char, DEFAULT_FLAVOR, true);
assert(
  repeats.bodies.map((b) => b.char).join("") === "JELLYAAAA",
  "rapid identical letters are never debounced in world",
);
assert(!repeats.spawn("💥", DEFAULT_FLAVOR, true), "unsupported glyph does not corrupt world");

const sleeping = new JellyWorld();
const sleepy = sleeping.spawn("O", DEFAULT_FLAVOR, false)!;
steps(sleeping, 2400, null, false);
assert(sleepy.asleep, "unmanipulated letter eventually sleeps");
const beforeSleep = JSON.stringify(sleeping.samples());
steps(sleeping, 1200, null, false);
assert(JSON.stringify(sleeping.samples()) === beforeSleep, "resting sample has no perpetual idle wobble");

const { w, a, b } = pair();
const contact = surfaceContact(a.toSample(), b.toSample());
assert(contact.gap < 0.003, `side surfaces contact (${contact.gap})`);
assert(Math.abs(contact.anchorA[0] - a.px) > 0.015, "O anchor is on its outer side, not hole centre");
steps(w, 100);
assert(w.links.length === 1, "sustained contact creates one link");
const existingCage = a.cage;
w.configure({ ...a.config, softness: 0.2 }, [a.id]);
assert(
  w.links.length === 1 && a.cage === existingCage,
  "material updates carrying unchanged geometry preserve cage and adhesion",
);
const bridge = w.tethers()[0]!;
assert(bridge, "growing neck is rendered");
assert(evalDistance(a.px, a.py, a.pz, w.samples(), w.tethers()) > 0.008, "first O hole remains open");
assert(evalDistance(b.px, b.py, b.pz, w.samples(), w.tethers()) > 0.008, "second O hole remains open");
assert(
  Math.abs(bodySdf(bridge.ax, bridge.ay, bridge.az, a.toSample())) < 0.004,
  "bridge anchors remain near actual letter surface",
);

// Runtime rupture with the actual tether, then forced recontact during cooldown.
a.px = -0.2;
b.px = 0.2;
a.asleep = b.asleep = true;
steps(w, 80);
assert(w.links.length === 0, "runtime stretched bridge breaks after timed damage");
a.px = -0.0355;
b.px = 0.0355;
a.vx = b.vx = a.vy = b.vy = a.vz = b.vz = 0;
a.asleep = b.asleep = true;
steps(w, 36);
assert(w.links.length === 0, "recently broken surfaces cannot instantly reconnect");
steps(w, 220);
assert(w.links.length === 1, "reconnection possible after hysteresis");

const disabled = pair("off");
disabled.a.px = -0.02;
disabled.b.px = 0.02;
const distanceBefore = Math.abs(disabled.a.px - disabled.b.px);
steps(disabled.w, 60);
assert(disabled.w.links.length === 0 && disabled.w.tethers().length === 0, "fusion off disables physical links");
assert(Math.abs(disabled.a.px - disabled.b.px) > distanceBefore, "collision remains active when fusion is off");
assert(
  disabled.w.samples().every((s) => s.shapeBlend === 0),
  "fusion off uses hard union",
);
const slow = pair("slow");
steps(slow.w, 50);
assert(slow.w.links.length === 0, "slow fusion waits for maintained contact");
steps(slow.w, 150);
assert(slow.w.links.length === 1, "slow fusion starts after hold");
slow.w.configure({ fusionMode: "off" });
assert(slow.w.links.length === 0, "switching fusion off drops old links");

const checkpoint = w.snapshot(),
  serialized = JSON.stringify(checkpoint);
a.px = 4;
w.configure({ softness: 0.9, size: 2 });
w.removeBodies([b.id]);
w.restore(checkpoint);
assert(
  JSON.stringify(w.snapshot()) === serialized,
  "snapshot restores bodies, cages, links, configuration, timers and IDs",
);
checkpoint.bodies[0]!.px = 999;
assert(w.bodies[0]!.px !== 999, "restoration owns its arrays");
const grabbed = w.bodies[0]!;
w.beginGrab(grabbed.id, grabbed.px, grabbed.py, grabbed.pz);
const grab: GrabState = {
  bodyId: grabbed.id,
  targetX: grabbed.px + 0.03,
  targetY: grabbed.py + 0.03,
  targetZ: 0,
  velX: 0.1,
  velY: 0.1,
  velZ: 0,
};
steps(w, 24, grab, false);
w.cancelGrab(grab);
assert(!grabbed.grabbing && grabbed.grabDispX === 0, "pointer cancellation releases grab");

const cage = createCage(0.035, 0.05, 0.016),
  originalVolume = cageVolume(cage);
for (let i = 0; i < 120; i++)
  stepCage(
    cage,
    PHYS.step,
    { softness: 0.8, preserveLetters: 0.7, melt: 0.1 },
    { point: [0.035, 0.04, 0.016], displacement: [0.03, 0.02, 0] },
  );
assert(cageEnergy(cage) > 0.0001, "grab deforms reduced XPBD cage");
assert(cageVolume(cage) > 0, "cage retains orientation");
close(cageVolume(cage), originalVolume, originalVolume * 0.18, "cage enclosing volume remains bounded");
const grabbedCage = [
  -0.006144158, -0.002057116, 0.001817477, -0.006332467, -0.002675761, 0.001397797, -0.00029755, -0.002582196,
  0.002037325, 0.00896149, 0.004916782, 0.001670017, -0.006491057, -0.001988966, -0.001718921, -0.004974952,
  -0.001979715, -0.001381751, 0.002388014, -0.001345519, -0.00200029, 0.012890681, 0.007712492, -0.001821654,
];
grabbedCage.forEach((value, index) => close(cage.displacements[index]!, value, 1e-9, `grabbed cage node ${index}`));
cage.velocities.forEach((value, index) => close(value, 0, 1e-9, `grabbed cage velocity ${index}`));
for (let i = 0; i < 1800; i++) stepCage(cage, PHYS.step, { softness: 0.8, preserveLetters: 0.7, melt: 0.1 });
assert(cageEnergy(cage) < 0.0001, "released cage relaxes to rest");
assert(cage.displacements.every(Number.isFinite), "cage remains finite");
const accented = new JellyWorld();
const cedilla = accented.spawn("Ç", DEFAULT_FLAVOR, true)!;
steps(accented, 240);
const descender = glyphVerticalBounds("Ç")[0] * 0.084 - 0.0045;
assert(cedilla.py + descender >= -0.0001, "French cedilla rests above the floor");
assert(
  bodyHalfHeight(cedilla.toSample()) > bodyHalfHeight({ ...cedilla.toSample(), char: "C" }),
  "cedilla extent changes floor contact",
);
assert(glyphVerticalBounds("É")[1] > 0.7, "accented glyph bounds include acute accent");
const mascotWorld = new JellyWorld();
const mascot = mascotWorld.spawnBlob(DEFAULT_FLAVOR, true)!;
mascot.mascot = true;
mascot.cage = mascot.makeCage();
const sphere = new JellyWorld();
const blob = sphere.spawnBlob(DEFAULT_FLAVOR, true)!;
assert(
  mascot.cage.halfX > blob.cage.halfX && mascot.cage.halfY > blob.cage.halfY,
  "mascot cage follows the drop, not the sphere",
);
const letter = mascotWorld.spawn("O", DEFAULT_FLAVOR, true)!;
mascot.px = 0;
letter.px = 0.05;
mascot.py = letter.py = 0.045;
mascot.asleep = letter.asleep = true;
steps(mascotWorld, 160);
assert(mascotWorld.links.length >= 1, "a mascot fuses with a letter it walks into");
const stroll = new JellyWorld();
const walker = stroll.spawnBlob(DEFAULT_FLAVOR, true)!;
walker.mascot = true;
walker.cage = walker.makeCage();
const door = stroll.spawn("E", DEFAULT_FLAVOR, true)!;
door.px = 0;
door.pz = 0;
door.py = bodyHalfHeight(door.toSample()) + 0.002;
door.asleep = true;
walker.px = 0;
walker.pz = 0.12;
walker.py = bodyHalfHeight(walker.toSample()) + 0.002;
walker.vx = walker.vy = walker.vz = 0;
walker.asleep = false;
for (let i = 0; i < 500; i++) {
  applyWalk(walker, { x: 0, z: -1 }, false, stroll.grounded(walker), PHYS.step);
  stroll.step(null, true);
  if (stroll.links.length >= 1) break;
}
assert(stroll.links.length >= 1, "walking through a letter fuses");
function exploreFrame(world: JellyWorld, body: typeof walker, walk: { x: number; z: number }) {
  applyWalk(body, walk, false, world.grounded(body), 1 / 60);
  let acc = 1 / 60,
    n = 0;
  while (acc >= PHYS.step - 1e-10 && n < PHYS.maxSubsteps) {
    world.step(null, false);
    acc -= PHYS.step;
    n++;
  }
}
function faceApproach(char: string) {
  const world = new JellyWorld();
  const gel = {
    fusionMode: "contact" as const,
    softness: 0.6,
    adhesion: 0.55,
    melt: 0.35,
    preserveLetters: 0.8,
    size: 1,
    thickness: 1,
    roundness: 1,
  };
  world.configure(gel);
  const hero = world.spawnBlob(DEFAULT_FLAVOR, true)!;
  hero.mascot = true;
  hero.cage = hero.makeCage();
  const glyph = world.spawn(char, DEFAULT_FLAVOR, true)!;
  world.configure(gel, [hero.id, glyph.id]);
  glyph.px = 0;
  glyph.pz = 0;
  glyph.py = bodyHalfHeight(glyph.toSample()) + 0.002;
  hero.px = 0;
  hero.pz = 0.14;
  hero.py = bodyHalfHeight(hero.toSample()) + 0.002;
  hero.vx = hero.vy = hero.vz = 0;
  let linked = -1,
    minFront = Infinity,
    radius = 0;
  // A brief touch (well under GRAFT_SECONDS) stays a joint that walking back breaks.
  for (let i = 0; i < 300 && !(linked >= 0 && i - linked >= 48); i++) {
    exploreFrame(world, hero, { x: 0, z: -1 });
    if (world.links.length && linked < 0) linked = i;
    if (linked >= 0) minFront = Math.min(minFront, hero.pz - glyph.pz);
    for (const tether of world.tethers()) radius = Math.max(radius, tether.radius);
  }
  assert(linked >= 0 && linked <= 120, `${char} face links within 2s (${linked})`);
  assert(minFront > 0.045, `${char} stays against the near face (${minFront})`);
  assert(radius >= 0.006, `${char} neck stays readable (${radius})`);
  for (let i = 0; i < 200; i++) exploreFrame(world, hero, { x: 0, z: 1 });
  assert(world.links.length === 0, `${char} walking back separates the joint`);
  assert(hero.pz > 0.08, `${char} separation leaves the letter (${hero.pz})`);
  // Pressed against it long enough, the letter becomes part of the mascot and follows it back.
  for (let i = 0; i < 360; i++) exploreFrame(world, hero, { x: 0, z: -1 });
  assert(
    world.links.some((link) => link.graft),
    `${char} held against the mascot becomes a chimera`,
  );
  // Turning to walk back swings the part around with the body; it stays at the same distance.
  const gap = Math.hypot(hero.px - glyph.px, hero.pz - glyph.pz),
    start = hero.pz;
  for (let i = 0; i < 120; i++) exploreFrame(world, hero, { x: 0, z: 1 });
  assert(
    world.links.length === 1 &&
      hero.pz > start + 0.05 &&
      Math.abs(Math.hypot(hero.px - glyph.px, hero.pz - glyph.pz) - gap) < 0.004,
    `${char} grafted letter walks back with the mascot`,
  );
}
faceApproach("O");
faceApproach("B");
const twoFaces = new JellyWorld();
const faceA = twoFaces.spawnBlob(DEFAULT_FLAVOR, true)!;
faceA.mascot = true;
faceA.cage = faceA.makeCage();
const faceB = twoFaces.spawnBlob(DEFAULT_FLAVOR, true)!;
faceB.mascot = true;
faceB.cage = faceB.makeCage();
faceA.px = 0;
faceB.px = 0.05;
faceA.py = faceB.py = 0.045;
faceA.asleep = faceB.asleep = true;
steps(twoFaces, 160);
assert(!twoFaces.links.some((link) => link.graft), "two mascots touching briefly are not yet one creature");
steps(twoFaces, 480);
assert(
  twoFaces.links.some((link) => link.graft) && faceA.mascot && faceB.mascot,
  "two mascots left touching become one chimera and keep both faces",
);
const snapshots = [];
for (const hz of [30, 60, 120]) {
  const world = new JellyWorld();
  world.spawn("O", DEFAULT_FLAVOR, false);
  const clock = new FixedStepper();
  for (let i = 0; i < hz * 2; i++) clock.advance(1 / hz, () => world.step(null, false));
  snapshots.push(world.snapshot());
}
for (const other of snapshots.slice(1)) {
  close(other.time, snapshots[0]!.time, PHYS.step * 0.1, "fixed simulation time independent of display Hz");
  close(other.bodies[0]!.py, snapshots[0]!.bodies[0]!.py, 0.00001, "physics agrees across 30/60/120 Hz");
}
const defaults = new JellyWorld();
const prior = defaults.spawn("O", DEFAULT_FLAVOR, true)!;
defaults.configureDefaults({ softness: 0.9 });
const next = defaults.spawn("O", DEFAULT_FLAVOR, true)!;
assert(
  prior.config.softness !== 0.9 && next.config.softness === 0.9,
  "default configuration changes affect only future insertions",
);

function bouncePeaks(height: number, mascot = false): number[] {
  const world = new JellyWorld();
  const body = world.spawnBlob(DEFAULT_FLAVOR, true)!;
  if (mascot) {
    body.mascot = true;
    body.cage = body.makeCage();
  }
  body.px = 0;
  body.pz = 0;
  body.py = height;
  body.vx = body.vy = body.vz = 0;
  body.asleep = false;
  const peaks: number[] = [];
  let rising = false;
  for (let i = 0; i < 2400; i++) {
    const previous = body.py;
    world.step(null, true);
    const half = bodyHalfHeight(body.toSample());
    assert(body.py - half >= -0.0008, "drop never crosses the floor");
    if (body.py > previous + 1e-6) rising = true;
    if (rising && body.py < previous - 1e-6) {
      peaks.push(previous);
      rising = false;
    }
  }
  return peaks;
}
for (const height of [0.14, 0.24, 0.36]) {
  const peaks = bouncePeaks(height);
  assert(peaks.length >= 2, `drop from ${height} produces successive bounces`);
  assert(peaks[1]! < peaks[0]! - 0.002, `bounce energy decays from ${height}`);
  const mascotPeaks = bouncePeaks(height, true);
  assert(mascotPeaks.length >= 2, `mascot drop from ${height} produces successive bounces`);
  assert(mascotPeaks[1]! < mascotPeaks[0]! - 0.002, `mascot bounce energy decays from ${height}`);
}
const throws = new JellyWorld();
const thrown = throws.spawnBlob(DEFAULT_FLAVOR, true)!;
for (let n = 0; n < 30; n++) {
  thrown.px = 0;
  thrown.pz = 0;
  thrown.py = 0.2;
  thrown.vx = thrown.vy = thrown.vz = 0;
  thrown.asleep = false;
  throws.endGrab({ bodyId: thrown.id, targetX: 0, targetY: 0.2, targetZ: 0, velX: 0.18, velY: 0.48, velZ: -0.05 });
  assert(thrown.vy <= 0.53, "release velocity is capped");
  for (let i = 0; i < 700; i++) {
    throws.step(null, true);
    assert(thrown.py - bodyHalfHeight(thrown.toSample()) >= -0.0008, "thrown body stays above the floor");
    assert(Number.isFinite(thrown.px + thrown.py + thrown.pz), "throw remains finite");
  }
}
function collect(world: JellyWorld): BodyEvent["type"][] {
  const kinds: BodyEvent["type"][] = [];
  world.onBodyEvent = (event) => kinds.push(event.type);
  return kinds;
}
const grabWorld = new JellyWorld();
const held = grabWorld.spawnBlob(DEFAULT_FLAVOR, true)!;
const grabKinds = collect(grabWorld);
grabWorld.beginGrab(held.id, held.px, held.py, held.pz);
assert(grabKinds.includes("grab"), "beginGrab emits grab");
const squashBefore = held.squashV;
grabWorld.endGrab({
  bodyId: held.id,
  targetX: held.px,
  targetY: held.py + 0.08,
  targetZ: held.pz,
  velX: 0,
  velY: 0.4,
  velZ: 0,
});
assert(held.vy > 0.08 && held.vy <= 0.52, "release keeps upward energy under the cap");
assert(held.squashV > squashBefore, "release elongates on takeoff");
assert(grabKinds.includes("release"), "endGrab emits release");
assert(grabWorld.lastEvent?.type === "release", "lastEvent tracks the latest body event");
const cancelWorld = new JellyWorld();
const cancelled = cancelWorld.spawnBlob(DEFAULT_FLAVOR, true)!;
const cancelKinds = collect(cancelWorld);
cancelWorld.beginGrab(cancelled.id, cancelled.px, cancelled.py, cancelled.pz);
cancelled.vx = 0.4;
cancelled.vy = 0.5;
cancelled.vz = 0.1;
cancelWorld.cancelGrab({ bodyId: cancelled.id, targetX: 0, targetY: 0.2, targetZ: 0, velX: 0.4, velY: 0.5, velZ: 0.1 });
assert(cancelled.vx === 0 && cancelled.vy === 0 && cancelled.vz === 0, "cancelGrab does not launch");
assert(!cancelKinds.includes("release"), "cancelGrab does not emit release");
const dropWorld = new JellyWorld();
const falling = dropWorld.spawnBlob(DEFAULT_FLAVOR, false)!;
falling.px = 0;
falling.pz = 0;
falling.py = 0.24;
falling.vx = falling.vy = falling.vz = 0;
falling.asleep = false;
const dropKinds = collect(dropWorld);
for (let i = 0; i < 3600; i++) {
  dropWorld.step(null, false);
  assert(falling.py - bodyHalfHeight(falling.toSample()) >= -0.0008, "drop never crosses the floor");
}
assert(dropKinds.includes("impact"), "landing emits impact");
assert(dropKinds.includes("settled"), "sleep emits settled");
assert(Math.abs(falling.px) < 0.01 && Math.abs(falling.pz) < 0.01, "settled drop has no permanent drift");
const wedge = solidFromPosition("ramp", "ramp", [0, 0.028, 0]);
close(
  heightOnSolid(wedge, wedge.px - wedge.hx, wedge.pz) ?? 99,
  wedge.py - wedge.hy,
  1e-6,
  "ramp starts on its low edge",
);
close(heightOnSolid(wedge, wedge.px, wedge.pz) ?? 99, wedge.py, 1e-6, "ramp midpoint matches the linear slope");
close(
  heightOnSolid(wedge, wedge.px + wedge.hx, wedge.pz) ?? 99,
  wedge.py + wedge.hy,
  1e-6,
  "ramp ends on its high edge",
);
const lipWorld = new JellyWorld();
const climber = lipWorld.spawnBlob(DEFAULT_FLAVOR, true)!;
climber.mascot = true;
climber.cage = climber.makeCage();
climber.px = -0.22;
climber.pz = 0;
climber.py = bodyHalfHeight(climber.toSample()) + 0.002;
climber.vx = climber.vy = climber.vz = 0;
lipWorld.solids = [solidFromPosition("lip", "ramp", [-0.08, 0.028, 0])];
let climbPeak = climber.py;
for (let i = 0; i < 400; i++) {
  exploreFrame(lipWorld, climber, { x: 1, z: 0 });
  if (climber.py > climbPeak) climbPeak = climber.py;
}
assert(climber.px > lipWorld.solids[0]!.px, `a walk crosses the ramp (${climber.px})`);
assert(climbPeak > bodyHalfHeight(climber.toSample()) + 0.02, `a walk rises on the ramp (${climbPeak})`);
const emptyAir = raycastSolid(-0.05, 0.03, -0.2, 0, 0, 1, [wedge], 2);
assert(!emptyAir, "a ray through the empty space above the ramp does not select it");
const onSlope = raycastSolid(0, 0.2, 0, 0, -1, 0, [wedge], 2);
assert(onSlope && Math.abs(onSlope.y - wedge.py) < 1e-3, "a downward ray hits the ramp slope");
const platform = new JellyWorld();
const rider = platform.spawnBlob(DEFAULT_FLAVOR, true)!;
platform.solids = [solidFromPosition("block", "block", [0, 0.04, 0])];
rider.px = 0;
rider.pz = 0;
rider.py = 0.18;
rider.vx = rider.vy = rider.vz = 0;
steps(platform, 400, null, true);
assert(rider.py > 0.06, "blob rests on a block instead of the floor");
assert(platform.grounded(rider), "block counts as support for a jump");
const perch = new JellyWorld();
const riderMascot = perch.spawnBlob(DEFAULT_FLAVOR, true)!;
riderMascot.mascot = true;
riderMascot.cage = riderMascot.makeCage();
const perchLetter = perch.spawn("O", DEFAULT_FLAVOR, true)!;
perchLetter.px = 0;
perchLetter.pz = 0;
perchLetter.py = bodyHalfHeight(perchLetter.toSample()) + 0.002;
perchLetter.asleep = true;
riderMascot.px = 0.02;
riderMascot.pz = 0;
riderMascot.py = perchLetter.py + bodyHalfHeight(perchLetter.toSample()) + bodyHalfHeight(riderMascot.toSample());
riderMascot.vx = riderMascot.vy = riderMascot.vz = 0;
assert(perch.grounded(riderMascot), "a letter under the mascot counts as jump support");
const hop = new JellyWorld();
const hopper = hop.spawnBlob(DEFAULT_FLAVOR, true)!;
hopper.mascot = true;
hopper.cage = hopper.makeCage();
const pad = hop.spawn("E", DEFAULT_FLAVOR, true)!;
pad.px = 0;
pad.pz = 0;
pad.py = bodyHalfHeight(pad.toSample()) + 0.002;
pad.asleep = true;
hopper.px = 0.01;
hopper.pz = 0;
hopper.py = pad.py + bodyHalfHeight(pad.toSample()) + bodyHalfHeight(hopper.toSample());
hopper.vx = hopper.vy = hopper.vz = 0;
applyWalk(hopper, { x: 0, z: 0 }, true, hop.grounded(hopper), 0.016);
assert(hopper.vy === EXPLORE_JUMP, "a grounded letter hop uses the explore impulse");
let peak = hopper.py;
for (let i = 0; i < 900; i++) {
  hop.step(null, true);
  if (hopper.py > peak) peak = hopper.py;
  if (i > 40 && hop.grounded(hopper) && hopper.vy <= 0.02) break;
}
assert(peak > hopper.py + 0.02, "the hop leaves the letter");
assert(hop.grounded(hopper), "the hop lands on support");
assert(hopper.py - bodyHalfHeight(hopper.toSample()) > 0.03, "the hop lands on the letter, not the floor");
assert(hop.links.length === 0, "a hop onto a letter does not fuse");
const bounceTarget = new JellyWorld();
const jumper = bounceTarget.spawnBlob(DEFAULT_FLAVOR, true)!;
jumper.py = 0.05;
bounceTarget.bounce([jumper.id], 0.62);
assert(jumper.vy >= 0.62, "Faire rebondir applies an upward impulse");

{
  // A grounded mascot crouches, then leaves; the crouch is part of the checkpoint.
  const crouchWorld = new JellyWorld();
  const mascot = crouchWorld.spawnBlob(DEFAULT_FLAVOR, true)!;
  mascot.mascot = true;
  mascot.cage = mascot.makeCage();
  mascot.px = mascot.pz = 0;
  mascot.py = bodyHalfHeight(mascot.toSample());
  mascot.vy = 0;
  crouchWorld.bounce([mascot.id]);
  assert(mascot.windup === BOUNCE_WINDUP && mascot.vy === 0, "the mascot crouches before the impulse");
  assert(mascot.toSample().windup === BOUNCE_WINDUP, "the face sees the crouch");
  crouchWorld.bounce([mascot.id]);
  assert(mascot.windup === BOUNCE_WINDUP, "a second press during the crouch does not stack");
  const pending = crouchWorld.snapshot();
  let minSquash = 1,
    steps = 0;
  while (mascot.windup > 0 && steps < 200) {
    crouchWorld.step(null, false);
    minSquash = Math.min(minSquash, mascot.squash);
    steps++;
  }
  assert(minSquash < 0.9, "the crouch visibly compresses the body");
  assert(Math.abs(steps * PHYS.step - BOUNCE_WINDUP) <= PHYS.step * 1.01, "the impulse leaves after the crouch");
  assert(mascot.vy > 0.5, "the crouch ends in the same bounce impulse");
  crouchWorld.restore(pending);
  const restored = crouchWorld.bodies[0]!;
  assert(restored.windup === BOUNCE_WINDUP, "undo/replay checkpoints keep a pending crouch");
  crouchWorld.step(null, true);
  assert(restored.windup === 0 && restored.vy > 0.5, "reduced motion skips the crouch but keeps the bounce");
  crouchWorld.restore(pending);
  const held = crouchWorld.bodies[0]!;
  held.grabbing = true;
  crouchWorld.step(null, false);
  assert(held.windup === 0 && held.vy < 0.3, "grabbing during the crouch cancels the bounce");
}

{
  // A letter dropped on a mascot's top is swallowed; a side bump is not.
  const feed = (dx: number, height: number, grabbed = false) => {
    const world = new JellyWorld();
    const mascot = world.spawnBlob(DEFAULT_FLAVOR, true)!;
    mascot.mascot = true;
    mascot.cage = mascot.makeCage();
    mascot.px = mascot.pz = 0;
    mascot.py = bodyHalfHeight(mascot.toSample());
    const letter = world.spawn("A", "strawberry", true)!;
    letter.px = dx;
    letter.pz = 0;
    letter.py = height;
    letter.vx = letter.vy = letter.vz = 0;
    letter.grabbing = grabbed;
    const events: BodyEvent[] = [];
    world.onBodyEvent = (event) => events.push(event);
    return { world, mascot, letter, events };
  };
  const top = feed(0, 0.16);
  let steps = 0;
  while (!top.events.some((e) => e.type === "gulp") && steps < 2400) {
    top.world.step(null, false);
    steps++;
  }
  const gulp = top.events.find((e) => e.type === "gulp");
  assert(
    gulp?.id === top.mascot.id && gulp.letter === top.letter.id && top.mascot.toSample().gulp! > 0.9,
    "a letter landing on top starts a gulp",
  );
  const pending = top.world.snapshot();
  let swallowSteps = 0;
  while (!top.events.some((e) => e.type === "swallow") && swallowSteps < 2400) {
    top.world.step(null, false);
    swallowSteps++;
  }
  assert(
    Math.abs(swallowSteps * PHYS.step - SWALLOW_SECONDS) <= PHYS.step * 2,
    "the letter goes down in the swallow time",
  );
  assert(
    top.world.bodies.includes(top.letter) && top.letter.toSample().slurp >= 0.98,
    "the swallowed letter is hidden but kept until the document removes it",
  );
  assert(
    Math.hypot(top.letter.px - top.mascot.px, top.letter.pz - top.mascot.pz) < 0.01,
    "the letter is drawn into the body",
  );
  for (let i = 0; i < 240; i++) top.world.step(null, false);
  assert(top.events.filter((e) => e.type === "swallow").length === 1, "one swallow event per letter");
  top.world.restore(pending);
  assert(
    top.world.bodies.find((b) => b.char === "A")!.swallowedBy === top.mascot.id,
    "checkpoints keep a swallow in progress",
  );
  const side = feed(0.11, 0.05);
  for (let i = 0; i < 1200; i++) side.world.step(null, false);
  assert(!side.events.some((e) => e.type === "gulp"), "a letter beside the mascot is not eaten");
  const held = feed(0, 0.16, true);
  for (let i = 0; i < 600; i++)
    held.world.step(
      { bodyId: held.letter.id, targetX: 0, targetY: 0.16, targetZ: 0, velX: 0, velY: 0, velZ: 0 },
      false,
    );
  assert(!held.events.some((e) => e.type === "gulp"), "a held letter is never eaten");
}

console.log(
  "verify-physics: ok (repeat input, rest, surface contact, local fusion, runtime rupture, cooldown, modes, checkpoint, XPBD, bounce, crouch, swallow)",
);
