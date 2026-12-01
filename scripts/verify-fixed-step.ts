// Plan 020, A6: the simulation runs at a fixed step, apart from rendering. The same seconds of play, cut into
// regular 60 Hz frames or into ragged ones with 200 ms hitches, must leave every resident at the very same place
// and the simulated clock at the very same instant. Run with the real physics world and the real village driver.
import {
  InteractiveClock,
  LOGIC_STEP,
  LOGIC_SUBSTEPS,
  MAX_CATCH_UP,
  onGrid,
} from "../src/physics/interactive-clock.ts";
import { JellyWorld } from "../src/physics/world.ts";
import { sceneSolids } from "../src/physics/scene-solids.ts";
import { sceneWaters } from "../src/physics/scene-waters.ts";
import { VillageDriver } from "../src/runtime/village-driver.ts";
import { createVillageDocument } from "../src/app/scene.ts";
import { outsideResidents } from "#sim/schedule.ts";
import { castLine, fishingPhase } from "#sim/activities.ts";
import { hash } from "#sim/clock.ts";
import { PHYS } from "../src/constants.ts";
let assertions = 0;
function assert(value: unknown, message: string) {
  assertions++;
  if (!value) throw new Error(message);
}
const STEP = PHYS.step,
  DAY = "2026-10-22";

// The clock alone: what runs, in what order, whatever the frames.
/** The order of logic runs (L) and substeps (s) for a list of frame lengths, in substeps. */
function order(frames: readonly number[]): { log: string; simulated: number; discarded: number } {
  const clock = new InteractiveClock();
  let log = "",
    simulated = 0,
    discarded = 0;
  for (const k of frames) {
    const r = clock.frame(
      k * STEP,
      () => {
        log += "s";
      },
      (seconds) => {
        assert(seconds === LOGIC_STEP, "the logic covers four substeps");
        log += "L";
      },
    );
    simulated += r.simulatedSeconds;
    discarded += r.discardedSeconds;
  }
  return { log, simulated, discarded };
}
const regular = order(Array.from({ length: 60 }, () => 4)),
  expected = "Lssss".repeat(60);
assert(
  regular.log === expected && LOGIC_SUBSTEPS === 4 && Math.abs(LOGIC_STEP - 1 / 60) < 1e-12,
  "at 60 Hz, the logic then four substeps, every frame",
);
assert(
  order([60]).log === expected.slice(0, 5 * 15) && order([60]).discarded === 0,
  "a 250 ms frame is the cap: sixty substeps, nothing lost",
);
for (const frames of [
  [48, 4, 4, 4, 60, 60, 60],
  [1, 1, 1, 1, 56, 60, 60, 60],
  [3, 5, 3, 5, 7, 9, 13, 48, 60, 60, 27],
  [2, 58, 60, 60, 60],
  Array.from({ length: 240 }, () => 1),
]) {
  assert(
    frames.reduce((n, k) => n + k, 0) === 240 && frames.every((k) => k <= 60),
    "each cut lasts one second, no frame beyond the cap",
  );
  const cut = order(frames);
  assert(
    cut.log === expected && cut.discarded === 0 && Math.abs(cut.simulated - 1) < 1e-9,
    `one second cut as ${frames.slice(0, 6).join(",")}… runs the same sequence`,
  );
}
// A 200 ms frame: twelve logic runs and forty-eight substeps, where the old loop kept 50 ms and dropped the rest.
const long = new InteractiveClock().frame(0.2, () => {});
assert(
  long.substeps === 48 && long.discardedSeconds === 0 && Math.abs(long.simulatedSeconds - 0.2) < 1e-9,
  "a 200 ms frame is simulated whole",
);
assert(Math.min(0.2, STEP * PHYS.maxSubsteps) === 0.05, "the old admission kept 50 ms of it");
// Beyond a quarter of a second the excess is dropped, and said so.
const stall = new InteractiveClock().frame(0.4, () => {});
assert(
  stall.acceptedSeconds === MAX_CATCH_UP && stall.substeps === 60 && Math.abs(stall.discardedSeconds - 0.15) < 1e-9,
  "a 400 ms frame brings 250 ms and drops 150 ms",
);
// A machine too slow for real time: after a normal frame's worth of substeps, the rest is dropped, whole substeps only.
let asked = 0;
const slow = new InteractiveClock(),
  overload = slow.frame(
    48 * STEP,
    () => {},
    undefined,
    () => {
      asked++;
      return true;
    },
  );
