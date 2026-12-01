import { JellyWorld } from "../src/physics/world.ts";
import { cageEnergy } from "../src/physics/cage.ts";
import { bodyHalfHeight } from "../src/sdf/field.ts";
import { DEFAULT_FLAVOR } from "../src/flavors.ts";
import { glanceLocal, surfaceTouch, type GlanceBody } from "../src/gel-touch.ts";
import { jellyCue, jellyPitch, QUIET_IMPACT } from "../src/jelly-sound.ts";

const assert = {
  ok(value: unknown, message: string) {
    if (!value) throw new Error(message);
  },
  equal(actual: unknown, expected: unknown) {
    if (actual !== expected) throw new Error(`Expected ${expected}, got ${actual}`);
  },
};

const right: [number, number, number] = [1, 0, 0];
const up: [number, number, number] = [0, 1, 0];

const level = glanceLocal(0.2, 0, right, up, 0, 1);
assert.ok(
  level !== null && level[0] > 0.9 && Math.abs(level[2]) < 1e-6,
  "a pointer on screen right leans local +X when the camera looks down -Z",
);
const turned = glanceLocal(0.2, 0, right, up, Math.PI / 2, 1);
assert.ok(
  turned !== null && turned[2] > 0.9 && Math.abs(turned[0]) < 1e-6,
  "yaw +π/2 turns that same screen-right lean onto local +Z, the face",
);

const firm = jellyCue("tap", { softness: 0 })!;
const soft = jellyCue("tap", { softness: 1 })!;
assert.ok(firm.from > soft.from + 200, "firm jelly rings higher than soft jelly");
assert.ok(
  firm.seconds < soft.seconds && firm.wobbleDepth < soft.wobbleDepth,
  "soft jelly rings longer and wobbles more",
);
assert.ok(
  jellyPitch({ softness: 0.5, size: 2 }) < jellyPitch({ softness: 0.5, size: 0.5 }),
  "a big jelly sounds lower than a small one",
);
const launch = jellyCue("launch", { softness: 0.5 })!,
  grab = jellyCue("grab", { softness: 0.5 })!;
assert.ok(launch.to > launch.from && grab.to < grab.from, "a launch glides up, a squish glides down");
assert.equal(jellyCue("impact", { softness: 0.5, speed: QUIET_IMPACT * 0.9 }), null);
const gentle = jellyCue("impact", { softness: 0.5, speed: 0.25 })!,
  hard = jellyCue("impact", { softness: 0.5, speed: 1.2 })!;
assert.ok(hard.gain > gentle.gain * 1.8 && hard.from > gentle.from, "a harder landing is louder and starts higher");

function glance(world: JellyWorld, softness = 0.8): GlanceBody {
  const body = world.bodies[0]!;
  body.config.softness = softness;
  return { sample: body.toSample(), screenX: 0, screenY: 0, behind: false, softness };
}

const hoverWorld = new JellyWorld();
hoverWorld.spawn("O", DEFAULT_FLAVOR, true);
const lean = surfaceTouch({
  bodies: [glance(hoverWorld, 0.9)],
  hover: { x: 0.18, y: 0 },
  press: null,
  right,
  up,
  reduced: false,
  imprint: false,
});
assert.ok(
  lean !== null && lean.displacement[0] > 0 && Math.abs(lean.displacement[2]) < 1e-6,
  "hover reach follows screen right",
);
const timid = surfaceTouch({
  bodies: [glance(hoverWorld, 0.05)],
  hover: { x: 0.18, y: 0 },
  press: null,
  right,
  up,
  reduced: false,
  imprint: false,
});
assert.ok(
  lean !== null && timid !== null && Math.hypot(...lean.displacement) > Math.hypot(...timid.displacement),
  "softer jelly reaches farther",
);
assert.ok(
  surfaceTouch({
    bodies: [glance(hoverWorld)],
    hover: { x: 0.02, y: 0 },
    press: null,
    right,
    up,
    reduced: false,
    imprint: false,
  }) === null,
  "a pointer on the centre does not buzz the gel",
);
assert.ok(
  surfaceTouch({
    bodies: [glance(hoverWorld)],
    hover: { x: 0.6, y: 0 },
    press: null,
    right,
    up,
    reduced: false,
    imprint: false,
  }) === null,
  "a distant pointer leaves the gel alone",
);
assert.ok(
  surfaceTouch({
    bodies: [glance(hoverWorld)],
    hover: { x: 0.18, y: 0 },
    press: null,
    right,
    up,
    reduced: true,
    imprint: false,
    stroke: { x: 0.05, y: 0 },
  }) === null,
  "reduced motion skips the ambient lean and the pass",
);

