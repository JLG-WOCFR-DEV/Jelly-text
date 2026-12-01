import { JellyWorld, type BodyEvent, type JellyBody } from "../src/physics/world.ts";
import { sceneSolids } from "../src/physics/scene-solids.ts";
import { createDefaultDocument } from "../src/app/scene.ts";
import { bodyHalfHeight } from "../src/sdf/field.ts";
import { PHYS } from "../src/constants.ts";
import { SALON_POOL_SHIFT_Z } from "../src/app/floor.ts";
import {
  CHALLENGES,
  SALON_CHALLENGES,
  CHALLENGES_KEY,
  ChallengeLog,
  ChallengeTracker,
  type ChallengeId,
} from "../src/services/challenges.ts";
import { sceneForUI } from "../src/ui/fixtures.ts";
import type { FloorKind } from "../src/app/types.ts";
import { TOWN, TOWN_SCALE as K } from "../src/physics/town-layout.ts";
import { sceneWaters } from "../src/physics/scene-waters.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void {
  assertions++;
  if (!ok) throw new Error(message);
}
const doc = createDefaultDocument();
doc.objects = [];

/** Real physics, real control: the tracker sees what the runtime would hand it each step. */
function play(
  floor: FloorKind,
  start: [number, number, number],
  control: (
    step: number,
    body: JellyBody,
    world: JellyWorld,
  ) => { x: number; z: number; jump?: boolean; running?: boolean },
  seconds: number,
) {
  const world = new JellyWorld(),
    body = world.spawnBlob("blueberry", true);
  body.mascot = true;
  body.mascotShape = "ghost";
  body.config.fusionMode = "off";
  body.cage = body.makeCage();
  if (floor === "town") body.config.adhesion = 0.55;
  [body.px, body.py, body.pz] = start;
  if (!start[1]) body.py = bodyHalfHeight(body.toSample());
  world.solids = sceneSolids({ ...doc, floor });
  world.setBasin(floor === "pool" || floor === "salon-pool");
  if (floor === "town") world.setWaters(sceneWaters({ ...doc, floor }));
  const events: ("waterEnter" | "swallow")[] = [];
  world.onBodyEvent = (event: BodyEvent) => {
    if ((event.type === "waterEnter" || event.type === "swallow") && event.id === body.id) events.push(event.type);
  };
  for (let i = 0; i < 240; i++) world.step(null, false);
  const tracker = new ChallengeTracker(),
    met = new Set<ChallengeId>();
  for (let i = 0; i < Math.round(seconds / PHYS.step); i++) {
    const c = control(i, body, world);
    body.control = { x: c.x, z: c.z, running: !!c.running, jump: !!c.jump };
    world.step(null, false);
    for (const id of tracker.step({
      floor,
      time: i * PHYS.step,
      deltaSeconds: PHYS.step,
      wading: world.wading(body),
      px: body.px,
      py: body.py,
      pz: body.pz,
      half: bodyHalfHeight(body.toSample()),
      grounded: world.grounded(body),
      swimming: world.swimming(body),
      sample: body.toSample(),
      climbing: body.climbing,
      solids: world.solids,
      events: events.splice(0),
    }))
      met.add(id);
  }
  return met;
}
const forward = () => ({ x: 0, z: -1 });
const seat = play("salon", [-0.046, 0, 0], forward, 2);
assert(seat.has("seat") && !seat.has("back"), "walking into the sofa meets « Monter sur le canapé »");
assert(play("wood", [-0.046, 0, 0], forward, 3).size === 0, "no living room, no goal");
const back = play("salon", [-0.046, 0, 0], forward, 2.6);
assert(back.has("back"), "keeping on over the cushion reaches the back");
assert(
  play("salon", [0.293, 0, 0], forward, 2).has("table"),
  "walking into the side table meets « Grimper sur la table »",
);
const wall = play("salon", [-0.046, 0, 0], forward, 8);
assert(wall.has("wall"), "climbing the back wall to its edge meets the wall goal");
const plunge = play("salon-pool", [-0.125, 0.16, -0.28 + SALON_POOL_SHIFT_Z], () => ({ x: 0, z: 1 }), 2);
assert(plunge.has("plunge") && plunge.has("seat"), "stepping off the seat into the water is a plunge");
const fromFloor = play("salon-pool", [0, 0, 0.4], () => ({ x: 0, z: -1 }), 2);
assert(!fromFloor.has("plunge"), "walking in from the floor is not a plunge");
assert(
  [...play("salon", [-0.046, 0, 0], forward, 2)].join() === [...seat].join(),
  "the same steps meet the same goals",
);

