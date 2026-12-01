import {
  ExploreInput,
  stickWalk,
  exploreKey,
  walkVector,
  applyWalk,
  faceYaw,
  lerpAngle,
  EXPLORE_SPEED,
  EXPLORE_JUMP,
} from "../src/explore.ts";
import {
  EXPLORE_NEED_MASCOT,
  exploreMascotId,
  exploreRecoverRadius,
  followLookHeight,
  recoverExplorePose,
  walkRecordingDelta,
} from "../src/explore-session.ts";
import { presentMascotGraphics } from "../src/mascot-present.ts";
import { bounceTargetIds, movedPosition } from "../src/object-gestures.ts";
import { LETTER, PHYS } from "../src/constants.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions += 1;
  if (!value) throw new Error(message);
}
function close(a: number, b: number, tolerance: number, message: string): void {
  assert(Math.abs(a - b) <= tolerance, `${message}: ${a} vs ${b}`);
}
function key(key: string, extras: Record<string, unknown> = {}): KeyboardEvent {
  return { key, repeat: false, preventDefault() {}, ...extras } as KeyboardEvent;
}

assert(exploreKey("z") === "forward" && exploreKey("w") === "forward", "AZERTY Z and WASD W both advance");
assert(exploreKey("q") === "left" && exploreKey("a") === "left", "AZERTY Q and WASD A both strafe left");
assert(exploreKey("ArrowUp") === "forward" && exploreKey("ArrowLeft") === "left", "arrows drive locomotion");
assert(exploreKey(" ") === "jump" && exploreKey("Escape") === "leave", "space jumps and Escape leaves");

const input = new ExploreInput();
assert(!input.down(key("z")), "disabled input ignores keys");
input.enabled = true;
assert(input.down(key("z")) && input.buttons().forward, "Z is held while exploring");
assert(input.down(key("q")) && input.buttons().left, "Q is held with Z");
const diagonal = walkVector(input.buttons(), 0, -1);
close(Math.hypot(diagonal.x, diagonal.z), 1, 1e-6, "diagonals keep unit speed");
input.up(key("z"));
input.up(key("q"));
assert(!input.buttons().forward && !input.buttons().left, "keyup releases locomotion");

const forward = walkVector({ forward: true, back: false, left: false, right: false, jump: false }, 0, -1);
close(forward.z, -1, 1e-6, "forward follows the camera on XZ");
const right = walkVector({ forward: false, back: false, left: false, right: true, jump: false }, 0, -1);
close(right.x, 1, 1e-6, "right is perpendicular to camera forward");
assert(EXPLORE_SPEED > 0.1 && EXPLORE_SPEED < 0.4, "walk speed stays in the scene scale");
assert((EXPLORE_JUMP * EXPLORE_JUMP) / (2 * PHYS.gravity) > LETTER.height, "the hop clears a standing letter");

assert(input.down(key(" ")) && input.consumeJump(), "a fresh Space queues one jump");
assert(!input.consumeJump(), "jump is consumed once");
assert(input.down(key(" ", { repeat: true })) && !input.consumeJump(), "auto-repeat Space does not jump again");
input.down(key("z"));
input.clear();
assert(!input.buttons().forward && !input.consumeJump(), "clear drops held keys after blur or pause");
input.control("forward", true);
input.down(key("z"));
input.up(key("z"));
assert(input.buttons().forward, "keyboard release cannot cancel a held touch direction");
input.down(key("z"));
input.control("forward", false);
assert(input.buttons().forward, "touch release cannot cancel a held keyboard direction");
input.up(key("z"));
input.control("jump", true);
input.control("jump", true);
assert(input.consumeJump() && !input.consumeJump(), "holding a touch jump queues one impulse");
input.control("jump", false);
input.control("jump", true);
assert(input.consumeJump(), "a fresh touch can jump again");
input.control("left", true);
input.clear();
assert(!input.buttons().left && !input.buttons().forward, "pause clears both keyboard and touch sources");
input.enabled = false;
input.control("right", true);
assert(!input.buttons().right, "disabled exploration ignores touch admission");
input.enabled = true;

input.setStick(0.05, -0.05);
assert(!input.buttons().stick, "dead zone yields to keys");
input.setStick(0.6, -0.8);
close(Math.hypot(input.buttons().stick!.x, input.buttons().stick!.y), 1, 1e-9, "stick retains unit diagonal");
input.setStick(3, -4);
close(input.buttons().stick!.x, 0.6, 1e-9, "stick clamps without changing direction");
input.setStick(0, -0.5);
const analog = stickWalk(input.buttons().stick!, 0, -1);
close(analog.z, -0.5, 1e-9, "half stick follows forward with half magnitude");
const turned = stickWalk({ x: 0.3, y: -0.4 }, 1, 0);
close(turned.x, 0.4, 1e-9, "stick rotates with camera forward");
close(turned.z, 0.3, 1e-9, "stick right rotates with camera");
close(Math.hypot(turned.x, turned.z), 0.5, 1e-9, "rotation preserves analog amplitude");
input.down(key("z"));
input.setStick(0, 0);
assert(input.buttons().forward && !input.buttons().stick, "stick release preserves keyboard");
input.setStick(0, -1);
input.clear();
assert(!input.buttons().stick, "pause clears analog input");
input.enabled = false;
input.setStick(0, -1);
assert(!input.buttons().stick, "disabled stick ignored");
input.enabled = true;
input.setStick(NaN, Infinity);
assert(!input.buttons().stick, "invalid analog input rejected");