assert(
  overload.substeps === PHYS.maxSubsteps &&
    asked === 1 &&
    Math.abs(overload.discardedSeconds - 36 * STEP) < 1e-9 &&
    overload.remainderSeconds < STEP,
  "overloaded: twelve substeps run, thirty-six dropped",
);
let after = "";
slow.frame(
  4 * STEP,
  () => {
    after += "s";
  },
  () => {
    after += "L";
  },
);
assert(after === "Lssss", "after an overload the logic keeps its place every four substeps");
const patient = new InteractiveClock().frame(
  48 * STEP,
  () => {},
  undefined,
  () => false,
);
assert(patient.substeps === 48 && patient.discardedSeconds === 0, "a machine that keeps up drops nothing");
// Sub-step frames accumulate: nothing runs until a substep is due, and nothing is lost.
const fine = new InteractiveClock();
let ran = 0;
for (let n = 0; n < 10; n++)
  fine.frame(STEP / 10, () => {
    ran++;
  });
assert(ran === 1, "ten tenths of a substep make one");
// The exact path (replays, captures) calls no logic but keeps the logic's place; a checkpoint restores it.
const mixed = new InteractiveClock();
let trace = "";
mixed.frame(
  2 * STEP,
  () => {
    trace += "s";
  },
  () => {
    trace += "L";
  },
);
assert(
  mixed.exact(3 * STEP, () => {
    trace += "e";
  }) === 3,
  "exact progress runs every substep asked",
);
const saved = mixed.capture();
mixed.frame(
  4 * STEP,
  () => {
    trace += "s";
  },
  () => {
    trace += "L";
  },
);
assert(trace === "LsseeesssLs", "the logic runs again four substeps after its last run, exact ones counted");
mixed.restore(saved);
let again = "";
mixed.frame(
  4 * STEP,
  () => {
    again += "s";
  },
  () => {
    again += "L";
  },
);
assert(again === "sssLs", "a restored checkpoint resumes at the same place between two logic runs");
assert(
  (() => {
    try {
      new InteractiveClock().frame(-1, () => {});
      return false;
    } catch {
      return true;
    }
  })(),
  "a negative frame is refused",
);

// The world: ten seconds of the village, residents walking, cut three ways.
const doc = createVillageDocument(),
  active = outsideResidents(DAY, 10);
function village() {
  const world = new JellyWorld(),
    ids = new Map<string, number>();
  world.solids = sceneSolids(doc);
  world.setWaters(sceneWaters(doc));
  for (const object of doc.objects.filter((o) => o.mascot && (!o.villager || active.includes(o.villager)))) {
    const body = world.spawnBlob(object.flavor, true)!;
    body.mascot = true;
    body.mascotShape = object.mascotShape!;
    body.config.fusionMode = "off";
    body.config.adhesion = object.parameters.adhesion;
    body.cage = body.makeCage();
    body.px = object.position[0];
    body.pz = object.position[2];
    body.py = object.position[1];
    ids.set(object.id, body.id);
  }
  const bodyOf = (id: string) => world.bodies.find((b) => b.id === ids.get(id)) ?? null;
  return { world, ids, bodyOf, driver: new VillageDriver(doc), player: ids.get(doc.objects[0]!.id)! };
}
type Outcome = { positions: string; simulated: number; moved: number };
/** Plays the frames (lengths in substeps) with the new clock, or as the loop did before: logic once a frame, 50 ms kept. */
function play(frames: readonly number[], policy: "clock" | "before"): Outcome {
  const v = village(),
    start = new Map(
      doc.objects
        .filter((o) => o.villager)
        .map((o) => [o.id, v.bodyOf(o.id)])
        .filter(([, b]) => b)
        .map(([id, b]) => [id as string, { x: (b as { px: number }).px, z: (b as { pz: number }).pz }]),
    );
  const clock = new InteractiveClock();
  let simulated = 0,
    carry = 0;
  for (const k of frames) {
    const seconds = k * STEP;
    // As the runtime does: the logic's instant and the simulated time are counts of substeps, on their grid.
    if (policy === "clock")
      simulated = onGrid(
        simulated,
        clock.frame(
          seconds,
          () => v.world.step(null, false),
          (dt, ran) => v.driver.step(doc, v.bodyOf, dt, onGrid(simulated, ran), DAY, true, v.player, null),
        ).substeps,
      );
    else {
      const kept = Math.min(seconds, STEP * PHYS.maxSubsteps);
      v.driver.step(doc, v.bodyOf, kept, simulated, DAY, true, v.player, null);
      carry += kept;
      while (carry >= STEP - 1e-10) {
        v.world.step(null, false);
        carry -= STEP;
      }
      simulated += kept;
    }
  }
  let moved = 0;
  const positions = [...start]
    .map(([id, from]) => {
      const b = v.bodyOf(id)!;
      moved += Math.hypot(b.px - from.x, b.pz - from.z);
      return `${id}:${b.px},${b.py},${b.pz}`;
    })
    .join(" ");
  return { positions, simulated, moved };
}
const SECONDS = 10,
  TOTAL = SECONDS / STEP;
