import { heightOnSolid } from "../src/physics/solids.ts";
import { JellyWorld } from "../src/physics/world.ts";
import { sceneSolids, townPlanSolids } from "../src/physics/scene-solids.ts";
import { sceneWaters } from "../src/physics/scene-waters.ts";
import { createDefaultDocument, validateScene } from "../src/app/scene.ts";
import { bodyHalfHeight } from "../src/sdf/field.ts";
import { PHYS } from "../src/constants.ts";
import { TOWN, TOWN_SCALE, townBanks, townDeckTop } from "../src/physics/town-layout.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void {
  assertions++;
  if (!ok) throw new Error(message);
}
const doc = createDefaultDocument();
doc.objects = [];
doc.floor = "town";
const top = TOWN.base.top;
// The physics runs at the playable scale; starts go out in plan units, measurements come back in plan units.
const K = TOWN_SCALE;

function walk(
  start: [number, number],
  control: (step: number) => { x: number; z: number; jump?: boolean },
  seconds: number,
  adhesion = 0,
) {
  const world = new JellyWorld(),
    body = world.spawnBlob("blueberry", true)!;
  body.mascot = true;
  body.mascotShape = "ghost";
  body.config.fusionMode = "off";
  body.config.adhesion = adhesion;
  body.cage = body.makeCage();
  body.px = start[0] * K;
  body.pz = start[1] * K;
  body.py = 0.3 * K;
  world.solids = sceneSolids(doc);
  world.setWaters(sceneWaters(doc));
  for (let i = 0; i < 240; i++) world.step(null, false);
  const trace: { x: number; z: number; feet: number; wading: number; climbing: boolean }[] = [];
  for (let i = 0; i < Math.round((seconds * K) / PHYS.step); i++) {
    const c = control(i);
    body.control = { x: c.x, z: c.z, running: false, jump: !!c.jump };
    world.step(null, false);
    trace.push({
      x: body.px / K,
      z: body.pz / K,
      feet: (body.py - bodyHalfHeight(body.toSample())) / K,
      wading: world.wading(body),
      climbing: !!body.climbing,
    });
  }
  return { world, body, trace };
}
const idle = () => ({ x: 0, z: 0 });

assert(validateScene(doc).floor === "town", "compositions accept the mini-town");
// The banks cover the base exactly, minus the three river reaches.
const area = (r: { x0: number; x1: number; z0: number; z1: number }) => (r.x1 - r.x0) * (r.z1 - r.z0);
const wet = TOWN.river.segments.reduce((sum, s) => sum + area(s), 0),
  dry = townBanks().reduce((sum, r) => sum + area(r), 0);
assert(
  Math.abs(dry + wet - 4 * TOWN.base.hx * TOWN.base.hz) < 1e-9,
  "banks and river tile the base without gaps or overlaps",
);
for (const b of TOWN.buildings)
  for (const s of TOWN.river.segments)
    assert(
      b.x + b.w / 2 <= s.x0 || b.x - b.w / 2 >= s.x1 || b.z + b.d / 2 <= s.z0 || b.z - b.d / 2 >= s.z1,
      `${b.id} stands on dry ground`,
    );