close(faceYaw(1, 0), Math.PI / 2, 1e-9, "faceYaw π/2 looks along +X");
close(lerpAngle(Math.PI - 0.05, -Math.PI + 0.05, 0.5), Math.PI, 1e-9, "lerpAngle takes the short wrap");
const walker = { vx: 0, vy: 0, vz: 0, yaw: 0, squashV: 0, asleep: true, walking: false };
applyWalk(walker, { x: 1, z: 0 }, false, true, 0.5);
assert(walker.vx > 0.1 && Math.abs(walker.vz) < 1e-6, "applyWalk accelerates along the walk vector");
close(walker.yaw, Math.PI / 2, 0.05, "the body yaws toward the walk");
assert(!walker.asleep, "walking wakes the body");
assert(walker.walking === true, "a walk vector marks locomotion for the face");
applyWalk(walker, { x: 0, z: 0 }, true, true, 0.016);
close(walker.vy, EXPLORE_JUMP, 1e-9, "grounded jump uses the explore impulse");
assert(walker.walking === false, "a stop clears the walk mark");
const air = { vx: 0, vy: 0.1, vz: 0, yaw: 0, squashV: 0, asleep: false };
applyWalk(air, { x: 0, z: 0 }, true, false, 0.016);
close(air.vy, 0.1, 1e-9, "ungrounded Space does not add another jump");
const diag = { vx: 0, vy: 0, vz: 0, yaw: 0, squashV: 0, asleep: true };
applyWalk(diag, { x: Math.SQRT1_2, z: -Math.SQRT1_2 }, false, true, 0.4);
assert(diag.vx > 0.05 && diag.vz < -0.05, "diagonal walk keeps both axes");

const lost = { px: 2, py: -0.2, pz: 0, vx: 1, vy: -1, vz: 1 };
assert(recoverExplorePose(lost, { px: 0.1, py: 0.12, pz: 0.05 }), "a fallen explorer is recovered");
close(lost.px, 0.1, 1e-12, "recovery restores the start X");
close(lost.py, 0.18, 1e-12, "recovery never stays below the safe height");
assert(lost.vx === 0 && lost.vy === 0 && lost.vz === 0, "recovery kills leftover velocity");
const grounded = { px: 0, py: 0.04, pz: 0.1, vx: 0, vy: 0, vz: 0 };
assert(!recoverExplorePose(grounded, null), "a pose inside the scene is left alone");
assert(
  !recoverExplorePose({ px: -1.134, py: 0.153, pz: 0.18, vx: 0, vy: 0, vz: 0 }, null, exploreRecoverRadius("town")),
  "the larger mini-town is not an escape",
);
assert(
  recoverExplorePose({ px: -1.134, py: 0.153, pz: 0.18, vx: 0, vy: 0, vz: 0 }, null, exploreRecoverRadius("salon")),
  "the same spot is outside the living room",
);
close(followLookHeight(-0.04), 0.02, 1e-12, "the follow look never looks under the floor");
assert(walkRecordingDelta("", { x: 0, z: 0 }).emit === null, "idle start does not record a stop");
const first = walkRecordingDelta("", { x: 0, z: -1 });
assert(first.emit?.z === -1, "the first walk direction is recorded");
assert(walkRecordingDelta(first.sig, { x: 0, z: -1 }).emit === null, "held direction is not re-recorded");
assert(walkRecordingDelta(first.sig, { x: 0, z: 0 }).emit?.x === 0, "stopping after a walk is recorded");
const moved = movedPosition([0.1, 0.04, -0.02], [0.03, -0.2, 0.01], 0.03);
close(moved[0], 0.13, 1e-12, "drag keeps X");
close(moved[1], 0.03, 1e-12, "drag cannot go through the floor");
close(moved[2], -0.01, 1e-12, "drag keeps Z");
assert(
  bounceTargetIds(["a"], [{ id: "a" }, { id: "b", prop: "block" }], (id) => (id === "a" ? 7 : null))[0] === 7,
  "bounce uses the selection",
);
assert(
  bounceTargetIds([], [{ id: "block", prop: "block" }, { id: "drop" }], (id) => (id === "drop" ? 3 : 9))[0] === 3,
  "bounce without selection uses the last jelly object",
);
assert(
  bounceTargetIds(["block"], [{ id: "block", prop: "block" }], () => 4).length === 1,
  "an explicit obstacle selection still resolves if it has a physical id",
);
assert(exploreMascotId([{ id: "drop" }, { id: "hero", mascot: true }]) === "hero", "explore owns the first mascot");
assert(
  exploreMascotId(
    [
      { id: "first", mascot: true },
      { id: "chosen", mascot: true },
    ],
    ["chosen"],
  ) === "chosen",
  "explore follows the selected mascot",
);
assert(
  exploreMascotId([{ id: "drop" }, { id: "hero", mascot: true }], ["drop", "missing"]) === "hero",
  "non-mascot and stale selection fall back safely",
);
assert(exploreMascotId([{ id: "drop" }]) === null, "explore without a mascot stays empty");
assert(EXPLORE_NEED_MASCOT.includes("mascotte"), "missing mascot keeps a recoverable prompt");
let faces = 0,
  bubbles = 0;
presentMascotGraphics(
  {
    faces: {
      update() {
        faces += 1;
      },
    },
    bubbles: {
      update() {
        bubbles += 1;
      },
    },
  },
  { engine: "hybrid", objects: [] } as never,
  [],
  () => null,
  0,
  false,
  {},
  { pixelBudget: 1_000_000, causticSize: 256 },
);
assert(faces === 1 && bubbles === 1, "one frame presents face then bubbles");

console.log(`verify-explore: ${assertions} assertions passed`);
