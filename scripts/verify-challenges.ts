import { JellyWorld, type BodyEvent } from "../src/physics/world.ts";
import { sceneSolids } from "../src/physics/scene-solids.ts";
import { createDefaultDocument } from "../src/app/scene.ts";
import { bodyHalfHeight } from "../src/sdf/field.ts";
import { PHYS } from "../src/constants.ts";
import { SALON_POOL_SHIFT_Z } from "../src/app/floor.ts";
import { CHALLENGES, CHALLENGES_KEY, ChallengeLog, ChallengeTracker, type ChallengeId } from "../src/services/challenges.ts";
import type { FloorKind } from "../src/app/types.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void { assertions++; if (!ok) throw new Error(message); }
const doc = createDefaultDocument(); doc.objects = [];

/** Real physics, real control: the tracker sees what the runtime would hand it each step. */
function play(floor: FloorKind, start: [number, number, number], control: (step: number) => { x: number; z: number; jump?: boolean; running?: boolean }, seconds: number) {
  const world = new JellyWorld(), body = world.spawnBlob("blueberry", true);
  body.mascot = true; body.mascotShape = "ghost"; body.config.fusionMode = "off"; body.cage = body.makeCage();
  [body.px, body.py, body.pz] = start; if (!start[1]) body.py = bodyHalfHeight(body.toSample());
  world.solids = sceneSolids({ ...doc, floor }); world.setBasin(floor === "pool" || floor === "salon-pool");
  const events: ("waterEnter" | "swallow")[] = [];
  world.onBodyEvent = (event: BodyEvent) => { if ((event.type === "waterEnter" || event.type === "swallow") && event.id === body.id) events.push(event.type); };
  for (let i = 0; i < 240; i++) world.step(null, false);
  const tracker = new ChallengeTracker(), met = new Set<ChallengeId>();
  for (let i = 0; i < Math.round(seconds / PHYS.step); i++) {
    const c = control(i); body.control = { x: c.x, z: c.z, running: !!c.running, jump: !!c.jump };
    world.step(null, false);
    for (const id of tracker.step({ floor, time: i * PHYS.step, px: body.px, py: body.py, pz: body.pz, half: bodyHalfHeight(body.toSample()), grounded: world.grounded(body), climbing: body.climbing, solids: world.solids, events: events.splice(0) })) met.add(id);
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
assert(CHALLENGES.length === 7 && CHALLENGES.every(item => item.label.length <= 32), "seven short goals");
console.log(`verify-challenges: ${assertions} assertions passed`);
