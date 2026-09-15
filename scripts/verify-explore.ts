import { ExploreInput, exploreKey, walkVector, applyWalk, faceYaw, lerpAngle, EXPLORE_SPEED, EXPLORE_JUMP } from "../src/explore.ts";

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
input.up(key("z")); input.up(key("q"));
assert(!input.buttons().forward && !input.buttons().left, "keyup releases locomotion");

const forward = walkVector({ forward: true, back: false, left: false, right: false, jump: false }, 0, -1);
close(forward.z, -1, 1e-6, "forward follows the camera on XZ");
const right = walkVector({ forward: false, back: false, left: false, right: true, jump: false }, 0, -1);
close(right.x, 1, 1e-6, "right is perpendicular to camera forward");
assert(EXPLORE_SPEED > 0.1 && EXPLORE_SPEED < 0.4, "walk speed stays in the scene scale");

assert(input.down(key(" ")) && input.consumeJump(), "a fresh Space queues one jump");
assert(!input.consumeJump(), "jump is consumed once");
assert(input.down(key(" ", { repeat: true })) && !input.consumeJump(), "auto-repeat Space does not jump again");
input.down(key("z"));
input.clear();
assert(!input.buttons().forward && !input.consumeJump(), "clear drops held keys after blur or pause");

close(faceYaw(1, 0), Math.PI / 2, 1e-9, "faceYaw π/2 looks along +X");
close(lerpAngle(Math.PI - 0.05, -Math.PI + 0.05, 0.5), Math.PI, 1e-9, "lerpAngle takes the short wrap");
const walker = { vx: 0, vy: 0, vz: 0, yaw: 0, squashV: 0, asleep: true };
applyWalk(walker, { x: 1, z: 0 }, false, true, 0.5);
assert(walker.vx > 0.1 && Math.abs(walker.vz) < 1e-6, "applyWalk accelerates along the walk vector");
close(walker.yaw, Math.PI / 2, 0.05, "the body yaws toward the walk");
assert(!walker.asleep, "walking wakes the body");
applyWalk(walker, { x: 0, z: 0 }, true, true, 0.016);
close(walker.vy, EXPLORE_JUMP, 1e-9, "grounded jump uses the explore impulse");

console.log(`verify-explore: ${assertions} assertions passed`);
