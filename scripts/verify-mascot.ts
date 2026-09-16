const assert = {
  ok(value: unknown, message = "Assertion failed") { if (!value) throw new Error(message); },
  equal(actual: unknown, expected: unknown) { if (actual !== expected) throw new Error(`Expected ${expected}, got ${actual}`); },
  deepEqual(actual: unknown, expected: unknown) { if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error("Values differ"); },
};
import { createMockApp, validateScene } from "../src/app/index.ts";
import { MascotFaces, mascotExpression, mascotSurfacePoint } from "../src/graphics/mascot.ts";
import { FACE_BOARD, expressionBoard, mouthCurveY } from "../src/graphics/expression.ts";
import { bodySdf, type BodySample } from "../src/sdf/field.ts";
import { localAnchor, worldAnchor } from "../src/sdf/topology.ts";
import { packGpuScene, SCENE_FLOATS } from "../src/sdf/gpu-field.ts";
import { createCage } from "../src/physics/cage.ts";
import { BLOB_RADIUS } from "../src/constants.ts";
import { captureRecordedCommand, applyRecordedDocumentCommand } from "../src/app/replay-command.ts";

const { app } = createMockApp();
const before = app.getState().document;
assert.equal((await app.dispatch({ type: "addBlob", mascot: true })).ok, true);
const mascot = app.getState().document.objects.at(-1)!;
assert.equal(mascot.mascot, true);
assert.equal(validateScene(JSON.parse(JSON.stringify(app.getState().document))).objects.at(-1)!.mascot, true);
assert.equal(app.getState().history.undoLabel, "Ajouter une mascotte");
await app.dispatch({ type: "undo" });
assert.deepEqual(app.getState().document.objects, before.objects);
await app.dispatch({ type: "redo" });
assert.equal(app.getState().document.objects.at(-1)!.mascot, true);
await app.dispatch({ type: "select", ids: [mascot.id] });
await app.dispatch({ type: "duplicateSelection" });
assert.equal(app.getState().document.objects.at(-1)!.mascot, true);
await app.dispatch({ type: "undo" });
const original = app.getState().document;
const transaction = app.beginTransaction("Déplacer un objet");
const moves = [.1, .2, .3].map(x => app.dispatch({ type: "moveObjects", positions: [{ id: mascot.id, position: [x, .1, 0] }] }));
await app.commitTransaction(transaction);
assert.ok((await Promise.all(moves)).every(result => result.ok));
await app.dispatch({ type: "undo" });
assert.deepEqual(app.getState().document, original);
await app.dispatch({ type: "redo" });
assert.deepEqual(app.getState().document.objects.at(-1)!.position, [.3, .1, 0]);
assert.equal((await app.dispatch({ type: "setEngine", engine: "volumetric" })).ok, false);
assert.equal(app.getState().document.engine, "hybrid");
const replay = createMockApp().app;
await applyRecordedDocumentCommand(replay, captureRecordedCommand({ type: "addBlob", mascot: true }, { document: before, selection: [] })!);
assert.equal(replay.getState().document.objects.at(-1)!.mascot, true);

const body: BodySample = {
  id: 1, char: "blob", flavor: "lime", px: .1, py: .2, pz: -.1,
  squash: .72, scale: 1.3, slurp: .2, grabbing: false,
  grabLocalX: 0, grabLocalY: 0, grabLocalZ: 0, grabDispX: 0, grabDispY: 0, grabDispZ: 0,
  fusion: 0, radius: BLOB_RADIUS, geometry: { size: 1.2, thickness: 1, roundness: 1 },
  cage: createCage(.07, .07, .07), mascot: true,
};
for (let i = 0; i < 8; i++) (body.cage!.displacements as number[])[i * 3] = i & 2 ? .007 : -.004;
for (const x of [-.014, 0, .014]) for (const y of [-.013, 0, .013]) {
  assert.ok(Math.abs(bodySdf(...mascotSurfacePoint(body, x, y), body)) < .0004, "face stays on the deformed SDF surface");
}
const yawed: BodySample = { ...body, yaw: Math.PI / 2 };
const restFront = mascotSurfacePoint({ ...body, yaw: 0 }, 0, 0.006);
const turned = mascotSurfacePoint(yawed, 0, 0.006);
assert.ok(Math.abs((turned[0] - yawed.px) - (restFront[2] - body.pz)) < 1e-6, "yaw π/2 carries the face toward +X");
assert.ok(Math.abs(bodySdf(...turned, yawed)) < .0004, "yawed face stays on the SDF");
const back = worldAnchor(yawed, localAnchor(yawed, turned));
assert.ok(Math.hypot(back[0] - turned[0], back[1] - turned[1], back[2] - turned[2]) < 1e-6, "anchor roundtrip keeps yaw");
const packed = new Float32Array(SCENE_FLOATS);
packGpuScene(packed, [yawed], [], [], []);
assert.ok(Math.abs(packed[30]! - Math.PI / 2) < 1e-6, "GPU extra.z carries mascot yaw");
assert.ok(mascotExpression(4.49, false, false).eyeOpen < .1);
assert.equal(mascotExpression(4.49, false, true).eyeOpen, 1);
assert.equal(mascotExpression(1, true, false).mouthOpen, 1);
assert.ok(mascotExpression(1, false, false, 0, { impactAge: 0 }).eyeOpen < .2);
assert.ok(mascotExpression(1, false, false, 0, { vy: 0.4 }).mouthOpen > .4);
assert.ok(mascotExpression(1, false, false, 0, { walking: true }).lookY > mascotExpression(1, false, false).lookY);
const board = expressionBoard(1.2);
for (const situation of FACE_BOARD) {
  const pose = board[situation];
  for (const x of [-.0065, 0, .0065]) {
    const y = mouthCurveY(x, -.0058, pose);
    assert.ok(Math.abs(bodySdf(...mascotSurfacePoint(body, x, y), body)) < .0004, `${situation} mouth stays on the SDF`);
  }
}
const faces = new MascotFaces();
faces.update(app.getState().document, [body], id => id === mascot.id ? 1 : null, 1, false);
assert.equal(faces.group.children.length, 1);
assert.equal(faces.group.children[0]!.children.length, 7);
await app.dispatch({ type: "addBlob", mascot: true });
const second = app.getState().document.objects.at(-1)!;
const body2: BodySample = { ...body, id: 2, px: .25, grabbing: true, cage: createCage(.07, .07, .07) };
faces.update(app.getState().document, [body, body2], id => id === mascot.id ? 1 : id === second.id ? 2 : null, 1, false);
assert.equal(faces.group.children.length, 2);
await app.dispatch({ type: "undo" });
await app.dispatch({ type: "select", ids: [mascot.id] });
await app.dispatch({ type: "deleteSelection" });
faces.update(app.getState().document, [body], () => 1, 1, false);
assert.equal(faces.group.children.length, 0);
faces.dispose();
console.log("verify-mascot: serialization, history, duplication, queued movement, replay, surface attachment, expressions and removal passed");
