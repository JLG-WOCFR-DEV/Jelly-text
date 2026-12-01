import { createVillageDocument } from "../src/app/scene.ts";
import { NavGrid } from "#world/navgrid.ts";
import { VillageDriver, villageAuthoringPositions } from "../src/runtime/village-driver.ts";
import { outsideResidents, residentBudget } from "#sim/schedule.ts";
import { JellyWorld } from "../src/physics/world.ts";
import { sceneSolids } from "../src/physics/scene-solids.ts";
import { sceneWaters } from "../src/physics/scene-waters.ts";
import { TOWN, TOWN_SCALE as K } from "../src/physics/town-layout.ts";
import { PHYS } from "../src/constants.ts";
let assertions = 0;
function assert(v: unknown, m: string) {
  assertions++;
  if (!v) throw Error(m);
}
const doc = createVillageDocument(),
  nav = new NavGrid(doc),
  plaza = { x: -0.1 * K, z: -0.075 * K };
const authoring = [{ id: "initial-blob" }, { id: "villager-guimauve" }];
assert(
  villageAuthoringPositions(doc, authoring, "initial-blob").length === 1,
  "passive patrol positions stay outside authoring",
);
assert(
  villageAuthoringPositions(doc, authoring, "villager-guimauve").length === 2,
  "an embodied resident remains an explicit edit",
);
for (const object of doc.objects.filter((o) => o.villager)) {
  const path = nav.path(plaza, { x: object.position[0], z: object.position[2] });
  assert(path.length > 0, `${object.villager}: reachable door`);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!,
      b = path[i]!,
      n = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.01);
    for (let j = 0; j <= n; j++)
      assert(
        nav.safe({ x: a.x + ((b.x - a.x) * j) / n, z: a.z + ((b.z - a.z) * j) / n }),
        "smoothed path stays on dry land or bridge deck",
      );
  }
}
for (const bridge of TOWN.bridges) {
  const path = nav.path({ x: (bridge.x - 0.16) * K, z: bridge.z * K }, { x: (bridge.x + 0.16) * K, z: bridge.z * K });
  assert(path.length > 0, "bridge connects banks");
}
const active = outsideResidents("2026-10-22", 10),
  world = new JellyWorld(),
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
// The JELLY sign stands on the plaza, on the residents' way: they walk past without shoving it.
const letters = doc.objects
  .filter((o) => o.char !== "blob")
  .map((o) => {
    const b = world.spawn(o.char as never, o.flavor, true)!;
    b.config.fusionMode = "off";
    b.px = o.position[0];
    b.py = o.position[1];
    b.pz = o.position[2];
    return { o, b };
  });
const bodyOf = (id: string) => world.bodies.find((b) => b.id === ids.get(id)) ?? null,
  driver = new VillageDriver(doc),
  distance = new Map<string, number>(),
  last = new Map<string, { x: number; z: number }>();
let maxWet = 0;
for (let i = 0; i < Math.round(60 / PHYS.step); i++) {
  driver.step(doc, bodyOf, PHYS.step, i * PHYS.step, "2026-10-22", true, ids.get(doc.objects[0]!.id)!, null);
  world.step(null, false);
  if (i % 24 === 0)
    for (const o of doc.objects.filter((o) => o.villager)) {
      const b = bodyOf(o.id);
      if (!b) continue;
      maxWet = Math.max(maxWet, world.wading(b));
      assert(world.wading(b) < 0.001, `${o.villager}: stays out of water at ${i * PHYS.step}s`);
      const old = last.get(o.id);
      if (old) distance.set(o.id, (distance.get(o.id) ?? 0) + Math.hypot(old.x - b.px, old.z - b.pz));
      last.set(o.id, { x: b.px, z: b.pz });
    }
}
for (const id of active)
  assert((distance.get(`villager-${id}`) ?? 0) > 0.05, `${id}: not stuck through sixty simulated seconds`);
assert(
  world.bodies.length === 1 + active.length + letters.length && active.length === residentBudget(),
  "the player and a full village outside in real physics",
);
const outside = doc.objects
  .filter((o) => o.villager && ids.has(o.id))
  .filter((o) => {
    const b = bodyOf(o.id)!;
    return Math.abs(b.px) > TOWN.base.hx * K || Math.abs(b.pz) > TOWN.base.hz * K;
  });
assert(outside.length > 0, "residents walk out of the town onto the island within a minute");
for (const { o, b } of letters)
  assert(Math.hypot(b.px - o.position[0], b.pz - o.position[2]) < 0.002, `letter ${o.char} stays where it was set`);
assert(driver.recoveries === 0, "no repeated blockage requiring a teleport during sixty seconds");
const resident = doc.objects.find((o) => o.villager && ids.has(o.id))!,
  actor = bodyOf(resident.id)!;
const patrol = () => {
  actor.control = { x: 0.45, z: 0.2, jump: true, running: true };
};
patrol();
driver.step(doc, bodyOf, PHYS.step, 61, "2026-10-22", true, ids.get("initial-blob")!, actor.id);
assert(actor.control?.x === 0 && !actor.control.jump, "a held resident clears its previous walking intent");
patrol();
driver.step(doc, bodyOf, PHYS.step, 61, "2026-10-22", true, actor.id, null);
assert(actor.control?.x === 0.45 && actor.control.jump, "the embodied resident keeps the player's intent");
const grafted = structuredClone(doc);
grafted.objects.find((o) => o.id === resident.id)!.graftedTo = { host: "initial-blob", seat: [0, 0.08, 0, 0] };
patrol();
driver.step(grafted, bodyOf, PHYS.step, 61, "2026-10-22", true, ids.get("initial-blob")!, null);
assert(actor.control?.x === 0 && !actor.control.jump, "a saved graft never retains a patrol motor");
patrol();
driver.step(doc, bodyOf, PHYS.step, 61, "2026-10-22", true, ids.get("initial-blob")!, null, new Set([resident.id]));
assert(actor.control?.x === 0, "runtime graft/dialogue admission stops the motor");
patrol();
driver.step(doc, bodyOf, PHYS.step, 61, "2026-10-22", false, ids.get("initial-blob")!, null);
assert(actor.control?.x === 0, "outside live mode clears the patrol motor");
console.log(
  JSON.stringify({
    kind: "village-navigation",
    assertions,
    simulatedSeconds: 60,
    maxWet,
    recoveries: driver.recoveries,
    distance: Object.fromEntries(distance),
  }),
);
