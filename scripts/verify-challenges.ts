import { JellyWorld, type BodyEvent, type JellyBody } from "../src/physics/world.ts";
import { sceneSolids } from "../src/physics/scene-solids.ts";
import { createDefaultDocument } from "../src/app/scene.ts";
import { bodyHalfHeight } from "../src/sdf/field.ts";
import { PHYS } from "../src/constants.ts";
import { SALON_POOL_SHIFT_Z } from "../src/app/floor.ts";
import { CHALLENGES, CHALLENGES_KEY, ChallengeLog, ChallengeTracker, type ChallengeId } from "../src/services/challenges.ts";
import type { FloorKind } from "../src/app/types.ts";
import { TOWN } from "../src/physics/town-layout.ts";
import { sceneWaters } from "../src/physics/scene-waters.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void { assertions++; if (!ok) throw new Error(message); }
const doc = createDefaultDocument(); doc.objects = [];

/** Real physics, real control: the tracker sees what the runtime would hand it each step. */
function play(floor: FloorKind, start: [number, number, number], control: (step: number, body: JellyBody, world: JellyWorld) => { x: number; z: number; jump?: boolean; running?: boolean }, seconds: number) {
  const world = new JellyWorld(), body = world.spawnBlob("blueberry", true);
  body.mascot = true; body.mascotShape = "ghost"; body.config.fusionMode = "off"; body.cage = body.makeCage();
  if (floor === "town") body.config.adhesion = .55;
  [body.px, body.py, body.pz] = start; if (!start[1]) body.py = bodyHalfHeight(body.toSample());
  world.solids = sceneSolids({ ...doc, floor }); world.setBasin(floor === "pool" || floor === "salon-pool");
  if (floor === "town") world.setWaters(sceneWaters({ ...doc, floor }));
  const events: ("waterEnter" | "swallow")[] = [];
  world.onBodyEvent = (event: BodyEvent) => { if ((event.type === "waterEnter" || event.type === "swallow") && event.id === body.id) events.push(event.type); };
  for (let i = 0; i < 240; i++) world.step(null, false);
  const tracker = new ChallengeTracker(), met = new Set<ChallengeId>();
  for (let i = 0; i < Math.round(seconds / PHYS.step); i++) {
    const c = control(i, body, world); body.control = { x: c.x, z: c.z, running: !!c.running, jump: !!c.jump };
    world.step(null, false);
    for (const id of tracker.step({ floor, time: i * PHYS.step, deltaSeconds: PHYS.step, wading: world.wading(body), px: body.px, py: body.py, pz: body.pz, half: bodyHalfHeight(body.toSample()), grounded: world.grounded(body), climbing: body.climbing, solids: world.solids, events: events.splice(0) })) met.add(id);
  }
  return met;
}
const forward = () => ({ x: 0, z: -1 });
const seat = play("salon", [-.046, 0, 0], forward, 2);
assert(seat.has("seat") && !seat.has("back"), "walking into the sofa meets « Monter sur le canapé »");
assert(play("wood", [-.046, 0, 0], forward, 3).size === 0, "no living room, no goal");
const back = play("salon", [-.046, 0, 0], forward, 2.6);
assert(back.has("back"), "keeping on over the cushion reaches the back");
assert(play("salon", [.293, 0, 0], forward, 2).has("table"), "walking into the side table meets « Grimper sur la table »");
const wall = play("salon", [-.046, 0, 0], forward, 8);
assert(wall.has("wall"), "climbing the back wall to its edge meets the wall goal");
const plunge = play("salon-pool", [-.125, .16, -.28 + SALON_POOL_SHIFT_Z], () => ({ x: 0, z: 1 }), 2);
assert(plunge.has("plunge") && plunge.has("seat"), "stepping off the seat into the water is a plunge");
const fromFloor = play("salon-pool", [0, 0, .40], () => ({ x: 0, z: -1 }), 2);
assert(!fromFloor.has("plunge"), "walking in from the floor is not a plunge");
assert([...play("salon", [-.046, 0, 0], forward, 2)].join() === [...seat].join(), "the same steps meet the same goals");

