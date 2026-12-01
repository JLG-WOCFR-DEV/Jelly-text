import { FreeBubblePool, MAX_FREE_BUBBLES } from "../src/physics/free-bubbles.ts";
import { JellyWorld } from "../src/physics/world.ts";
import { WaterField } from "../src/physics/water-field.ts";
import { BASIN } from "../src/physics/water.ts";
import { PHYS } from "../src/constants.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void {
  assertions++;
  if (!ok) throw new Error(message);
}
const origin = { id: 1, x: 0, y: 0.05, z: 0, radius: 0.034, yaw: 0 };
const pool = new FreeBubblePool();
pool.emit(origin, BASIN.level, 1);
assert(pool.states.length === 3, "one fast dive emits three bubbles");
for (let i = 0; i < 20; i++) pool.emit(origin, BASIN.level, 0.5);
assert(pool.states.length === MAX_FREE_BUBBLES && pool.states[0]!.id > 1, "the twelve slots recycle the oldest bubble");
const checkpoint = pool.snapshot();
function replay() {
  pool.restore(checkpoint);
  const water = new WaterField(),
    trace = [];
  for (let i = 0; i < 480; i++) {
    pool.step(water, PHYS.step, true);
    water.step();
    if (i % 12 === 0) trace.push(pool.snapshot());
  }
  assert(pool.pops === MAX_FREE_BUBBLES && !pool.states.length, "each bubble pops once and leaves the pool");
  assert(water.energy() > 0, "pops leave an actual water-field impulse");
  return { trace, water: water.snapshot() };
}
assert(JSON.stringify(replay()) === JSON.stringify(replay()), "restoring and replaying bubbles and water is exact");
pool.emit(origin, BASIN.level, 0);
assert(pool.states.length === 1, "a slower submersion emits one bubble");
pool.step(new WaterField(), PHYS.step, false);
assert(!pool.states.length, "disabled effects clear active bubbles");
pool.restore();
assert(!pool.states.length && pool.pops === 0, "old snapshots restore an empty pool");
let refused = false;
try {
  pool.restore({ ...checkpoint, bubbles: [...checkpoint.bubbles, ...checkpoint.bubbles] });
} catch {
  refused = true;
}
assert(refused, "oversized snapshots cannot break the cap");

function fixture(eco = false) {
  const world = new JellyWorld();
  world.setBasin(true);
  if (eco) world.setWaterQuality("eco");
  const body = world.spawnBlob("blueberry", true);
  body.mascot = true;
  body.cage = body.makeCage();
  body.config.fusionMode = "off";
  body.px = body.pz = 0;
  body.py = 0.24;
  body.vy = -0.6;
  return { world, body };
}
const dive = fixture();
let max = 0;
for (let i = 0; i < 720; i++) {
  dive.world.step(null, false);
  max = Math.max(max, dive.world.freeBubbles.states.length);
}
assert(max >= 1 && max <= 12 && dive.world.freeBubbles.pops > 0, "a production-world dive emits and pops free bubbles");
const live = fixture();
for (let i = 0; i < 720 && !live.world.freeBubbles.states.length; i++) live.world.step(null, false);
assert(live.world.freeBubbles.states.length > 0, "the checkpoint is taken while bubbles are actually active");
const snapshot = live.world.snapshot();
function worldReplay() {
  live.world.restore(snapshot);
  for (let i = 0; i < 240; i++) live.world.step(null, false);
  return live.world.snapshot();
}
assert(
  JSON.stringify(worldReplay()) === JSON.stringify(worldReplay()),
  "world checkpoints preserve seeds, water tracks and free bubbles",
);
const legacy = structuredClone(snapshot);
delete legacy.freeBubbles;
for (const [, track] of legacy.waterTracks ?? []) delete track.bubbleAt;
live.world.restore(legacy);
assert(!live.world.freeBubbles.states.length, "a v1 world without bubble fields remains compatible");
for (const reduced of [false, true]) {
  const f = fixture(!reduced);
  let seen = 0;
  for (let i = 0; i < 480; i++) {
    f.world.step(null, reduced);
    seen += f.world.freeBubbles.states.length;
  }
  assert(seen === 0, `${reduced ? "reduced motion" : "Eco"} disables the free bubbles`);
}
for (let i = 0; i < 50; i++) {
  live.world.setBasin(false);
  live.world.setBasin(true);
}
assert(
  !live.world.freeBubbles.states.length && live.world.freeBubbles.pops === 0,
  "fifty basin removals leave no orphan bubbles",
);
console.log(`verify-free-bubbles: ${assertions} assertions passed`);
