import { ExploreInput, walkVector } from "../src/explore.ts";
import { walkRecordingDelta } from "../src/explore-session.ts";
import { PHYS } from "../src/constants.ts";
import { JellyWorld } from "../src/physics/world.ts";
import { releaseMascotControl } from "../src/physics/mascot-control.ts";
import { SALON_WALLS, SALON_FURNITURE, sceneSolids } from "../src/physics/scene-solids.ts";
import { bodyHalfHeight } from "../src/sdf/field.ts";
import { solidFromPosition } from "../src/physics/solids.ts";
import { GestureRecorder, ReplayClock, parseClip, serializeClip } from "../src/services/recording.ts";
import { HybridEngine } from "../src/engines/hybrid.ts";
import * as THREE from "three/webgpu";
import { createDefaultDocument } from "../src/app/scene.ts";

let assertions = 0;
function assert(value: unknown, message: string): asserts value {
  assertions++;
  if (!value) throw new Error(message);
}
const key = (key: string, code: string, repeat = false) => ({ key, code, repeat }) as KeyboardEvent;
const input = new ExploreInput();
input.enabled = true;
input.down(key("Z", "KeyW"));
input.down(key("Shift", "ShiftLeft"));
input.down(key("Shift", "ShiftRight"));
assert(input.buttons().forward && input.buttons().run, "AZERTY uppercase Z still advances while running");
input.up(key("Shift", "ShiftLeft"));
assert(input.buttons().run, "the other held Shift keeps running");
input.up(key("z", "KeyW"));
assert(!input.buttons().forward, "releasing Shift before Z cannot leave movement stuck");
input.up(key("Shift", "ShiftRight"));
assert(!input.buttons().run, "releasing both Shift keys stops running");
input.down(key("z", "KeyW"));
input.down(key("ArrowUp", "ArrowUp"));
input.up(key("z", "KeyW"));
assert(input.buttons().forward, "releasing one forward alias preserves the other");
input.clear();
assert(!input.buttons().forward && !input.buttons().run, "blur/pause cleanup releases every control");

function fixture() {
  const world = new JellyWorld(),
    body = world.spawnBlob("blueberry", true);
  body.mascot = true;
  body.config.fusionMode = "off";
  body.cage = body.makeCage();
  body.px = body.pz = 0;
  body.py = bodyHalfHeight(body.toSample());
  return { world, body };
}
function tick(world: JellyWorld, seconds: number) {
  for (let i = 0; i < Math.round(seconds / PHYS.step); i++) world.step(null, false);
}
function travel(running: boolean, diagonal = false) {
  const { world, body } = fixture();
  const vector = walkVector({ forward: true, back: false, left: false, right: diagonal }, 0, -1);
  body.control = { ...vector, running, jump: false };
  tick(world, 1.5);
  return Math.hypot(body.px, body.pz);
}
assert(travel(true) > travel(false) * 1.7, "Maj increases actual ground travel after friction");
assert(Math.abs(travel(true, true) / travel(true) - 1) < 0.02, "diagonal running has no speed advantage");
const jumping = fixture();
jumping.body.control = { x: 0, z: 0, running: false, jump: true };
tick(jumping.world, 0.15);
assert(jumping.body.py > 0.1, "Space launches an actual grounded jump");
tick(jumping.world, 1);
assert(jumping.body.py < 0.07 && !jumping.body.control?.jump, "a held jump is consumed once and lands");

