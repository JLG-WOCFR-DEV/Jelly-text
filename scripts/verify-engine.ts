import * as THREE from "three/webgpu";
import { HybridEngine, type HybridCheckpoint } from "../src/engines/hybrid.ts";
import { createDefaultDocument, appendText, createJellyApp, PARAMETERS } from "../src/app/index.ts";
import type { AppCommand, CommandResult, JellyRuntimeAdapter, SceneDocument } from "../src/app/types.ts";
import type { GrabState } from "../src/physics/world.ts";
import { cageEnergy } from "../src/physics/cage.ts";
import { PHYS } from "../src/constants.ts";
import { LOGIC_STEP, LOGIC_SUBSTEPS, MAX_CATCH_UP } from "../src/physics/interactive-clock.ts";
import { RecordingTimeline } from "../src/app/index.ts";
function assert(value: unknown, message: string): void {
  if (!value) throw new Error(message);
}
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, entry]) => [key, canonical(entry)]),
    );
  return value;
}
function equal(a: unknown, b: unknown, message: string): void {
  assert(
    JSON.stringify(canonical(a)) === JSON.stringify(canonical(b)),
    `${message}\nactual: ${JSON.stringify(a)}\nexpected: ${JSON.stringify(b)}`,
  );
}
function ok(result: CommandResult, message: string): void {
  assert(result.ok, `${message}${result.ok ? "" : `: ${result.message}`}`);
}
const initial = createDefaultDocument();
appendText(initial, "O");
initial.objects[1]!.position = [0.095, 0.16, 0];
const material = new THREE.MeshBasicMaterial();
// No renderer is attached: this tests the real world and checkpoint path, not GPU pixels.
const engine = new HybridEngine(material, () => false);
let paused = false,
  loads = 0,
  failAfterApply = false;