// The town uses the real shared solids and water; no success event is injected.
const tower = TOWN.buildings.find(b => b.kind === "tower")!;
assert(play("town", [tower.x, .3, tower.z + .1], forward, 5.5).has("town-tower"), "climbing the tower reaches actual top support");
const f = TOWN.fountain;
let entered = false;
const bath = play("town", [f.x, .3, f.z + .2], (_i, body, world) => {
  if (world.wading(body) > 0 && Math.hypot(body.px - f.x, body.pz - f.z) < .085) entered = true;
  return { x: 0, z: entered ? 0 : -1 };
}, 6);
assert(entered && bath.has("town-fountain"), "walking into the fountain and stopping wades for two simulation seconds");
assert(!play("town", [.34, .3, -.45], () => ({ x: 0, z: 0 }), 3).has("town-fountain"), "the river is not the fountain");
assert(!play("town", [.14, .3, -.3], () => ({ x: 1, z: 0 }), 3.5).has("town-bridges"), "crossing one bridge does not meet the two-bridge goal");
let waypoint = 0;
const route = [[.50, -.3], [.46, -.1], [.46, .17], [.04, .20], [.04, .32], [-.32, .32]] as const;
const bridges = play("town", [.14, .3, -.3], (_i, body) => {
  const target = route[waypoint]; if (!target) return { x: 0, z: 0 };
  const dx = target[0] - body.px, dz = target[1] - body.pz, length = Math.hypot(dx, dz);
  if (length < .015) { waypoint++; return { x: 0, z: 0 }; }
  return { x: dx / length, z: dz / length };
}, 22);
assert(waypoint === route.length && bridges.has("town-bridges"), "one continuous physical walk crosses both decks dry");

// Paused and discontinuous timing never turns a short bath into two seconds.
const bathClock = new ChallengeTracker();
const wet = { floor: "town" as const, px: f.x + .075, py: TOWN.base.top + .036, pz: f.z, half: .036, grounded: true, climbing: null, solids: sceneSolids({ ...doc, floor: "town" }), events: [] as const, wading: 1 };
assert(!bathClock.step({ ...wet, time: 100, deltaSeconds: 0 }).includes("town-fountain"), "a paused snapshot adds no bath time");
for (let i = 0; i < 19; i++) assert(!bathClock.step({ ...wet, time: 100 + i * .1, deltaSeconds: .1 }).includes("town-fountain"), "less than two cumulative seconds stays incomplete");
assert(bathClock.step({ ...wet, time: 102, deltaSeconds: .1 }).includes("town-fountain"), "two cumulative accepted seconds complete the bath");
bathClock.reset(); assert(!bathClock.step({ ...wet, time: 103, deltaSeconds: .1 }).includes("town-fountain"), "changing the embodied identity resets partial town progress");

// Swallowing counts on any floor.
const tracker = new ChallengeTracker();
const base = { floor: "wood" as FloorKind, time: 1, px: 0, py: .03, pz: 0, half: .03, grounded: true, climbing: null, solids: [] };
assert(tracker.step({ ...base, events: ["swallow"] }).join() === "snack", "swallowing a letter meets « Avaler une lettre »");
assert(tracker.step({ ...base, events: [] }).length === 0, "nothing else on an empty floor");

// The record: once, remembered, resettable, tolerant.
const data = new Map<string, string>(), store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
const log = new ChallengeLog(store);
assert(log.complete("seat") && !log.complete("seat"), "a goal is new only once");
assert(new ChallengeLog(store).done().has("seat") && JSON.parse(data.get(CHALLENGES_KEY)!).length === 1, "the record survives a reload");
log.reset(); assert(new ChallengeLog(store).done().size === 0, "Recommencer clears it");
const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
const quiet = new ChallengeLog(broken); assert(quiet.complete("snack") && quiet.done().has("snack"), "blocked storage still records the visit");
assert(CHALLENGES.length === 10 && CHALLENGES.every(item => item.label.length <= 40), "seven existing goals and three short town goals");
console.log(`verify-challenges: ${assertions} assertions passed`);
