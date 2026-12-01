import { createWelcomeDocument, createJellyApp, MockJellyRuntime, validateScene } from "../src/app/index.ts";
import { isWelcomeDocument, seatObjectsForFloor } from "../src/app/floor-seating.ts";
import { sceneSolids } from "../src/physics/scene-solids.ts";
import { sceneWaters } from "../src/physics/scene-waters.ts";
import { heightOnSolid } from "../src/physics/solids.ts";
import { TOWN, TOWN_SCALE as K } from "../src/physics/town-layout.ts";
import type { SceneDocument } from "../src/app/types.ts";
let assertions = 0;
function assert(ok: unknown, text: string) {
  assertions++;
  if (!ok) throw new Error(text);
}
function dry(doc: SceneDocument) {
  for (const object of doc.objects.filter((o) => !o.graftedTo)) {
    const [x, , z] = object.position;
    assert(
      !sceneWaters(doc).some((w) =>
        w.kind === "reach" ? x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1 : Math.hypot(x - w.x, z - w.z) < w.radius,
      ),
      `${object.id} stays outside water`,
    );
    const base = doc.floor === "town" ? TOWN.base.top * K : doc.floor === "candy" ? 0.065 : 0;
    assert(
      !sceneSolids(doc).some((s) => s.id !== object.id && (heightOnSolid(s, x, z) ?? 0) > base + 0.167),
      `${object.id} stays outside a tall wall`,
    );
  }
}
let doc = createWelcomeDocument();
doc.objects[0]!.position = [0.34 * K, 0.18, -0.3 * K]; // river
doc.objects[1]!.position = [-0.49 * K, 0.18, 0.1 * K]; // house
const original = JSON.stringify(doc);
for (let i = 0; i < 3; i++) {
  doc = seatObjectsForFloor(doc, "candy");
  dry(doc);
  doc = seatObjectsForFloor(doc, "town");
  dry(doc);
}
assert(
  JSON.stringify(createWelcomeDocument()) !== original && original.includes("JELLY"),
  "the hostile input is authored separately",
);
const input = createWelcomeDocument();
const before = JSON.stringify(input);
seatObjectsForFloor(input, "candy");
assert(JSON.stringify(input) === before, "seating is pure");
const app = createJellyApp(new MockJellyRuntime(doc), doc),
  positions = JSON.stringify(app.getState().document.objects);
assert((await app.dispatch({ type: "setFloor", floor: "candy" })).ok, "changing floor succeeds");
dry(app.getState().document as SceneDocument);
await app.dispatch({ type: "undo" });
assert(
  JSON.stringify(app.getState().document.objects) === positions && app.getState().document.floor === "town",
  "one undo restores exact original positions and floor",
);
const host = doc.objects[0]!,
  part = doc.objects[1]!;
host.position = [4, 0.2, 4];
part.position = [4.03, 0.21, 4];
part.graftedTo = { host: host.id, seat: [0.03, 0.01, 0, 0] };
const graft = seatObjectsForFloor(doc, "candy");
assert(
  JSON.stringify(graft.objects[1]!.graftedTo) === JSON.stringify(part.graftedTo),
  "the attachment descriptor survives",
);
assert(
  graft.objects[1]!.position.every(
    (v, i) => Math.abs(v - graft.objects[0]!.position[i]! - (part.position[i]! - host.position[i]!)) < 1e-9,
  ),
  "the graft follows the exact host translation",
);
const word = createWelcomeDocument("salon");
word.objects = word.objects.slice(1);
word.objects.forEach((o) => (o.position[2] = 4));
const seatedWord = seatObjectsForFloor(word, "town");
dry(seatedWord);
for (let i = 1; i < word.objects.length; i++)
  assert(
    Math.abs(
      seatedWord.objects[i]!.position[0] -
        seatedWord.objects[0]!.position[0] -
        (word.objects[i]!.position[0] - word.objects[0]!.position[0]),
    ) < 1e-9,
    "a word keeps its horizontal spacing when it fits",
  );
const welcome = validateScene(createWelcomeDocument()),
  fresh = createJellyApp(new MockJellyRuntime(welcome), welcome);
const daytimeWelcome = structuredClone(welcome);
daytimeWelcome.light.hour = 13;
assert(isWelcomeDocument(daytimeWelcome), "changing only the hour keeps the welcome layout intact");
delete daytimeWelcome.light.hour;
assert(isWelcomeDocument(daytimeWelcome), "an older welcome without an hour keeps its authored layout");
for (const floor of ["candy", "salon", "town", "candy", "town"] as const) {
  assert((await fresh.dispatch({ type: "setFloor", floor })).ok, "intact welcome changes decor");
  const expected = createWelcomeDocument(floor);
  assert(fresh.getState().document.light.hour === 23, "changing decor keeps the chosen night hour");
  assert(
    fresh
      .getState()
      .document.objects.every((o, i) => JSON.stringify(o.position) === JSON.stringify(expected.objects[i]!.position)),
    "intact welcome adopts the selected layout",
  );
  dry(fresh.getState().document as SceneDocument);
}
await fresh.dispatch({ type: "select", ids: [fresh.getState().document.objects[1]!.id] });
await fresh.dispatch({ type: "setColor", flavor: "lime" });
await fresh.dispatch({ type: "setFloor", floor: "candy" });
assert(fresh.getState().document.objects[1]!.flavor === "lime", "an authored welcome keeps its changed appearance");
await fresh.dispatch({ type: "undo" });
await fresh.dispatch({ type: "undo" });
await fresh.dispatch({ type: "setFloor", floor: "candy" });
assert(
  fresh
    .getState()
    .document.objects.every(
      (o, i) => JSON.stringify(o.position) === JSON.stringify(createWelcomeDocument("candy").objects[i]!.position),
    ),
  "undo also restores the intact-welcome state",
);
console.log(`verify-floor-seating: ${assertions} assertions passed`);