// The town uses the real shared solids and water; no success event is injected. Plan coordinates × K are world.
const tower = TOWN.buildings.find((b) => b.kind === "tower")!;
assert(
  play("town", [tower.x * K, 0.5, (tower.z + 0.1) * K], forward, 5.5 * K).has("town-tower"),
  "climbing the tower reaches actual top support",
);
const f = TOWN.fountain;
let entered = false;
const bath = play(
  "town",
  [f.x * K, 0.5, (f.z + 0.2) * K],
  (_i, body, world) => {
    if (world.wading(body) > 0 && Math.hypot(body.px - f.x * K, body.pz - f.z * K) < 0.085 * K) entered = true;
    return { x: 0, z: entered ? 0 : -1 };
  },
  6 * K,
);
assert(entered && bath.has("town-fountain"), "walking into the fountain and stopping wades for two simulation seconds");
assert(
  !play("town", [0.34 * K, 0.5, -0.45 * K], () => ({ x: 0, z: 0 }), 3).has("town-fountain"),
  "the river is not the fountain",
);
assert(
  !play("town", [0.14 * K, 0.5, -0.3 * K], () => ({ x: 1, z: 0 }), 3.5 * K).has("town-bridges"),
  "crossing one bridge does not meet the two-bridge goal",
);
let waypoint = 0;
const route = [
  [0.5, -0.3],
  [0.46, -0.1],
  [0.46, 0.17],
  [0.04, 0.2],
  [0.04, 0.32],
  [-0.32, 0.32],
] as const;
const bridges = play(
  "town",
  [0.14 * K, 0.5, -0.3 * K],
  (_i, body) => {
    const target = route[waypoint];
    if (!target) return { x: 0, z: 0 };
    const dx = target[0] * K - body.px,
      dz = target[1] * K - body.pz,
      length = Math.hypot(dx, dz);
    if (length < 0.015 * K) {
      waypoint++;
      return { x: 0, z: 0 };
    }
    return { x: dx / length, z: dz / length };
  },
  22 * K,
);
assert(waypoint === route.length && bridges.has("town-bridges"), "one continuous physical walk crosses both decks dry");

// Paused and discontinuous timing never turns a short bath into two seconds.
const bathClock = new ChallengeTracker();
const wet = {
  floor: "town" as const,
  px: (f.x + 0.075) * K,
  py: TOWN.base.top * K + 0.036,
  pz: f.z * K,
  half: 0.036,
  grounded: true,
  swimming: false,
  climbing: null,
  solids: sceneSolids({ ...doc, floor: "town" }),
  events: [] as const,
  wading: 1,
};
assert(
  !bathClock.step({ ...wet, time: 100, deltaSeconds: 0 }).includes("town-fountain"),
  "a paused snapshot adds no bath time",
);
for (let i = 0; i < 19; i++)
  assert(
    !bathClock.step({ ...wet, time: 100 + i * 0.1, deltaSeconds: 0.1 }).includes("town-fountain"),
    "less than two cumulative seconds stays incomplete",
  );
assert(
  bathClock.step({ ...wet, time: 102, deltaSeconds: 0.1 }).includes("town-fountain"),
  "two cumulative accepted seconds complete the bath",
);
bathClock.reset();
assert(
  !bathClock.step({ ...wet, time: 103, deltaSeconds: 0.1 }).includes("town-fountain"),
  "changing the embodied identity resets partial town progress",
);

// Swallowing counts on any floor.
const tracker = new ChallengeTracker();
const base = {
  floor: "wood" as FloorKind,
  time: 1,
  px: 0,
  py: 0.03,
  pz: 0,
  half: 0.03,
  grounded: true,
  swimming: false,
  climbing: null,
  solids: [],
};
assert(
  tracker.step({ ...base, events: ["swallow"] }).join() === "snack",
  "swallowing a letter meets « Avaler une lettre »",
);
assert(tracker.step({ ...base, events: [] }).length === 0, "nothing else on an empty floor");

// The record: once, remembered, resettable, tolerant.
const data = new Map<string, string>(),
  store = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  };