function wallFixture() {
  const f = fixture();
  f.world.solids = [{ id: "wall", kind: "block", px: 0, py: 0.22, pz: -0.08, hx: 0.3, hy: 0.22, hz: 0.008 }];
  f.body.control = { x: 0, z: -1, running: false, jump: false };
  return f;
}
const climbing = wallFixture();
tick(climbing.world, 1.4);
assert(climbing.body.climbing && climbing.body.py > 0.12, `walking into a wall climbs it: y=${climbing.body.py}`);
climbing.body.control!.z = 0;
const heldY = climbing.body.py;
tick(climbing.world, 0.5);
assert(Math.abs(climbing.body.py - heldY) < 0.002, "no input holds the mascot against gravity");
climbing.body.control!.x = 1;
const heldX = climbing.body.px;
tick(climbing.world, 0.3);
assert(
  climbing.body.px > heldX + 0.03 && Math.abs(climbing.body.py - heldY) < 0.002,
  "strafe traverses the wall without falling",
);
climbing.body.control!.x = 0;
climbing.body.control!.jump = true;
tick(climbing.world, 0.08);
assert(
  !climbing.body.climbing && climbing.body.vy > 0.3 && climbing.body.vz > 0,
  "wall jump detaches upward and outward",
);
assert(climbing.body.climbCooldown > 0, "wall jumps cannot immediately reattach");
const retreat = wallFixture();
tick(retreat.world, 1.4);
retreat.body.control!.z = 1;
tick(retreat.world, 0.1);
assert(!retreat.body.climbing && retreat.body.vy < 0 && retreat.body.vz > 0, "backing away releases the wall");
const exit = wallFixture();
tick(exit.world, 1.4);
const exitY = exit.body.py;
releaseMascotControl(exit.body);
tick(exit.world, 0.3);
assert(!exit.body.climbing && !exit.body.control && exit.body.py < exitY - 0.01, "leaving embodiment restores gravity");
const dry = wallFixture();
dry.body.config.adhesion = 0;
tick(dry.world, 2);
assert(!dry.body.climbing && dry.body.py < 0.07, "a nonsticky material cannot climb");
const removed = wallFixture();
tick(removed.world, 1.4);
removed.world.solids = [];
tick(removed.world, 0.1);
assert(!removed.body.climbing && removed.body.vy < 0, "removed walls cannot leave invisible grip");
const sleeper = wallFixture();
sleeper.body.control = null;
tick(sleeper.world, 5);
sleeper.body.control = { x: 0, z: -1, running: false, jump: false };
tick(sleeper.world, 1.4);
assert(sleeper.body.climbing && sleeper.body.py > 0.12, "a settled sleeping mascot wakes and climbs on new input");

const block = fixture();
block.world.solids = [solidFromPosition("block", "block", [0, 0.032, -0.08])];
block.body.control = { x: 0, z: -1, running: false, jump: false };
let supportedOnBlock = false;
for (let i = 0; i < 432; i++) {
  block.world.step(null, false);
  if (block.body.pz < -0.04 && block.body.py > 0.08 && block.world.grounded(block.body)) supportedOnBlock = true;
}
assert(supportedOnBlock && block.body.pz < -0.13, "the mascot climbs the lip, stands on the block and walks across it");
const pole = fixture();
pole.world.solids = [solidFromPosition("pole", "post", [0, 0.06, -0.07])];
pole.body.control = { x: 0, z: -1, running: false, jump: false };
let climbedPole = false;
for (let i = 0; i < Math.round(0.9 / PHYS.step); i++) {
  pole.world.step(null, false);
  climbedPole ||= !!pole.body.climbing && pole.body.py > 0.06;
}
assert(climbedPole, "circular posts can be climbed");

const salon = fixture();
salon.world.solids = SALON_WALLS.map((wall) => ({ ...wall }));
salon.body.px = 0.4;
salon.body.pz = -0.35;
salon.body.control = { x: 0, z: -1, running: false, jump: false };
tick(salon.world, 1.5);
assert(
  salon.body.climbing?.id === "salon:back" && salon.body.py > 0.15 && salon.body.pz > -0.417,
  "the visible salon back wall is solid and climbable",
);
const snapshot = salon.world.snapshot();
salon.world.step(null, false);
salon.world.restore(snapshot);
assert(salon.world.bodies[0]!.climbing?.id === "salon:back", "checkpoints preserve wall grip");
const doc = createDefaultDocument();
assert(
  sceneSolids({ ...doc, floor: "salon", objects: [] }).length === SALON_WALLS.length + SALON_FURNITURE.length,
  "salon activates its wall and furniture collisions",
);
assert(sceneSolids({ ...doc, floor: "plain", objects: [] }).length === 0, "other floors have no invisible salon walls");

