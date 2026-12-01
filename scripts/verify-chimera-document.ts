import * as THREE from "three/webgpu";
import { HybridEngine, type HybridCheckpoint } from "../src/engines/hybrid.ts";
import {
  appendText,
  createDefaultDocument,
  createJellyApp,
  decodeScene,
  encodeScene,
  PARAMETERS,
  validateScene,
} from "../src/app/index.ts";
import type { AppCommand, JellyRuntimeAdapter, SceneDocument } from "../src/app/types.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void {
  assertions++;
  if (!ok) throw new Error(message);
}

// The default ghost with a J resting against its side: the simulation alone makes a chimera.
const initial = createDefaultDocument();
initial.objects[0]!.mascot = true;
initial.objects[0]!.mascotShape = "ghost";
appendText(initial, "J");
initial.objects[1]!.position = [0.012, 0.03, 0];
initial.objects[0]!.position = [-0.046, 0.036, 0];
const engine = new HybridEngine(new THREE.MeshBasicMaterial(), () => false);
let paused = false;
const commands = [
  "addText",
  "applyText",
  "addBlob",
  "deleteSelection",
  "duplicateSelection",
  "setColor",
  "applyRecipe",
  "setParameter",
  "setFusionMode",
  "setQuality",
  "setLight",
  "setFloor",
  "setCamera",
  "moveObjects",
  "syncGrafts",
  "alignSelection",
  "recenter",
  "setPaused",
  "frameAll",
  "reset",
  "loadScene",
] as AppCommand["type"][];
const adapter: JellyRuntimeAdapter = {
  getCapabilities: () => ({
    availableEngines: ["hybrid"],
    maxObjects: 32,
    commands,
    parameterIds: PARAMETERS.map((p) => p.id),
    history: true,
    physicalCheckpoints: true,
  }),
  captureCheckpoint: () => ({ engine: engine.capture(), paused }),
  restoreCheckpoint: (value: unknown, document?: Readonly<SceneDocument>) => {
    const checkpoint = value as { engine: HybridCheckpoint; paused: boolean };
    engine.restore(checkpoint.engine, document);
    paused = checkpoint.paused;
  },
  applyDocument: (command: AppCommand, next: Readonly<SceneDocument>, previous: Readonly<SceneDocument>) => {
    if (["reset", "loadScene", "applyText"].includes(command.type)) engine.load(next);
    else engine.applyDocument(next, previous);
  },
  perform: (command) =>
    command.type === "setPaused"
      ? ((paused = command.paused), { ok: true })
      : { ok: false, code: "unavailable", message: "not needed" },
};
engine.load(initial);
const app = createJellyApp(adapter, initial);
engine.step(3, null);
assert(
  engine.grafts().length === 1 && engine.grafts()[0]!.host === "initial-blob",
  "resting against the ghost, the J becomes part of it",
);

// What the runtime does after a spontaneous graft: one transaction, one undo step.
const transaction = app.beginTransaction("Devenir une chimère");
const synced = await app.dispatch({ type: "syncGrafts", positions: engine.positions(), grafts: engine.grafts() });
assert(synced.ok, `syncGrafts is accepted: ${synced.ok ? "" : synced.message}`);
await app.commitTransaction(transaction);
const letterId = app.getState().document.objects[1]!.id;
const recorded = app.getState().document.objects[1]!.graftedTo;
assert(recorded?.host === "initial-blob" && recorded.seat.length === 4, "the composition records the chimera");
assert(app.getState().history.undoLabel === "Devenir une chimère", "it is one undo step with its own name");

// Save, export, reload: the J comes back as part of the ghost.
const reloaded = decodeScene(encodeScene(app.getState().document));
assert(reloaded.objects[1]!.graftedTo?.host === "initial-blob", "export and import keep the chimera");
const fresh = new HybridEngine(new THREE.MeshBasicMaterial(), () => false);
fresh.load(reloaded);
assert(fresh.grafts().length === 1, "a reloaded composition is a chimera at once, without waiting");
const ghost = fresh.positions().find((p) => p.id === "initial-blob")!.position,
  j = fresh.positions().find((p) => p.id === letterId)!.position;