const log = new ChallengeLog(store);
assert(log.complete("seat") && !log.complete("seat"), "a goal is new only once");
assert(
  new ChallengeLog(store).done().has("seat") && JSON.parse(data.get(CHALLENGES_KEY)!).length === 1,
  "the record survives a reload",
);
log.reset();
assert(new ChallengeLog(store).done().size === 0, "Recommencer clears it");
const broken = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
};
const quiet = new ChallengeLog(broken);
assert(quiet.complete("snack") && quiet.done().has("snack"), "blocked storage still records the visit");
assert(
  CHALLENGES.length === 14 && CHALLENGES.every((item) => item.label.length <= 40),
  "ten salon goals and four short town goals, including night contemplation",
);
// Contemplation needs three continuous accepted seconds on the square, explicitly live.
const admire = { ...wet, px: (TOWN.plaza.x + 0.11) * K, pz: TOWN.plaza.z * K, wading: 0, hour: 23, live: true };
for (const hour of [21, 23, 0, 5]) {
  const night = new ChallengeTracker();
  night.step({ ...admire, hour, time: 0, deltaSeconds: 0 });
  for (let i = 1; i < 30; i++)
    assert(
      !night.step({ ...admire, hour, time: i * 0.1, deltaSeconds: 0.1 }).includes("town-night"),
      "less than three seconds never completes contemplation",
    );
  assert(
    night.step({ ...admire, hour, time: 3, deltaSeconds: 0.1 }).includes("town-night"),
    "three live night seconds complete contemplation",
  );
}
for (const patch of [
  { hour: 13 },
  { hour: 5.25 },
  { hour: 20.75 },
  { live: false },
  { live: undefined },
  { px: 4 },
  { grounded: false },
]) {
  const negative = new ChallengeTracker();
  for (let i = 0; i < 45; i++)
    assert(
      !negative.step({ ...admire, ...patch, time: i * 0.1, deltaSeconds: 0.1 }).includes("town-night"),
      "day, replay, air or outside the square never completes contemplation",
    );
}
const interrupted = new ChallengeTracker();
for (let i = 0; i < 20; i++) interrupted.step({ ...admire, time: i * 0.1, deltaSeconds: 0.1 });
interrupted.step({ ...admire, hour: 13, time: 2, deltaSeconds: 0.1 });
for (let i = 21; i < 40; i++)
  assert(
    !interrupted.step({ ...admire, time: i * 0.1, deltaSeconds: 0.1 }).includes("town-night"),
    "daylight interrupts the continuous night stay",
  );
// Six seconds of real swimming, excluding a dry interruption and new sessions.
function wetSnapshot(world: JellyWorld, body: JellyBody, session = "wet") {
  return {
    floor: "pool" as FloorKind,
    time: world.water!.ticks * PHYS.step,
    px: body.px,
    py: body.py,
    pz: body.pz,
    half: bodyHalfHeight(body.toSample()),
    grounded: world.grounded(body),
    swimming: world.swimming(body),
    waveMode: world.waveMachine.state.effective,
    sample: body.toSample(),
    climbing: body.climbing,
    solids: world.solids,
    events: [] as const,
    session,
  };
}
const wetWorld = new JellyWorld();
wetWorld.setBasin(true);
const swimmer = wetWorld.spawnBlob("blueberry", true);
swimmer.mascot = true;
swimmer.mascotShape = "ghost";
swimmer.config.fusionMode = "off";
swimmer.cage = swimmer.makeCage();
swimmer.px = swimmer.pz = 0;
swimmer.py = 0.1;
for (let i = 0; i < 240; i++) wetWorld.step(null, false);
const wetTracker = new ChallengeTracker();
let wetSeconds = 0,
  wasWet = wetWorld.swimming(swimmer),
  gotSwim = false;
wetTracker.step(wetSnapshot(wetWorld, swimmer));
for (let i = 0; i < Math.round(8 / PHYS.step); i++) {
  // A real dry ledge for one second, then a return to the basin. No synthetic swimming flag.
  if (i === Math.round(3 / PHYS.step)) {
    swimmer.px = 0.45;
    swimmer.py = 0.04;
    swimmer.vx = swimmer.vy = swimmer.vz = 0;
  }
  if (i === Math.round(4 / PHYS.step)) {
    swimmer.px = swimmer.pz = 0;
    swimmer.py = 0.1;
    swimmer.vx = swimmer.vy = swimmer.vz = 0;
  }
  wetWorld.step(null, false);
  const snapshot = wetSnapshot(wetWorld, swimmer),
    swimming = snapshot.swimming;
  if (wasWet && swimming) wetSeconds += PHYS.step;
  wasWet = swimming;
  const met = wetTracker.step(snapshot).includes("swim");
  if (wetSeconds < 6 - 1e-8) assert(!met, "swim never counts before six accumulated seconds");
  if (met) {
    gotSwim = true;
    break;
  }
}
assert(
  gotSwim && wetSeconds >= 6 - 1e-8 && wetSeconds < 6 + PHYS.step,
  "six accumulated seconds survive a real dry interruption",
);
assert(
  !wetTracker.step({ ...wetSnapshot(wetWorld, swimmer), session: "new" }).includes("swim"),
  "a new Incarner session resets the swim counter",
);
assert(
  !wetTracker
    .step({ ...wetSnapshot(wetWorld, swimmer), time: wetWorld.water!.ticks * PHYS.step + 100 })
    .includes("swim"),
  "a discontinuous restored clock never credits unobserved time",
);
assert(
  play("salon-pool", [-0.125, 0.16, -0.28 + SALON_POOL_SHIFT_Z], () => ({ x: 0, z: 1 }), 8).has("haul"),
  "real swimming out of the basin meets haul on the coping",
);