type Checkpoint = { engine: HybridCheckpoint; paused: boolean };
const adapter: JellyRuntimeAdapter = {
  getCapabilities: () => ({
    availableEngines: ["hybrid"],
    maxObjects: 32,
    commands: [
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
      "alignSelection",
      "recenter",
      "setPaused",
      "frameAll",
      "reset",
      "loadScene",
    ],
    parameterIds: PARAMETERS.map((p) => p.id),
    history: true,
    physicalCheckpoints: true,
  }),
  captureCheckpoint: (): Checkpoint => ({ engine: engine.capture(), paused }),
  restoreCheckpoint: (value: unknown) => {
    const checkpoint = value as Checkpoint;
    engine.restore(checkpoint.engine);
    paused = checkpoint.paused;
  },
  applyDocument: (command: AppCommand, next: Readonly<SceneDocument>, previous: Readonly<SceneDocument>) => {
    if (["reset", "loadScene", "applyText"].includes(command.type)) {
      engine.load(next);
      loads++;
    } else engine.applyDocument(next, previous);
    if (failAfterApply) {
      failAfterApply = false;
      throw new Error("injected post-apply failure");
    }
  },
  perform: (command) => {
    if (command.type === "setPaused") {
      paused = command.paused;
      return { ok: true };
    }
    return { ok: false, code: "unavailable", message: "Not needed by physical integration test" };
  },
};
engine.load(initial);
const app = createJellyApp(adapter, initial);
try {
  const clockStart = engine.capture();
  for (const hitch of [0.1, 0.25, 0.4]) {
    engine.restore(clockStart);
    const timeline = new RecordingTimeline();
    let movementSeconds = 0;
    // Plan 020, A6: a hitch is simulated whole up to a quarter of a second, the logic running every four substeps;
    // only the excess is dropped. The machine keeps up here: the overload guard has its own test (verify-fixed-step).
    let logicRuns = 0;
    const tick = engine.stepInteractive(
      hitch,
      null,
      (seconds) => {
        movementSeconds = seconds;
        logicRuns++;
      },
      null,
      () => false,
    );
    timeline.advance(tick.simulatedSeconds);
    assert(
      tick.substeps === Math.round(Math.min(hitch, MAX_CATCH_UP) / PHYS.step) &&
        logicRuns === tick.substeps / LOGIC_SUBSTEPS,
      `${hitch}s hitch is simulated up to ${MAX_CATCH_UP}s, the logic every ${LOGIC_SUBSTEPS} substeps; got ${tick.substeps} substeps and ${logicRuns} logic runs`,
    );
    assert(
      Math.abs(engine.capture().world.time - clockStart.world.time - tick.substeps * PHYS.step) < 1e-9,
      "reported substeps measure real world progress",
    );
    assert(
      movementSeconds === LOGIC_STEP &&
        Math.abs(tick.simulatedSeconds - tick.acceptedSeconds) < 1e-9 &&
        Math.abs(timeline.elapsedMs - tick.simulatedSeconds * 1000) < 1e-8,
      "movement runs in logic steps and recording uses simulated time",
    );
    assert(
      Math.abs(tick.acceptedSeconds + tick.discardedSeconds - hitch) < 1e-9,
      "discarded real time is accounted for",
    );
    const following = engine.stepInteractive(1 / 60, null);
    assert(following.substeps === 4, "discarded hitch time never becomes next-frame debt");
  }
  engine.restore(clockStart);
  const exactSteps = engine.step(0.4, null);
  assert(exactSteps === 96, "exact replay/capture path still simulates all 400ms");
  for (const hz of [30, 60, 90, 120, 144]) {
    engine.restore(clockStart);
    for (let frame = 0; frame < hz; frame++) engine.stepInteractive(1 / hz, null);
    assert(
      Math.abs(engine.capture().world.time - clockStart.world.time - 1) < 1e-9,
      `${hz}Hz retains fractional steps`,
    );
  }
  engine.restore(clockStart);
  const initialEngine = engine.capture(),
    initialDocument = JSON.stringify(app.getState().document);
  engine.step(0.55, null);
  assert(engine.world.bodies[1]!.py < initial.objects[1]!.position[1] - 0.04, "real body falls under gravity");
  assert(JSON.stringify(app.getState().document) === initialDocument, "physics frames never rewrite document");
  assert(!app.getState().history.canUndo, "physics frames alone never create undo history");
  assert(engine.surface.metrics.vertices === null, "test does not invent GPU rendering metrics");
  const objectId = initial.objects[1]!.id,
    id = engine.physicalId(objectId)!;
  assert(engine.objectId(id) === objectId, "document/physical ID mapping is reversible");
  const beforeDrag = engine.capture(),
    documentBeforeDrag = structuredClone(app.getState().document);
  const transaction = app.beginTransaction("Déplacer une lettre");
  // Production ordering: open synchronously before enqueueing selection.
  const selection = app.dispatch({ type: "select", ids: [objectId] });
  const body = engine.world.bodies.find((b) => b.id === id)!;
  const hit: [number, number, number] = [body.px + 0.018, body.py + 0.022, body.pz + 0.008];
  engine.world.beginGrab(id, ...hit);
  const grab: GrabState = {
    bodyId: id,
    targetX: hit[0] + 0.045,
    targetY: hit[1] + 0.075,
    targetZ: hit[2] + 0.015,
    velX: 0.35,
    velY: 0.22,
    velZ: 0.06,
  };
  engine.step(0.2, grab);
  await selection;
  assert(body.grabbing && cageEnergy(body.cage) > 0.0001, "real drag deforms physical cage inside transaction");
  assert(
    JSON.stringify(app.getState().document) === initialDocument,
    "uncommitted physical gesture keeps document separate",
  );
  engine.world.endGrab(grab);
  const releasedVelocity = [body.vx, body.vy, body.vz];
  const persisted = app.dispatch({ type: "moveObjects", positions: engine.positions() });
  const committing = app.commitTransaction(transaction);
  ok(await persisted, "persist drag positions");
  await committing;
  equal([body.vx, body.vy, body.vz], releasedVelocity, "persisting live positions retains release momentum");
  const afterDrag = engine.capture(),
    documentAfterDrag = structuredClone(app.getState().document);
  assert(app.getState().history.undoLabel === "Déplacer une lettre", "whole gesture has one named history entry");
  ok(await app.dispatch({ type: "undo" }), "undo real gesture");
  equal(engine.capture(), beforeDrag, "undo restores exact pre-grab world, cage, links, timers, accumulator and IDs");
  equal(app.getState().document, documentBeforeDrag, "undo restores pre-grab document");
  assert(!engine.world.bodies.some((b) => b.grabbing), "undo leaves no pointer attachment");
  assert(!app.getState().history.canUndo && app.getState().history.canRedo, "drag created exactly one undo entry");
  ok(await app.dispatch({ type: "redo" }), "redo real gesture");
  equal(engine.capture(), afterDrag, "redo restores exact committed physical state");
  equal(app.getState().document, documentAfterDrag, "redo restores committed positions");

  const beforeSlider = engine.capture(),
    selectedBody = engine.world.bodies.find((b) => b.id === id)!,
    existingCage = selectedBody.cage;
  const slider = app.beginTransaction("Régler la souplesse");
  for (const value of [0.2, 0.45, 0.9])
    ok(await app.dispatch({ type: "setParameter", id: "softness", value }), "slider preview");
  await app.commitTransaction(slider);
  assert(
    selectedBody.config.softness === 0.9 && selectedBody.cage === existingCage,
    "material previews change actual config without rebuilding cage",
  );
  const afterSlider = engine.capture();
  ok(await app.dispatch({ type: "undo" }), "undo slider");
  equal(engine.capture(), beforeSlider, "one undo restores all slider previews");
  assert(app.getState().history.undoLabel === "Déplacer une lettre", "no intermediate slider history entries");
  ok(await app.dispatch({ type: "redo" }), "redo slider");
  equal(engine.capture(), afterSlider, "redo restores final slider state");
  const cancelled = app.beginTransaction("Aperçu annulé");
  ok(await app.dispatch({ type: "setParameter", id: "softness", value: 0.1 }), "cancel preview");
  await app.cancelTransaction(cancelled);
  equal(engine.capture(), afterSlider, "cancel restores genuine physical checkpoint");
  assert(app.getState().history.undoLabel === "Régler la souplesse", "cancel adds no history entry");

  // Return the document to its initial recipe, while keeping the settled physical state.
  ok(await app.dispatch({ type: "undo" }), "undo slider for reset scenario");
  ok(await app.dispatch({ type: "undo" }), "undo drag for reset scenario");
  const preReset = engine.capture();
  assert(
    JSON.stringify(preReset) !== JSON.stringify(initialEngine),
    "pre-reset physical state differs from initial despite identical document",
  );
  equal(app.getState().document, initial, "document already equals initial recipe");
  const loadsBefore = loads;
  ok(await app.dispatch({ type: "reset" }), "reset physical state without document change");
  assert(loads === loadsBefore + 1, "reset always reaches real engine");
  equal(engine.capture(), initialEngine, "reset restores initial positions, cage, timer and ID mapping");
  ok(await app.dispatch({ type: "undo" }), "undo reset");
  equal(engine.capture(), preReset, "undo reset restores prior simulated state");
  ok(await app.dispatch({ type: "redo" }), "redo reset");
  equal(engine.capture(), initialEngine, "redo reset restores initial physical state");

  const bounceBody = engine.world.bodies.find((b) => b.id === id)!;
  const beforeBounce = engine.capture();
  const bounceTx = app.beginTransaction("Faire rebondir");
  engine.world.bounce([id]);
  if (bounceBody.mascot) {
    assert(bounceBody.windup > 0 && bounceBody.vy < 0.1, "a grounded mascot crouches before leaving");
    for (let i = 0; i < 60 && bounceBody.windup > 0; i++) engine.world.step(null, false);
  }
  assert(bounceBody.vy >= 0.5, "bounce impulse is live before commit");
  await app.commitTransaction(bounceTx);
  assert(app.getState().history.undoLabel === "Faire rebondir", "bounce is one named history entry");
  ok(await app.dispatch({ type: "undo" }), "undo bounce");
  equal(engine.capture(), beforeBounce, "undo bounce restores velocities and cage");
  ok(await app.dispatch({ type: "redo" }), "redo bounce");
  ok(await app.dispatch({ type: "undo" }), "undo bounce before deletion tests");

  ok(await app.dispatch({ type: "select", ids: [objectId] }), "select letter for deletion");
  const beforeDelete = engine.capture();
  ok(await app.dispatch({ type: "deleteSelection" }), "delete physical letter");
  assert(
    engine.physicalId(objectId) === null && !engine.world.bodies.some((b) => b.id === id),
    "deletion removes body and ID map",
  );
  ok(await app.dispatch({ type: "undo" }), "undo deletion");
  equal(engine.capture(), beforeDelete, "undo deletion restores original physical IDs and state");
  assert(engine.physicalId(objectId) === id, "restored ID remains stable");
  ok(await app.dispatch({ type: "addText", text: "AA" }), "add repeated letters after restored checkpoint");
  const ids = engine.world.bodies.map((b) => b.id);
  assert(new Set(ids).size === ids.length, "new insertions after restore never duplicate live physical IDs");
  for (const object of app.getState().document.objects) {
    const physical = engine.physicalId(object.id);
    assert(
      physical !== null && engine.objectId(physical) === object.id,
      "all restored and newly added mappings are bijective",
    );
  }
  const beforeFailure = engine.capture(),
    docBeforeFailure = structuredClone(app.getState().document);
  failAfterApply = true;
  const failure = await app.dispatch({ type: "applyText", text: "JELLY" });
  assert(!failure.ok, "post-apply engine failure is reported");
  equal(engine.capture(), beforeFailure, "failed structural application rolls back actual world and IDs");
  equal(app.getState().document, docBeforeFailure, "failed structural application preserves document");
  console.log(
    "verify-engine: ok (real hybrid checkpoints, gesture commit/undo/redo, release momentum, bounce undo, slider history, reset, ID restoration and rollback)",
  );
} finally {
  engine.dispose();
  material.dispose();
}