const still = surfaceTouch({
  bodies: [glance(hoverWorld, 0.9)],
  hover: { x: 0.18, y: 0 },
  press: null,
  right,
  up,
  reduced: false,
  imprint: false,
});
const passing = surfaceTouch({
  bodies: [glance(hoverWorld, 0.9)],
  hover: { x: 0.18, y: 0 },
  press: null,
  right,
  up,
  reduced: false,
  imprint: false,
  stroke: { x: -0.05, y: 0 },
});
assert.ok(
  still !== null && passing?.caress === true && passing.displacement[0] > still.displacement[0] + 0.004,
  "a pass deepens the lean and does not fight it",
);
const across = surfaceTouch({
  bodies: [glance(hoverWorld, 0.9)],
  hover: { x: 0.02, y: 0 },
  press: null,
  right,
  up,
  reduced: false,
  imprint: false,
  stroke: { x: 0.05, y: 0 },
});
assert.ok(
  across?.caress === true && across.displacement[0] > 0.008 && Math.abs(across.displacement[2]) < 1e-6,
  "a pass over the centre shoves local +X",
);
const acrossTurned = surfaceTouch({
  bodies: [{ ...glance(hoverWorld, 0.9), sample: { ...glance(hoverWorld, 0.9).sample, yaw: Math.PI / 2 } }],
  hover: { x: 0.02, y: 0 },
  press: null,
  right,
  up,
  reduced: false,
  imprint: false,
  stroke: { x: 0.05, y: 0 },
});
assert.ok(
  acrossTurned !== null && acrossTurned.displacement[2] > 0.008 && Math.abs(acrossTurned.displacement[0]) < 1e-6,
  "yaw +π/2 turns that centre pass onto local +Z",
);
const firmPass = surfaceTouch({
  bodies: [glance(hoverWorld, 0.05)],
  hover: { x: 0.02, y: 0 },
  press: null,
  right,
  up,
  reduced: false,
  imprint: false,
  stroke: { x: 0.05, y: 0 },
});
assert.ok(
  across !== null && firmPass !== null && across.displacement[0] > firmPass.displacement[0],
  "a softer pass shoves farther",
);
assert.ok(
  surfaceTouch({
    bodies: [glance(hoverWorld)],
    hover: { x: 0.02, y: 0 },
    press: null,
    right,
    up,
    reduced: false,
    imprint: false,
    stroke: { x: 0.001, y: 0 },
  }) === null,
  "pointer noise on the centre does not buzz the gel",
);

const pressWorld = new JellyWorld();
const pressed = pressWorld.spawn("O", DEFAULT_FLAVOR, true)!;
pressed.px = 0;
const dent = surfaceTouch({
  bodies: [{ sample: pressed.toSample(), screenX: 0, screenY: 0, behind: false, softness: 0.6 }],
  hover: { x: 0.18, y: 0.1 },
  press: { bodyId: pressed.id, x: pressed.px + 0.03, y: pressed.py, z: pressed.pz },
  right,
  up,
  reduced: true,
  imprint: true,
});
assert.ok(dent !== null && dent.displacement[0] < 0, "a held press dents inward, even with reduced motion");

const pokeWorld = new JellyWorld();
const jelly = pokeWorld.spawn("O", DEFAULT_FLAVOR, false)!;
jelly.px = 0;
jelly.pz = 0;
jelly.py = bodyHalfHeight(jelly.toSample());
for (let i = 0; i < 500; i++) pokeWorld.step(null, false);
const restX = jelly.px;
const restZ = jelly.pz;
const restEnergy = cageEnergy(jelly.cage);
assert.ok(restEnergy < 0.0001, "an untouched letter rests");
const finger = {
  bodyId: jelly.id,
  point: [0.02, 0.01, 0] as const,
  displacement: [0.016, 0, 0] as const,
};
for (let i = 0; i < 48; i++) pokeWorld.step(null, false, finger);
assert.ok(cageEnergy(jelly.cage) > 0.002, "the finger deforms the cage");
assert.ok(
  Math.abs(jelly.px - restX) < 0.004 && Math.abs(jelly.pz - restZ) < 0.004,
  "the lean does not carry the letter away",
);
const near = [1, 3, 5, 7].reduce((sum, index) => sum + jelly.cage.displacements[index * 3]!, 0);
assert.ok(near > 0, "the side toward the finger moves outward");
for (let i = 0; i < 900; i++) pokeWorld.step(null, false, null);
assert.ok(cageEnergy(jelly.cage) < 0.0001, "after the finger leaves, the letter returns to rest");

const waveWorld = new JellyWorld();
const wave = waveWorld.spawn("O", DEFAULT_FLAVOR, false)!;
wave.px = 0;
wave.pz = 0;
wave.py = bodyHalfHeight(wave.toSample());
for (let i = 0; i < 500; i++) waveWorld.step(null, false);
const waveRestX = wave.px;
const waveRestZ = wave.pz;
const cornerX = (negative: boolean) => {
  let sum = 0;
  for (let index = 0; index < 8; index++) {
    const onSide = negative ? (index & 1) === 0 : (index & 1) === 1;
    if (onSide) sum += wave.cage.displacements[index * 3]!;
  }
  return sum;
};
const dwell = (hoverX: number, steps: number) => {
  const touch = surfaceTouch({
    bodies: [{ sample: wave.toSample(), screenX: 0, screenY: 0, behind: false, softness: wave.config.softness }],
    hover: { x: hoverX, y: 0 },
    press: null,
    right,
    up,
    reduced: false,
    imprint: false,
    stroke: { x: 0.05, y: 0 },
  });
  assert.ok(touch?.caress === true, "a pass marks a caress");
  for (let i = 0; i < steps; i++) waveWorld.step(null, false, touch);
};
dwell(-0.2, 48);
assert.ok(cornerX(true) < cornerX(false), "while the pass is on the left, that side leads");
dwell(0.2, 48);
assert.ok(cornerX(false) > cornerX(true), "the wave follows the pass onto the right");
assert.ok(
  Math.abs(wave.px - waveRestX) < 0.004 && Math.abs(wave.pz - waveRestZ) < 0.004,
  "the pass does not carry the letter",
);
for (let i = 0; i < 900; i++) waveWorld.step(null, false, null);
assert.ok(cageEnergy(wave.cage) < 0.0001, "after the pass, the letter returns to rest");

console.log("verify-gel-touch: ok");