const seat = reloaded.objects[1]!.graftedTo!.seat;
assert(
  Math.abs(Math.hypot(j[0] - ghost[0], j[2] - ghost[2]) - Math.hypot(seat[0], seat[2])) < 0.002,
  "the reloaded part sits in its recorded seat",
);
fresh.step(1, null);
assert(fresh.grafts().length === 1, "and stays part of it");

// Undo frees the part; redo grafts it again.
await app.dispatch({ type: "undo" });
assert(
  !app.getState().document.objects[1]!.graftedTo && engine.grafts().length === 0,
  "undo frees the part in the composition and in the world",
);
await app.dispatch({ type: "redo" });
assert(app.getState().document.objects[1]!.graftedTo && engine.grafts().length === 1, "redo makes the chimera again");

// Duplicating a part does not duplicate the graft; deleting the mascot frees its parts.
await app.dispatch({ type: "select", ids: [letterId] });
await app.dispatch({ type: "duplicateSelection" });
assert(app.getState().document.objects.filter((o) => o.graftedTo).length === 1, "a copy of a part is a free letter");
await app.dispatch({ type: "select", ids: ["initial-blob"] });
await app.dispatch({ type: "deleteSelection" });
assert(
  !app.getState().document.objects.some((o) => o.graftedTo) && engine.grafts().length === 0,
  "deleting the mascot frees its parts",
);

// Validation: only letters or drops, only onto a mascot, within reach.
const base = structuredClone(initial);
base.objects[1]!.graftedTo = { host: "initial-blob", seat: [0.05, 0, 0, 0] };
assert(validateScene(base).objects[1]!.graftedTo, "a valid chimera loads");
const notMascot = structuredClone(base);
delete notMascot.objects[0]!.mascot;
delete notMascot.objects[0]!.mascotShape;
let refused = 0;
for (const bad of [
  notMascot,
  {
    ...structuredClone(base),
    objects: [
      { ...structuredClone(base.objects[0]!), graftedTo: { host: "initial-blob", seat: [0, 0, 0, 0] } },
      structuredClone(base.objects[1]!),
    ],
  },
]) {
  try {
    validateScene(bad);
  } catch {
    refused++;
  }
}
const far = structuredClone(base);
far.objects[1]!.graftedTo = { host: "initial-blob", seat: [0.9, 0, 0, 0] };
try {
  validateScene(far);
} catch {
  refused++;
}
assert(refused === 3, "a graft onto a non-mascot, a grafted mascot, or a seat out of reach is refused");
// Two mascots: the second head can be recorded, but a chimera never carries another chimera.
const duo = structuredClone(base);
duo.objects.push({
  ...structuredClone(duo.objects[0]!),
  id: "second-head",
  companionId: "second-head",
  position: [0.03, 0.036, 0],
});
delete duo.objects[1]!.graftedTo;
duo.objects[2]!.graftedTo = { host: "initial-blob", seat: [0.07, 0, 0, 0] };
assert(
  validateScene(duo).objects[2]!.graftedTo?.host === "initial-blob",
  "a second mascot can be recorded as a head of the chimera",
);
const chain = structuredClone(duo);
chain.objects[1]!.graftedTo = { host: "second-head", seat: [0.05, 0, 0, 0] };
let chained = false;
try {
  validateScene(chain);
} catch {
  chained = true;
}
assert(chained, "a carried head cannot carry a part of its own");
const legacy = structuredClone(initial);
assert(!validateScene(legacy).objects.some((o) => o.graftedTo), "compositions without chimeras load unchanged");
console.log(`verify-chimera-document: ${assertions} assertions passed`);
