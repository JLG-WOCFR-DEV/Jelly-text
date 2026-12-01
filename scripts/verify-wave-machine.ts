import * as THREE from "three/webgpu";
import { HybridEngine, type HybridCheckpoint } from "../src/engines/hybrid.ts";
import { JellyWorld, JellyBody } from "../src/physics/world.ts";
import { BASIN, basinRadius } from "../src/physics/water.ts";
import { WATER_LIMIT } from "../src/physics/water-field.ts";
import { WAVE_MODES, WAVE_SETTINGS } from "../src/physics/wave-machine.ts";
import {
  createDefaultDocument,
  createJellyApp,
  createMockApp,
  MockJellyRuntime,
  captureRecordedCommand,
  createDocumentCommandReplay,
  decodeScene,
  encodeScene,
  validateScene,
} from "../src/app/index.ts";
import type { JellyRuntimeAdapter } from "../src/app/types.ts";
import { sceneForUI } from "../src/ui/fixtures.ts";
import { PHYS } from "../src/constants.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions++;
  if (!value) throw new Error(message);
}
const advance = (world: JellyWorld, seconds: number, reduced = false) => {
  for (let i = 0; i < Math.round(seconds / PHYS.step); i++) world.step(null, reduced);
};
const old = createDefaultDocument();
assert(
  JSON.stringify(decodeScene(encodeScene(old))) === JSON.stringify(validateScene(old)),
  "old documents retain exact optional-field absence",
);
for (const invalid of [null, 1, {}, { mode: "tsunami" }, { mode: 1 }]) {
  let refused = false;
  try {
    validateScene({ ...old, waveMachine: invalid });
  } catch {
    refused = true;
  }
  assert(refused, "invalid wave-machine settings refused before runtime");
}
assert(
  !(await createMockApp().app.dispatch({ type: "setWaveMachine", mode: "swell" })).ok,
  "no basin: command refused",
);
const laboratory = createDefaultDocument();
laboratory.engine = "volumetric";
const lab = createJellyApp(new MockJellyRuntime(laboratory, ["hybrid", "volumetric"]), laboratory);
assert(!(await lab.dispatch({ type: "setWaveMachine", mode: "swell" })).ok, "laboratory: command refused");

const initial = sceneForUI("pool")!,
  material = new THREE.MeshBasicMaterial();
const engine = new HybridEngine(material, () => false);
const mock = new MockJellyRuntime(initial);
const adapter: JellyRuntimeAdapter = {
  getCapabilities: (mode) => mock.getCapabilities(mode),
  captureCheckpoint: () => engine.capture(),
  restoreCheckpoint: (checkpoint) => engine.restore(checkpoint as HybridCheckpoint),
  applyDocument: (command, next, previous) => {
    if (command.type === "loadScene" || command.type === "reset") engine.load(next);
    else engine.applyDocument(next, previous);
  },
  perform: () => ({ ok: true }),
};
engine.load(initial);
const app = createJellyApp(adapter, initial),
  before = JSON.stringify(engine.capture());
assert((await app.dispatch({ type: "setWaveMachine", mode: "swell" })).ok, "Houle accepted");
assert(app.getState().history.undoLabel === "Machine à vagues", "named undo entry");
const switched = JSON.stringify(engine.capture());
engine.step(10, null);
const after = JSON.stringify(engine.capture());
await app.dispatch({ type: "undo" });
assert(JSON.stringify(engine.capture()) === before, "undo restores whole water state");
await app.dispatch({ type: "redo" });
assert(JSON.stringify(engine.capture()) === switched, "redo restores exact source phase");
engine.step(10, null);
assert(JSON.stringify(engine.capture()) === after, "redo evolves identically (stronger than 1e-6 positions)");
const intent = captureRecordedCommand({ type: "setWaveMachine", mode: "swell" }, { document: initial, selection: [] })!;
for (let pass = 0; pass < 2; pass++) {
  engine.load(initial);
  const replay = createDocumentCommandReplay(adapter, initial);
  await replay.apply(intent);
  engine.step(10, null);
  assert(JSON.stringify(engine.capture()) === after, `10 second command replay ${pass + 1} is exact`);
}
engine.dispose();
material.dispose();

const results = [];
for (const mode of WAVE_MODES.slice(1)) {
  const world = new JellyWorld();
  world.setBasin(true);
  world.setWaveMachine(mode);
  const body = new JellyBody("blob", "lime", 0.12, BASIN.level + 0.012, 0, true);
  world.bodies = [body];
  let maxHeight = 0,
    events = 0,
    lastEvent = -10;
  world.onBodyEvent = (event) => {
    if (event.type === "waveLift" || event.type === "waveHit") {
      events++;
      assert((event.intensity ?? 0) > 0, "wave events carry intensity");
      assert(world.water!.ticks * PHYS.step - lastEvent >= 0.79, "per-body crest cadence bounded");
      lastEvent = world.water!.ticks * PHYS.step;
    }
  };
  advance(world, 1.5);
  assert(
    Math.abs(world.waveMachine.state.amplitude - WAVE_SETTINGS[mode].amplitude) < 1e-8,
    `${mode}: starts over 1.5 seconds`,
  );
  for (let frame = 0; frame < 60 * 40; frame++) {
    advance(world, 1 / 60);
    if (frame % 30 === 0) maxHeight = Math.max(maxHeight, ...world.water!.heights);
    assert(basinRadius(body.px, body.pz) < 1, "waves cannot push a submerged body through the wall");
  }
  results.push({ mode, maxHeight, drift: body.px - 0.12, events });
  assert(maxHeight <= WATER_LIMIT && BASIN.level + maxHeight < BASIN.rim, `${mode}: crest remains below coping`);
  assert(events > 0, `${mode}: crests lift a body at the opposite side`);
  assert(body.px > (mode === "gentle" ? 0.1201 : 0.121), `${mode}: net drift follows the outgoing wave`);
  world.setWaveMachine("off");
  advance(world, 2);
  assert(world.waveMachine.state.amplitude < 1e-12, "stops over 2 seconds");
  world.setWaveMachine("storm");
  advance(world, 2, true);
  assert(
    world.waveMachine.state.effective === "gentle" && world.waveMachine.state.amplitude <= 0.002,
    "reduced motion caps effective source at Douce",
  );
}
console.log(JSON.stringify({ kind: "wave-machine-verification", assertions, results }));
