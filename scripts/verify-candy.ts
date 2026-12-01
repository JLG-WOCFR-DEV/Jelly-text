import { JellyWorld } from "../src/physics/world.ts";
import { sceneSolids } from "../src/physics/scene-solids.ts";
import { createDefaultDocument, validateScene } from "../src/app/scene.ts";
import { bodyHalfHeight } from "../src/sdf/field.ts";
import { PHYS } from "../src/constants.ts";
import { bridgeDeckTop, CANDY } from "../src/physics/candy-layout.ts";
import { heightOnSolid } from "../src/physics/solids.ts";
import { sceneWaters } from "../src/physics/scene-waters.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void {
  assertions++;
  if (!ok) throw new Error(message);
}
const doc = createDefaultDocument();
doc.objects = [];
doc.floor = "candy";

/** A ghost on the diorama, driven like Incarner. */
function walk(
  start: [number, number],
  control: (step: number) => { x: number; z: number; jump?: boolean },
  seconds: number,
) {
  const world = new JellyWorld(),
    body = world.spawnBlob("blueberry", true)!;
  body.mascot = true;
  body.mascotShape = "ghost";
  body.config.fusionMode = "off";
  body.config.adhesion = 0;
  body.cage = body.makeCage();
  body.px = start[0];
  body.pz = start[1];
  body.py = 0.2;
  world.solids = sceneSolids(doc);
  world.setWaters(sceneWaters(doc));
  for (let i = 0; i < 240; i++) world.step(null, false);
  const trace: { x: number; z: number; feet: number; wading: number }[] = [];
  for (let i = 0; i < Math.round(seconds / PHYS.step); i++) {
    const c = control(i);
    body.control = { x: c.x, z: c.z, running: false, jump: !!c.jump };
    world.step(null, false);
    trace.push({ x: body.px, z: body.pz, feet: body.py - bodyHalfHeight(body.toSample()), wading: world.wading(body) });
  }
  return { world, body, trace };
}

assert(validateScene(doc).floor === "candy", "compositions accept the candy river");
const solids = sceneSolids(doc);
const deckAt = (x: number) =>
  Math.max(...solids.filter((s) => s.id.startsWith("candy:deck")).map((s) => heightOnSolid(s, x, 0) ?? -1));
let worst = 0;
for (let x = -CANDY.bridge.hx; x <= CANDY.bridge.hx; x += 0.005)
  worst = Math.max(worst, Math.abs(deckAt(x) - bridgeDeckTop(x)));
assert(
  worst < 0.002,
  `the deck's walking surface follows the planks' arch within 2 mm (${(worst * 1000).toFixed(1)} mm)`,
);

// Resting on a bank.
const rest = walk([-0.25, -0.05], () => ({ x: 0, z: 0 }), 0.5);
assert(Math.abs(rest.trace.at(-1)!.feet - CANDY.base.top) < 0.006, "a mascot stands on the cream bank");
// Walking off the bank into the rose water: it wades and the current carries it downstream.
const wade = walk([-0.14, -0.15], (i) => (i < 300 ? { x: 1, z: 0 } : { x: 0, z: 0 }), 4);
const inWater = wade.trace.filter((t) => t.wading > 0);
assert(inWater.length > 100, "the mascot walks into the rose water");
assert(
  Math.max(...inWater.map((t) => t.wading)) < 1 && inWater.slice(120).every((t) => t.feet < 0.01),
  "once in, it wades on the canal bed, it does not float",
);
const drift = wade.trace.at(-1)!.z - inWater[0]!.z;
assert(drift > 0.05, `the current carries it downstream (+z): ${drift.toFixed(3)} m`);
// Walking into the far bank hops out of the water.
const out = walk([0, -0.2], () => ({ x: 1, z: 0 }), 3);
assert(
  out.trace.some((t) => Math.abs(t.feet - CANDY.base.top) < 0.006 && t.x > CANDY.river.hx),
  "walking against the bank hops out onto the cream",
);
// Crossing on the bridge, bank to bank, above the water.
const cross = walk([-0.2, 0], () => ({ x: 1, z: 0 }), 4);
const onDeck = cross.trace.filter((t) => Math.abs(t.x) < CANDY.river.hx);
assert(
  onDeck.length > 20 && onDeck.every((t) => t.wading === 0 && t.feet > CANDY.river.level),
  "the bridge carries the mascot over the river, dry",
);
assert(Math.max(...onDeck.map((t) => t.feet)) > bridgeDeckTop(0) - 0.006, "it climbs to the crown of the arch");
assert(cross.trace.at(-1)!.x > CANDY.bridge.hx, "and comes down on the other bank");
// Swimming under the bridge with the current.
const under = walk([0, -0.22], () => ({ x: 0, z: 1 }), 5);
const below = under.trace.filter((t) => Math.abs(t.z) < CANDY.bridge.hz);
assert(below.length > 10 && below.every((t) => t.feet < 0.01), "the mascot passes under the bridge, in the water");
assert(under.trace.at(-1)!.z > CANDY.bridge.hz, "and comes out downstream");
// Other floors keep no candy and no current.
assert(
  sceneSolids({ ...doc, floor: "wood" }).length === 0 && sceneWaters({ ...doc, floor: "wood" }).length === 0,
  "other floors have no diorama and no current",
);
console.log(`verify-candy: ${assertions} assertions passed`);
