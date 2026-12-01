import { BRICK_CELLS, MAX_BRICKS, BrickPlanner, bodyBounds } from "../src/sdf/bricks.ts";
import {
  GPU_MAX_BODIES,
  GPU_MAX_LINKS,
  SCENE_FLOATS,
  BRICK_OFFSET,
  DIRTY_OFFSET,
  packGpuScene,
} from "../src/sdf/gpu-field.ts";
import { MESH } from "../src/constants.ts";
import type { BodySample, Tether } from "../src/sdf/field.ts";
function assert(value: unknown, message: string): void {
  if (!value) throw new Error(message);
}
function body(id: number, x = 0): BodySample {
  return {
    id,
    char: "blob",
    flavor: "lime",
    px: x,
    py: 0.04,
    pz: 0,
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
    radius: 0.04,
    shapeBlend: 0.001,
  };
}
function throws(fn: () => unknown, message: string) {
  let rejected = false;
  try {
    fn();
  } catch {
    rejected = true;
  }
  assert(rejected, message);
}
const planner = new BrickPlanner(),
  a = body(1),
  b = body(2, 1.8);
const first = planner.update([a], []);
assert(first.active.length > 0 && first.dirty.length === first.active.length, "new body allocates dirty bricks");
const stable = planner.update([a], []);
assert(stable.dirty.length === 0 && stable.removed.length === 0, "unchanged scene has no dirty work");
const distant = planner.update([a, b], []);
assert(planner.cell === MESH.cell, "distant objects cannot alter cell resolution");
for (const old of first.active) {
  const current = distant.active.find((brick) => brick.key === old.key);
  assert(current?.slot === old.slot, "existing brick slot remains stable");
  assert(JSON.stringify(current?.origin) === JSON.stringify(old.origin), "existing world-space brick origin is stable");
  assert(
    !distant.dirty.some((brick) => brick.key === old.key),
    "distant insertion does not dirty untouched local cells",
  );
}
for (const brick of distant.active) {
  assert(brick.origin.every(Number.isFinite), "finite brick origins");
  const coordinates = brick.key.split(",").map(Number);
  assert(
    brick.origin.every((value, i) => Math.abs(value - coordinates[i]! * MESH.cell * BRICK_CELLS) < 1e-12),
    "brick cell size invariant",
  );
}

const moving = new BrickPlanner(),
  anchor = body(10),
  mover = body(11, 0.025);
const initial = moving.update([anchor, mover], []);
const ownPlanner = new BrickPlanner();
const oldInfluence = ownPlanner.update([mover], []).active.map((brick) => brick.key);
mover.px = 0.085;
const changed = moving.update([anchor, mover], []),
  dirty = new Set(changed.dirty.map((brick) => brick.key));
for (const key of oldInfluence)
  if (changed.active.some((brick) => brick.key === key))
    assert(dirty.has(key), "old retained influence invalidated after movement");
for (const brick of changed.active)
  if (!initial.active.some((old) => old.key === brick.key))
    assert(dirty.has(brick.key), "newly exposed influence is dirty");
const removedMover = moving.update([anchor], []);
assert(removedMover.removed.length > 0, "moving body deletion clears old indirect slots");
const beforeEmpty = removedMover.active.length,
  empty = moving.update([], []);
assert(
  empty.active.length === 0 && empty.dirty.length === 0 && empty.removed.length === beforeEmpty,
  "empty scene removes all active slots",
);
assert(moving.update([], []).removed.length === 0, "empty update is idempotent");

const limited = new BrickPlanner();
const accepted = limited.update([a], []);
const huge = body(99);
huge.geometry = { size: 30, thickness: 1, roundness: 1 };
throws(() => limited.update([a, huge], []), "single oversized influence rejects capacity before mutation");
const afterRejected = limited.update([a], []);
assert(afterRejected.dirty.length === 0, "failed oversized update preserves previous signatures");
assert(
  JSON.stringify(afterRejected.active) === JSON.stringify(accepted.active),
  "failed oversized update preserves active slots",
);
const crowded = Array.from({ length: 30 }, (_, i) => body(i + 1, i * 0.8));
throws(() => limited.update(crowded, []), "aggregate brick capacity is rejected");
assert(limited.update([a], []).dirty.length === 0, "failed aggregate capacity preserves accepted state");
assert(accepted.active.length <= MAX_BRICKS, "allocation respects configured limit");

const staging = new Float32Array(SCENE_FLOATS).fill(17),
  checksum = () => staging.reduce((sum, value) => sum + value, 0),
  original = checksum();
throws(
  () =>
    packGpuScene(
      staging,
      Array.from({ length: GPU_MAX_BODIES + 1 }, (_, i) => body(i)),
      [],
      [],
      [],
    ),
  "body budget prevalidated",
);
assert(checksum() === original, "body limit leaves staging untouched");
const tether: Tether = {
  a: 1,
  b: 2,
  ax: 0,
  ay: 0.04,
  az: 0,
  bx: 0.1,
  by: 0.04,
  bz: 0,
  radius: 0.003,
  flavorA: "lime",
  flavorB: "blueberry",
};
throws(
  () =>
    packGpuScene(
      staging,
      [a],
      Array.from({ length: GPU_MAX_LINKS + 1 }, () => tether),
      [],
      [],
    ),
  "link budget prevalidated",
);
assert(checksum() === original, "link limit leaves staging untouched");
const deformed = body(1);
deformed.cage = {
  halfX: 0.04,
  halfY: 0.04,
  halfZ: 0.04,
  displacements: Array.from({ length: 24 }, (_, i) => (i % 3 === 0 ? 0.02 : 0)),
};
assert(bodyBounds(deformed).max[0] > bodyBounds(a).max[0] + 0.015, "cage deformation expands dirty bounds");
console.log(
  "verify-bricks: ok (stable resolution, old/new dirty regions, deletion, capacity rejection, deformation bounds)",
);

// Compact allocation scans all slots, including inactive holes and reused slots.
packGpuScene(staging, [a], [], [{ key: "0,0,0", slot: 17, origin: [0, 0, 0] }], []);
assert(staging[BRICK_OFFSET + 17 * 4 + 3] === 1, "active brick flag is packed");
packGpuScene(staging, [b], [], [{ key: "1,0,0", slot: 2, origin: [0.0432, 0, 0] }], []);
assert(
  staging[BRICK_OFFSET + 17 * 4 + 3] === 0 && staging[BRICK_OFFSET + 2 * 4 + 3] === 1,
  "removed brick cannot participate in compact allocation",
);
packGpuScene(staging, [], [], [], []);
assert(
  staging.slice(BRICK_OFFSET, DIRTY_OFFSET).every((v) => v === 0),
  "empty scene clears all slot occupancy",
);
console.log("verify-bricks: compact allocation occupancy and slot reuse passed");