// The actual Grosses vagues composition and four real bodies left afloat for several wave cycles.
function surf(mode: "swell" | "off", index: number) {
  const scene = sceneForUI("waves")!,
    world = new JellyWorld();
  world.setBasin(true);
  world.setWaveMachine(mode);
  const bodies = scene.objects.map((object) => {
    const body = world.spawn(object.char, object.flavor, true)!;
    body.mascot = !!object.mascot;
    body.mascotShape = object.mascotShape ?? "drop";
    Object.assign(body.config, object.geometry, object.parameters, { fusionMode: "off" });
    body.cage = body.makeCage();
    [body.px, body.py, body.pz] = object.position;
    return body;
  });
  const target = bodies[index]!,
    tracker = new ChallengeTracker(),
    met = new Set<ChallengeId>();
  let maxRise = 0;
  let history: { time: number; y: number }[] = [];
  for (let i = 0; i < Math.round(12 / PHYS.step); i++) {
    target.control = { x: 0, z: 0, jump: false, running: false };
    world.step(null, false);
    const snapshot = wetSnapshot(world, target);
    if (snapshot.swimming) {
      history = history.filter((p) => world.water!.ticks * PHYS.step - p.time <= 0.4);
      for (const p of history) maxRise = Math.max(maxRise, target.py - p.y);
      history.push({ time: world.water!.ticks * PHYS.step, y: target.py });
    } else history = [];
    for (const id of tracker.step(snapshot)) met.add(id);
  }
  return { met: [...met], maxRise };
}
const surfResults = [0, 1, 2].map((index) => ({
  shape: sceneForUI("waves")!.objects[index]!.mascotShape,
  wave: surf("swell", index),
  calm: surf("off", index),
}));
console.log(JSON.stringify({ kind: "basin-challenges", wetSeconds, surfResults }));
for (const result of surfResults) {
  assert(result.wave.met.includes("wave"), `${result.shape} surfs under real swell physics`);
  assert(!result.calm.met.includes("wave"), `${result.shape} never surfs in calm water`);
}
const rise = new ChallengeTracker();
const riseBase = {
  ...base,
  floor: "pool" as FloorKind,
  swimming: true,
  waveMode: "swell" as const,
  events: [] as const,
};
rise.step({ ...riseBase, time: 0, py: 0.09 });
assert(!rise.step({ ...riseBase, time: 0.2, py: 0.093999 }).includes("wave"), "less than 4 mm stays incomplete");
assert(rise.step({ ...riseBase, time: 0.4, py: 0.094 }).includes("wave"), "exactly 4 mm within 0.4 s meets wave");
const late = new ChallengeTracker();
late.step({ ...riseBase, time: 0, py: 0.09 });
assert(
  !late.step({ ...riseBase, time: 0.41, py: 0.11 }).includes("wave"),
  "a rise outside the 0.4 s window does not count",
);
const salonFinale = new ChallengeLog(null);
for (const { id } of SALON_CHALLENGES) salonFinale.complete(id);
assert(
  salonFinale.takeCelebration() && salonFinale.done().size === 10,
  "ten salon goals celebrate independently of town",
);
salonFinale.complete("town-tower");
assert(!salonFinale.takeCelebration(), "town progress never repeats the salon celebration");
const finale = new ChallengeLog(store);
finale.reset();
for (const { id } of CHALLENGES) finale.complete(id);
assert(finale.takeCelebration() && !finale.takeCelebration(), "completion celebrates only once");
assert(!finale.complete("seat") && !finale.takeCelebration(), "repeated physics snapshots cannot celebrate again");
assert(
  new ChallengeLog(store).done().size === 14 && !new ChallengeLog(store).takeCelebration(),
  "a restored full record of fourteen goals keeps its banner without a new celebration",
);
finale.reset();
for (const { id } of CHALLENGES) finale.complete(id);
assert(finale.takeCelebration(), "Recommencer allows one new celebration");
console.log(`verify-challenges: ${assertions} assertions passed`);