const recorder = new GestureRecorder({});
recorder.record({ type: "walk", objectId: "hero", x: 0, z: -1 }, 0);
recorder.record({ type: "walk", objectId: "hero", x: 0, z: -1, running: true }, 10);
recorder.record({ type: "walk", objectId: "hero", x: 0, z: -1, running: true }, 20);
recorder.record({ type: "walk", objectId: "hero", x: 0, z: 0 }, 30);
recorder.record({ type: "walk", objectId: "hero", x: 0, z: 0, active: false }, 40);
const clip = parseClip(serializeClip(recorder.finish(50)));
assert(clip.events.length === 4, "clips retain speed changes and release, and deduplicate held input");
assert(
  walkRecordingDelta("0,-1", { x: 0, z: -1, running: true }).emit?.running,
  "Maj changes are recorded even in the same direction",
);
// Restore the real pre-control v1 shape, rather than a hand-written approximation.
const legacy = fixture().world.snapshot();
for (const data of legacy.bodies) {
  for (const field of ["control", "climbing", "climbCooldown"] as const) delete (data as Partial<typeof data>)[field];
}
const restored = new JellyWorld();
restored.restore(legacy);
tick(restored, 0.1);
assert(
  restored.bodies[0]!.control === null &&
    restored.bodies[0]!.climbing === null &&
    restored.bodies[0]!.climbCooldown === 0,
  "old snapshots default all control fields",
);
for (const adhesion of [0, 0.05]) {
  const f = wallFixture();
  f.body.config.adhesion = adhesion;
  tick(f.world, 1.5);
  assert(!f.body.climbing, `adhesion ${adhesion} excludes climbing`);
}
const ramp = fixture();
ramp.world.solids = [solidFromPosition("ramp", "ramp", [0, 0.028, -0.08])];
ramp.body.control = { x: 0, z: -1, running: false, jump: false };
tick(ramp.world, 2);
assert(!ramp.body.climbing, "ramps never attach");
const wet = wallFixture();
wet.world.setBasin(true);
wet.body.py = 0.065;
tick(wet.world, 0.5);
assert(!wet.body.climbing, "submerged mascots swim instead of climbing");
const freeze = wallFixture();
tick(freeze.world, 1.4);
const frozen = JSON.stringify(freeze.world.snapshot());
// A paused frame never calls world.step; sampling is read-only.
for (let i = 0; i < 120; i++) freeze.world.samples();
assert(
  JSON.stringify(freeze.world.snapshot()) === frozen,
  "paused presentations cannot advance wall grip or the world",
);
tick(freeze.world, 0.1);
assert(freeze.body.py > JSON.parse(frozen).bodies[0].py, "climbing resumes after pause");

// Actual production accumulator + production clip clock, including a wall jump.
const replayDoc = createDefaultDocument();
replayDoc.objects = [
  {
    id: "hero",
    char: "blob",
    mascot: true,
    flavor: "blueberry",
    recipeId: "jelly",
    position: [0, 0.035, 0],
    geometry: { ...replayDoc.defaults.geometry },
    parameters: { ...replayDoc.defaults.parameters },
  },
  {
    id: "wall",
    char: "blob",
    prop: "block",
    flavor: "blueberry",
    recipeId: "jelly",
    position: [0, 0.22, -0.08],
    geometry: { ...replayDoc.defaults.geometry, size: 4 },
    parameters: { ...replayDoc.defaults.parameters },
  },
];
const tenSeconds = new GestureRecorder(replayDoc);
tenSeconds.record({ type: "walk", objectId: "hero", x: 0, z: -1, running: true }, 0);
tenSeconds.record({ type: "walk", objectId: "hero", x: 0, z: 0 }, 1600);
tenSeconds.record({ type: "jump", objectId: "hero" }, 2000);
tenSeconds.record({ type: "walk", objectId: "hero", x: 1, z: 0, running: true }, 2500);
tenSeconds.record({ type: "walk", objectId: "hero", x: 0, z: 0, active: false }, 4000);
const recorded = parseClip(serializeClip(tenSeconds.finish(10000)));
async function replay(hz: number) {
  const material = new THREE.MeshBasicMaterial(),
    engine = new HybridEngine(material, () => false);
  engine.load(replayDoc);
  // Use the same tall-wall contact as the CPU fixture; the GPU is not needed.
  engine.world.solids = wallFixture().world.solids;
  const hero = engine.world.bodies[0]!;
  let gripSeen = false,
    jumpSeen = false;
  const clock = new ReplayClock(recorded, {
    apply(intent) {
      if (intent.type === "walk") {
        if (intent.active === false) releaseMascotControl(hero);
        else hero.control = { x: intent.x, z: intent.z, running: intent.running ?? false, jump: false };
      }
      if (intent.type === "jump") hero.control = { x: 0, z: 0, running: false, jump: true };
    },
    step(seconds) {
      engine.step(seconds, null);
      gripSeen ||= !!hero.climbing;
      jumpSeen ||= hero.climbCooldown > 0 && hero.vy > 0;
    },
  });
  const trajectory: number[][] = [];
  for (let i = 1; i <= 10 * hz; i++) {
    await clock.advanceTo((i * 1000) / hz);
    if (i % hz === 0) trajectory.push([hero.px, hero.py, hero.pz]);
  }
  assert(gripSeen && jumpSeen, `${hz} Hz clip actually climbs and jumps away from a wall`);
  engine.dispose();
  material.dispose();
  return trajectory;
}
const reference = await replay(60),
  again = await replay(60);
for (const [label, trajectory] of [
  ["repeat", again],
  ["30 Hz", await replay(30)],
  ["120 Hz", await replay(120)],
] as const) {
  assert(
    trajectory.every((p, i) => p.every((n, k) => Math.abs(n - reference[i]![k]!) <= 1e-6)),
    `${label} trajectory matches at 1e-6`,
  );
}
console.log(`verify-mascot-control: ${assertions} assertions passed`);