// The square: a mascot rests on the cream ground.
assert(Math.abs(walk([-0.4, -0.06], idle, 0.5).trace.at(-1)!.feet - top) < 0.006, "a mascot stands on the town square");
// Each reach carries its own current along the S.
for (const [label, start, axis, sign] of [
  ["north reach", [0.34, -0.45], "z", 1],
  ["middle reach", [0.2, 0.06], "x", -1],
  ["south reach", [-0.12, 0.05], "z", 1],
] as const) {
  const { trace } = walk(start as [number, number], idle, 2.5);
  const moved = (trace.at(-1)![axis] - trace[0]![axis]) * sign;
  assert(
    trace.at(-1)!.wading > 0 && moved > 0.04,
    `${label}: the current carries the mascot downstream (${moved.toFixed(3)} m)`,
  );
}
// Both bridges carry walkers across, dry, over the crown.
TOWN.bridges.forEach(({ x, z }, i) => {
  const { trace } = walk([x - 0.2, z], () => ({ x: 1, z: 0 }), 3.5);
  const deck = trace.filter((t) => Math.abs(t.x - x) < 0.07);
  assert(
    deck.length > 15 &&
      deck.every((t) => t.wading === 0) &&
      Math.max(...deck.map((t) => t.feet)) > townDeckTop(0) - 0.006,
    `bridge ${i + 1} carries the mascot over the river`,
  );
  assert(trace.at(-1)!.x > x + 0.1, `bridge ${i + 1} leads to the other bank`);
});
// A house is three mascots tall: a sticky jelly climbs its wall, then walks up the roof to the ridge.
const house = TOWN.buildings.find((b) => b.id === "house-7")!;
const roof = walk([house.x - 0.13, house.z], () => ({ x: 1, z: 0 }), 3.2, 0.55);
assert(
  roof.trace.some((t) => t.climbing) &&
    Math.max(...roof.trace.map((t) => t.feet)) > top + house.h + TOWN.roofRise - 0.008,
  "a mascot climbs a house and reaches its ridge",
);
const plain = walk([house.x - 0.13, house.z], () => ({ x: 1, z: 0 }), 2.2);
assert(
  Math.max(...plain.trace.map((t) => t.feet)) < top + 0.02,
  "a house wall is too tall to hop onto: Animal Crossing proportions",
);
// The clock tower is climbed, all the way up, with a sticky jelly.
const tower = TOWN.buildings.find((b) => b.kind === "tower")!;
const climb = walk([tower.x, tower.z + 0.1], () => ({ x: 0, z: -1 }), 4.5, 0.55);
assert(
  climb.trace.some((t) => t.climbing) && Math.max(...climb.trace.map((t) => t.feet)) > top + tower.h - 0.01,
  "the clock tower can be climbed to its top",
);
// The market hall can be walked under.
const hall = TOWN.buildings.find((b) => b.kind === "hall")!;
const under = walk([hall.x, hall.z + 0.12], () => ({ x: 0, z: -1 }), 2);
assert(
  under.trace.some((t) => Math.abs(t.z - hall.z) < 0.02 && Math.abs(t.feet - top) < 0.006),
  "the market hall can be walked under",
);
// The fountain: hop over the rim and wade in still water under the statue.
const f = TOWN.fountain;
const bath = walk([f.x, f.z + 0.2], () => ({ x: 0, z: -1 }), 2.4);
const inside = bath.trace.filter((t) => t.wading > 0);
assert(
  inside.length > 30 && inside.every((t) => Math.hypot(t.x - f.x, t.z - f.z) < f.radius),
  "a mascot hops over the rim and wades in the fountain",
);
const still = walk([f.x + 0.075, f.z + 0.02], idle, 2);
assert(
  Math.hypot(still.trace.at(-1)!.x - still.trace[60]!.x, still.trace.at(-1)!.z - still.trace[60]!.z) < 0.01,
  "the fountain's water is still",
);
// Five gardens: actual collision spans and visible picket caps leave a 7 cm door corridor.
const townSupports = townPlanSolids();
assert(
  sceneSolids(doc).filter((s) => s.id.startsWith("town:")).length === townSupports.length,
  "the playable town has every planned support",
);
assert(
  sceneSolids(doc).every((s) => s.id.startsWith("town:") || s.id.startsWith("island:")),
  "the town scene adds only the island around it",
);
assert(
  TOWN.fences.length === 5 && TOWN.lamps.length === 4 && TOWN.baskets.length === 3,
  "five gardens, four lamps and three baskets come from the shared plan",
);
TOWN.fences.forEach((f, i) => {
  const b = TOWN.buildings.find((b) => b.id === f.house)!;
  const variant = [...b.id].reduce((sum, c, k) => sum + (k + 1) * c.charCodeAt(0), 0) % 3;
  const doorX = b.x + (variant - 1) * 0.012;
  const left = townSupports.find((s) => s.id === `town:fence-${i}-3`)!,
    right = townSupports.find((s) => s.id === `town:fence-${i}-4`)!;
  assert(f.gap - f.thickness >= 0.07, `${f.house}: sugar caps leave at least 7 cm of visible opening`);
  assert(
    left.px + left.hx <= doorX - 0.035 && right.px - right.hx >= doorX + 0.035,
    `${f.house}: actual solids leave 7 cm aligned with the door`,
  );
  assert(Math.abs(doorX - f.gateX) < 0.000001, `${f.house}: the opening follows its facade variant`);
});
assert(
  townSupports.filter((s) => s.id.startsWith("town:fence-")).length === 25,
  "all five fence spans per garden have bench-style collision",
);
assert(
  townSupports.filter((s) => s.id.startsWith("town:lamp-")).length === 12,
  "lamp feet, poles and globes have their own supports",
);
// Roof ornaments: actual static contacts and independently computed authored heights.
const patisserie = TOWN.buildings.find((b) => b.kind === "patisserie")!,
  tea = TOWN.buildings.find((b) => b.kind === "tea")!;