const smooth = Array.from({ length: TOTAL / 4 }, () => 4);
/** Ragged frames, seeded: short ones, 60 Hz ones, 30 Hz ones, and a 200 ms hitch about once a second. */
function ragged(seed: string): number[] {
  const out: number[] = [];
  let left = TOTAL;
  for (let n = 0; left > 0; n++) {
    const roll = hash(`${seed}:${n}`) % 100,
      k = Math.min(
        left,
        roll < 4 ? 48 : roll < 10 ? 13 : roll < 30 ? 8 : roll < 50 ? 5 : roll < 80 ? 4 : roll < 92 ? 3 : 1,
      );
    out.push(k);
    left -= k;
  }
  return out;
}
const a = play(smooth, "clock"),
  same = play(smooth, "clock");
assert(a.positions === same.positions, "the same frames give the same village twice (the world is deterministic)");
assert(a.moved > 0.5, `the residents do walk during the test (${a.moved.toFixed(2)} m in all)`);
for (const seed of ["hitches", "jitter"]) {
  const frames = ragged(seed),
    b = play(frames, "clock");
  assert(
    frames.includes(48) && frames.reduce((n, k) => n + k, 0) === TOTAL,
    `the ragged run lasts as long, with 200 ms frames (${frames.filter((k) => k === 48).length})`,
  );
  assert(b.positions === a.positions, `ragged frames (${seed}) leave every resident at the very same place`);
  assert(
    b.simulated === a.simulated && a.simulated === onGrid(SECONDS),
    `and the simulated clock at the very same instant (${b.simulated})`,
  );
}
// The thirty-second boundary (relecture de Codex): the driver picks a destination from `Math.floor(time / 30)`.
// Summed frame durations gave 29.999999999999577 s at 60 Hz and 30 s with 200 ms and 50 ms frames, and the residents
// ended up to 25 cm apart at 35 s. On the substep grid, both cuts cross the boundary at the same substep.
const LONG = 35,
  smooth35 = Array.from({ length: LONG / STEP / 4 }, () => 4),
  hitch35 = Array.from({ length: LONG / STEP / 60 }, () => [48, 12]).flat();
const c = play(smooth35, "clock"),
  d = play(hitch35, "clock");
assert(
  hitch35.reduce((n, k) => n + k, 0) === LONG / STEP && c.simulated === d.simulated && c.simulated === onGrid(LONG),
  `both cuts simulate exactly ${LONG} s (${c.simulated}, ${d.simulated})`,
);
assert(
  d.positions === c.positions,
  "200 ms and 50 ms frames leave every resident at the very same place across the 30 s boundary",
);
let drift = 0;
for (let n = 0; n < 1800; n++) drift += 4 * STEP;
assert(
  drift !== 30 &&
    Math.floor(drift / 30) === 0 &&
    onGrid(drift) === 30 &&
    onGrid(0, 7200) === 30 &&
    Math.floor(onGrid(drift) / 30) === 1,
  `summed durations miss the boundary (${drift}); the grid does not`,
);

// The loop before this lot: the same ragged frames lose time and move the residents elsewhere.
const frames = ragged("hitches"),
  before = play(frames, "before"),
  hitches = frames.filter((k) => k === 48).length,
  lost = frames.reduce((n, k) => n + Math.max(0, k - PHYS.maxSubsteps), 0) * STEP;
assert(
  before.positions !== a.positions && Math.abs(SECONDS - before.simulated - lost) < 1e-9 && lost >= hitches * 0.15,
  `before, ${hitches} hitches lost ${lost.toFixed(2)} s and moved the village`,
);

// A bite: the line bites at the same simulated instant, so at the same real one, with or without a hitch.
const line = castLine(DAY, 0, 0, { id: "shadow", catch: "berlingot-sardine" });
/** Real seconds elapsed when the bite is first seen, for a list of frames. */
function biteSeen(list: readonly number[], policy: "clock" | "before"): number {
  const clock = new InteractiveClock();
  let simulated = 0,
    real = 0;
  for (const k of list) {
    real += k * STEP;
    simulated +=
      policy === "clock"
        ? clock.frame(k * STEP, () => {}).simulatedSeconds
        : Math.min(k * STEP, STEP * PHYS.maxSubsteps);
    if (fishingPhase(line, simulated) === "bite") return real;
  }
  return Infinity;
}
const hitchy = [48, 48, 48, ...Array.from({ length: 2000 }, () => 4)],
  even = Array.from({ length: 2036 }, () => 4);
assert(
  Math.abs(biteSeen(hitchy, "clock") - biteSeen(even, "clock")) <= LOGIC_STEP + 1e-9,
  "three hitches do not delay the bite",
);
assert(biteSeen(hitchy, "before") - biteSeen(even, "before") > 0.4, "before, they delayed it by 450 ms");

console.log(
  `verify-fixed-step: ${assertions} assertions passed; ${SECONDS} s of village, residents moved ${a.moved.toFixed(2)} m, identical under ragged frames (the loop before lost ${lost.toFixed(2)} s)`,
);