const cake = townSupports.filter((s) => s.id.startsWith("town:patisserie-cake"));
const cup = townSupports.filter((s) => ["town:tea-saucer", "town:tea-cup", "town:tea-surface"].includes(s.id));
assert(cake.length === 3 && cup.length === 3, "cake tiers, saucer, cup and tea all have cylindrical supports");
function drop(x: number, z: number) {
  const world = new JellyWorld(),
    body = world.spawnBlob("blueberry", true)!;
  body.mascot = true;
  body.mascotShape = "ghost";
  body.config.fusionMode = "off";
  body.cage = body.makeCage();
  body.px = x * K;
  body.pz = z * K;
  body.py = 0.48 * K;
  world.solids = sceneSolids(doc);
  world.setWaters(sceneWaters(doc));
  for (let i = 0; i < 480; i++) world.step(null, false);
  return {
    feet: (body.py - bodyHalfHeight(body.toSample())) / K,
    x: body.px / K,
    z: body.pz / K,
    grounded: world.grounded(body),
  };
}
const cakePose = drop(patisserie.x, patisserie.z);
assert(
  cakePose.grounded && Math.abs(cakePose.feet - 0.25266) < 0.002,
  `a real mascot lands on the cake upper tier at the authored height: ${JSON.stringify(cakePose)}`,
);
const saucerPose = drop(tea.x + 0.035, tea.z);
assert(
  saucerPose.grounded && Math.abs(saucerPose.feet - 0.2006) < 0.002,
  `a real mascot can rest on the saucer outside the cup: ${JSON.stringify(saucerPose)}`,
);
const cupPose = drop(tea.x, tea.z);
assert(cupPose.grounded && Math.abs(cupPose.feet - 0.2311) < 0.002, "the tea surface carries a mascot inside the cup");
const dome = townSupports.filter((s) => s.id.startsWith("town:tower-dome-"));
assert(dome.length === 50 && dome.every((s) => s.surface !== "furniture"), "the dome retains climbable post contacts");
let domeError = 0;
for (let ix = -9; ix <= 9; ix++)
  for (let iz = -9; iz <= 9; iz++) {
    const x = ix * 0.005,
      z = iz * 0.005,
      r = Math.hypot(x, z);
    if (r >= 0.05) continue;
    const physical = Math.max(...dome.map((s) => heightOnSolid(s, tower.x + x, tower.z + z) ?? -Infinity));
    const model = top + tower.h + 0.005 + Math.sqrt(0.05 ** 2 - r ** 2);
    domeError = Math.max(domeError, Math.abs(physical - model));
    assert(Math.abs(physical - model) <= 0.002, `dome support stays within 2 mm: ${x},${z} -> ${physical - model}`);
  }
const domePose = drop(tower.x + 0.025, tower.z);
assert(
  domePose.grounded && domePose.feet > top + tower.h + 0.03,
  `the dome carries a real falling mascot above the tower roof: ${JSON.stringify(domePose)}`,
);
console.log(
  JSON.stringify({ kind: "roof-collisions", cakePose, saucerPose, cupPose, domePose, domeErrorMm: domeError * 1000 }),
);
console.log(`verify-town: ${assertions} assertions passed`);
