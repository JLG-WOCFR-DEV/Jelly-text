const assert = {
  ok(value: unknown, message = "Assertion failed") {
    if (!value) throw new Error(message);
  },
  equal(actual: unknown, expected: unknown, message?: string) {
    if (actual !== expected) throw new Error(message ?? `Expected ${expected}, got ${actual}`);
  },
  deepEqual(actual: unknown, expected: unknown, message?: string) {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(message ?? "Values differ");
  },
  throws(run: () => unknown, pattern: RegExp, message?: string) {
    try {
      run();
    } catch (error) {
      if (pattern.test(String(error))) return;
      throw error;
    }
    throw new Error(message ?? "Expected an error");
  },
};
import { createMockApp, validateScene } from "../src/app/index.ts";
import { MascotFaces, mascotExpression, mascotSurfacePoint, mascotBodyPoint } from "../src/graphics/mascot.ts";
import { MASCOT_DROP, mascotDropTaper } from "../src/sdf/mascot-profile.ts";
import {
  FACE_BOARD,
  expressionBoard,
  mouthCurveY,
  eyelidCurveY,
  eyebrowY,
  mouthOpening,
  mouthWidth,
  cheekWarmth,
  tongueReveal,
  blinkWeight,
  FaceController,
  faceCuesFromBody,
  type FacePose,
} from "../src/graphics/expression.ts";
import { bodySdf, bodyHalfHeight, FLAVOR_OPTICS, type BodySample } from "../src/sdf/field.ts";
import { BREATH, breathingSamples, breathWeight } from "../src/graphics/mascot-breath.ts";
import { CALM_MOOD, MoodTracker, STARTLE_SPEED, moodLook, stepMood, stimulate } from "../src/graphics/mascot-mood.ts";
import { risenHeight } from "../src/graphics/bubbles.ts";
import { EATEN_SCALE, eatenSlot, glyphBeads } from "../src/graphics/eaten-letters.ts";
import { MAX_EATEN, encodeScene, decodeScene } from "../src/app/index.ts";
import { MASCOT_SHAPES, sdMascotUnit } from "../src/sdf/mascot-shapes.ts";
import { idleGaze } from "../src/graphics/expression.ts";
import { mascotGelColor } from "../src/sdf/mascot-optics.ts";
import { localAnchor, worldAnchor } from "../src/sdf/topology.ts";
import { packGpuScene, SCENE_FLOATS, BODY_FLOATS, LINK_OFFSET } from "../src/sdf/gpu-field.ts";
import { createCage } from "../src/physics/cage.ts";
import { BLOB_RADIUS, LETTER, PHYS } from "../src/constants.ts";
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
const moves = [0.1, 0.2, 0.3].map((x) =>
  app.dispatch({ type: "moveObjects", positions: [{ id: mascot.id, position: [x, 0.1, 0] }] }),
);
await app.commitTransaction(transaction);
assert.ok((await Promise.all(moves)).every((result) => result.ok));
await app.dispatch({ type: "undo" });
assert.deepEqual(app.getState().document, original);
await app.dispatch({ type: "redo" });
assert.deepEqual(app.getState().document.objects.at(-1)!.position, [0.3, 0.1, 0]);
assert.equal((await app.dispatch({ type: "setEngine", engine: "volumetric" })).ok, false);
assert.equal(app.getState().document.engine, "hybrid");
const replay = createMockApp().app;
await applyRecordedDocumentCommand(
  replay,
  captureRecordedCommand({ type: "addBlob", mascot: true }, { document: before, selection: [] })!,
);
assert.equal(replay.getState().document.objects.at(-1)!.mascot, true);

const body: BodySample = {
  id: 1,
  char: "blob",
  flavor: "lime",
  px: 0.1,
  py: 0.2,
  pz: -0.1,
  squash: 0.72,
  scale: 1.3,
  slurp: 0.2,
  grabbing: false,
  grabLocalX: 0,
  grabLocalY: 0,
  grabLocalZ: 0,
  grabDispX: 0,
  grabDispY: 0,
  grabDispZ: 0,
  fusion: 0,
  radius: BLOB_RADIUS,
  geometry: { size: 1.2, thickness: 1, roundness: 1 },
  cage: createCage(0.07, 0.07, 0.07),
  mascot: true,
};
for (let i = 0; i < 8; i++) (body.cage!.displacements as number[])[i * 3] = i & 2 ? 0.007 : -0.004;
for (const x of [-0.014, 0, 0.014])
  for (const y of [-0.013, 0, 0.013]) {
    assert.ok(
      Math.abs(bodySdf(...mascotSurfacePoint(body, x, y), body)) < 0.0004,
      "face stays on the deformed SDF surface",
    );
  }
const yawed: BodySample = { ...body, yaw: Math.PI / 2 };
const restFront = mascotSurfacePoint({ ...body, yaw: 0 }, 0, 0.006);
const turned = mascotSurfacePoint(yawed, 0, 0.006);
assert.ok(Math.abs(turned[0] - yawed.px - (restFront[2] - body.pz)) < 1e-6, "yaw π/2 carries the face toward +X");
assert.ok(Math.abs(bodySdf(...turned, yawed)) < 0.0004, "yawed face stays on the SDF");
const back = worldAnchor(yawed, localAnchor(yawed, turned));
assert.ok(
  Math.hypot(back[0] - turned[0], back[1] - turned[1], back[2] - turned[2]) < 1e-6,
  "anchor roundtrip keeps yaw",
);
const packed = new Float32Array(SCENE_FLOATS);
packGpuScene(packed, [yawed], [], [], []);
assert.ok(Math.abs(packed[30]! - Math.PI / 2) < 1e-6, "GPU extra.z carries mascot yaw");
assert.ok(mascotExpression(4.49, false, false).eyeOpen < 0.1);
assert.equal(mascotExpression(4.49, false, true).eyeOpen, 1);
assert.ok(mascotExpression(1, true, false).mouthOpen >= 0.5);
assert.ok(mascotExpression(1, false, false, 0, { impactAge: 0 }).eyeOpen < 0.2);
assert.ok(mascotExpression(1, false, false, 0, { vy: 0.4 }).mouthOpen > 0.4);
assert.ok(mascotExpression(1, false, false, 0, { walking: true }).lookY > mascotExpression(1, false, false).lookY);
const board = expressionBoard(1.2);
for (const situation of FACE_BOARD) {
  const pose = board[situation];
  for (const x of [-0.0065, 0, 0.0065]) {
    const y = mouthCurveY(x, -0.0058, pose);
    assert.ok(
      Math.abs(bodySdf(...mascotSurfacePoint(body, x, y), body)) < 0.0004,
      `${situation} mouth stays on the SDF`,
    );
  }
}
const faces = new MascotFaces();
faces.update(app.getState().document, [body], (id) => (id === mascot.id ? 1 : null), 1, false);
assert.equal(faces.group.children.length, 1);
assert.equal(faces.group.children[0]!.children.length, 12);
await app.dispatch({ type: "addBlob", mascot: true });
const second = app.getState().document.objects.at(-1)!;
const body2: BodySample = { ...body, id: 2, px: 0.25, grabbing: true, cage: createCage(0.07, 0.07, 0.07) };
faces.update(
  app.getState().document,
  [body, body2],
  (id) => (id === mascot.id ? 1 : id === second.id ? 2 : null),
  1,
  false,
);
assert.equal(faces.group.children.length, 2);
await app.dispatch({ type: "undo" });
await app.dispatch({ type: "select", ids: [mascot.id] });
await app.dispatch({ type: "deleteSelection" });
faces.update(app.getState().document, [body], () => 1, 1, false);
assert.equal(faces.group.children.length, 0);
faces.dispose();
console.log(
  "verify-mascot: serialization, history, duplication, queued movement, replay, surface attachment, expressions and removal passed",
);

// The dedicated skin must agree with the existing implicit shape and picking,
// including size, cage shear, yaw and compression. No WebGPU context required.
import * as THREE from "three/webgpu";
const { MascotSurfaces } = await import("../src/graphics/mascot-surface.ts");
const { BrickPlanner } = await import("../src/sdf/bricks.ts");
const parent = new THREE.Mesh();
const skins = new MascotSurfaces(parent);
for (const size of [0.5, 1, 2])
  for (const squash of [0.55, 1, 1.4]) {
    const sample = { ...body, geometry: { size, thickness: 1, roundness: 1 }, squash, yaw: 0.73 };
    skins.update([sample]);
    const mesh = parent.children[0] as THREE.Mesh;
    const vertices = mesh.geometry.getAttribute("position");
    const normals = mesh.geometry.getAttribute("normal");
    for (let i = 0; i < vertices.count; i += 13) {
      assert.ok(
        Math.abs(bodySdf(vertices.getX(i), vertices.getY(i), vertices.getZ(i), sample)) < 0.0004,
        "smooth skin matches picking under deformation",
      );
      assert.ok(
        Math.abs(Math.hypot(normals.getX(i), normals.getY(i), normals.getZ(i)) - 1) < 0.001,
        "smooth normals stay finite and normalized",
      );
    }
    packGpuScene(packed, [sample], [], [], []);
    const tint = mesh.geometry.getAttribute("jellyColor"),
      optics = mesh.geometry.getAttribute("jellyAtten");
    for (let channel = 0; channel < 3; channel++) {
      assert.ok(Math.abs(tint.array[channel]! - packed[8 + channel]!) < 1e-6, "fusion preserves the skin tint");
      assert.ok(Math.abs(optics.array[channel]! - packed[12 + channel]!) < 1e-6, "fusion preserves absorption");
    }
    assert.ok(
      Math.abs(optics.getW(0) - packed[31]!) < 1e-6,
      "fusion preserves optical diameter at every size/compression",
    );
    assert.equal(skins.update([sample]), false);
  }
// Repeated rebounds alter pose, not the eight-node cage shape. Reuse the
// expensive local normals while keeping the world-space skin exact.
const cachedBody = { ...body, cage: createCage(0.07, 0.07, 0.07), px: 0, py: 0.04, pz: 0, squash: 1, yaw: 0 };
skins.update([cachedBody]);
const cachedMesh = parent.children[0] as THREE.Mesh;
const computeNormals = cachedMesh.geometry.computeVertexNormals.bind(cachedMesh.geometry);
let normalRebuilds = 0;
cachedMesh.geometry.computeVertexNormals = () => {
  normalRebuilds++;
  computeNormals();
};
for (let frame = 0; frame < 30; frame++) {
  cachedBody.px = frame * 0.002;
  cachedBody.py = 0.04 + frame * 0.001;
  cachedBody.squash = 0.55 + frame * 0.03;
  cachedBody.yaw = frame * 0.04;
  skins.update([cachedBody]);
}
assert.equal(normalRebuilds, 0, "rebound pose must not rebuild cage normals");
(cachedBody.cage.displacements as number[])[3] = 0.003;
skins.update([cachedBody]);
assert.equal(normalRebuilds, 1, "an in-place cage edit must rebuild the skin");
// Differential oracle: the original complete world-space rebuild, including
// its seam/pole averaging. Check every vertex, not just silhouette samples.
const reference = new THREE.SphereGeometry(1, 64, 48);
const referenceRest = Float32Array.from(reference.attributes.position.array);
for (let i = 0; i < referenceRest.length; i += 3) {
  const y = BLOB_RADIUS * (MASCOT_DROP.lift + MASCOT_DROP.ry * referenceRest[i + 1]!);
  const radius = BLOB_RADIUS * MASCOT_DROP.rx * mascotDropTaper(y / BLOB_RADIUS);
  referenceRest[i] *= radius;
  referenceRest[i + 1] = y;
  referenceRest[i + 2] *= radius;
}
for (const size of [0.5, 1, 2])
  for (const squash of [0.42, 0.55, 1, 1.4]) {
    cachedBody.geometry = { size, thickness: 1, roundness: 1 };
    cachedBody.squash = squash;
    cachedBody.yaw = 0.73;
    skins.update([cachedBody]);
    const rp = reference.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < rp.count; i++)
      rp.setXYZ(
        i,
        ...mascotBodyPoint(cachedBody, referenceRest[i * 3]!, referenceRest[i * 3 + 1]!, referenceRest[i * 3 + 2]!),
      );
    reference.computeVertexNormals();
    const rn = reference.attributes.normal as THREE.BufferAttribute;
    for (let row = 0; row <= 48; row++) {
      const first = row * 65,
        indices = row === 0 || row === 48 ? Array.from({ length: 65 }, (_, i) => first + i) : [first, first + 64];
      const average = new THREE.Vector3();
      for (const i of indices) average.add(new THREE.Vector3().fromBufferAttribute(rn, i));
      average.normalize();
      for (const i of indices) rn.setXYZ(i, average.x, average.y, average.z);
    }
    const actualP = cachedMesh.geometry.attributes.position as THREE.BufferAttribute;
    const actualN = cachedMesh.geometry.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < rp.count; i++) {
      assert.ok(
        new THREE.Vector3().fromBufferAttribute(actualP, i).distanceTo(new THREE.Vector3().fromBufferAttribute(rp, i)) <
          1e-7,
        "cached positions match the original full rebuild",
      );
      assert.ok(
        new THREE.Vector3().fromBufferAttribute(actualN, i).distanceTo(new THREE.Vector3().fromBufferAttribute(rn, i)) <
          0.001,
        "cached normals match the original full rebuild, including poles/seam",
      );
    }
    assert.ok(cachedMesh.matrix.equals(new THREE.Matrix4()), "model scale cannot multiply optical thickness twice");
  }
reference.dispose();
const beforeColorPositions = (cachedMesh.geometry.attributes.position as THREE.BufferAttribute).version;
cachedBody.flavor = "strawberry";
skins.update([cachedBody]);
assert.equal((cachedMesh.geometry.attributes.position as THREE.BufferAttribute).version, beforeColorPositions);
// Out of view: hidden and left alone, even while it walks; back in view it catches up at once.
const hiddenPositions = (cachedMesh.geometry.attributes.position as THREE.BufferAttribute).version;
assert.equal(
  skins.update([{ ...cachedBody, px: cachedBody.px + 0.2 }], undefined, () => false),
  true,
);
assert.equal(cachedMesh.visible, false);
assert.equal((cachedMesh.geometry.attributes.position as THREE.BufferAttribute).version, hiddenPositions);
assert.equal(
  skins.update([{ ...cachedBody, px: cachedBody.px + 0.3 }], undefined, () => false),
  false,
);
assert.equal(
  skins.update([{ ...cachedBody, px: cachedBody.px + 0.3 }], undefined, () => true),
  true,
);
assert.equal(cachedMesh.visible, true);
assert.ok((cachedMesh.geometry.attributes.position as THREE.BufferAttribute).version > hiddenPositions);
const budgetSample = {
  ...body,
  px: 0,
  py: 0.04,
  pz: 0,
  geometry: { size: 1, thickness: 1, roundness: 1 },
  squash: 1,
  scale: 1,
  slurp: 0,
};
let fineBricks: number | string;
try {
  fineBricks = new BrickPlanner(0.0027).update([budgetSample], []).active.length;
} catch {
  fineBricks = "over 384-brick budget";
}
console.log(
  "mascot budgets",
  JSON.stringify({
    coarseBricks: new BrickPlanner(0.0054).update([budgetSample], []).active.length,
    fineBricks,
    skinBytes: skins.allocatedBufferBytes,
    skinTriangleVertices: skins.vertices,
  }),
);
skins.update([]);
assert.equal(parent.children.length, 0);
assert.equal(skins.allocatedBufferBytes, 0);
skins.dispose();
parent.geometry.dispose();
console.log("verify-mascot: parametric skin, normals, stable update and disposal passed");

// Tether optics must interpolate the actual endpoint materials in either order.
const letter = { ...body, id: 3, char: "B", mascot: false };
const bridge = {
  a: body.id,
  b: letter.id,
  ax: 0,
  ay: 0.04,
  az: 0,
  bx: 0.1,
  by: 0.04,
  bz: 0,
  radius: 0.003,
  flavorA: body.flavor,
  flavorB: letter.flavor,
};
packGpuScene(packed, [body, letter], [bridge], [], []);
const flavor = FLAVOR_OPTICS[body.flavor].color;
const gel = mascotGelColor(flavor);
const veil = flavor.map((channel) => channel * 0.85 + 0.15);
for (let channel = 0; channel < 3; channel++) {
  assert.ok(Math.abs(packed[8 + channel]! - gel[channel]!) < 1e-6, "mascot pack uses the gel pigment");
  assert.ok(gel[channel]! < veil[channel]! - 0.02, "the gel drops the white veil");
  assert.ok(Math.abs(packed[BODY_FLOATS + 8 + channel]! - flavor[channel]!) < 1e-6, "a letter keeps its flavor");
}
assert.equal(packed[BODY_FLOATS + 31], 0);
assert.equal(packed[LINK_OFFSET + 11], 1);
assert.equal(packed[LINK_OFFSET + 19], 0);
assert.ok(Math.abs(packed[LINK_OFFSET + 15]! - packed[31]!) < 1e-6);
packGpuScene(packed, [body, letter], [{ ...bridge, a: letter.id, b: body.id }], [], []);
assert.equal(packed[LINK_OFFSET + 11], 0);
assert.equal(packed[LINK_OFFSET + 19], 1);
assert.ok(Math.abs(packed[LINK_OFFSET + 23]! - packed[31]!) < 1e-6);

// Preserve the union path at contact; never draw two copies of the same mascot.
const { JellySurface } = await import("../src/sdf/mesher.ts");
const shellMaterial = new THREE.MeshBasicMaterial();
const surface = new JellySurface(shellMaterial);
const separate = { ...budgetSample, shapeBlend: 0.0005 };
surface.update([separate]);
assert.equal(surface.mesh.children.length, 1);
surface.update([separate, { ...separate, id: 2, px: 0.04 }]);
assert.equal(surface.mesh.children.length, 0);
surface.update([separate]);
assert.equal(surface.mesh.children.length, 1);
// Fusion off on both sides is a hard union: neighbours keep their own skins.
const hard = { ...budgetSample, shapeBlend: 0 };
surface.update([hard, { ...hard, id: 2, px: 0.04 }]);
assert.equal(surface.mesh.children.length, 2);
surface.update([hard, { ...separate, id: 2, px: 0.04 }]);
assert.equal(surface.mesh.children.length, 0);
surface.update([separate]);
assert.equal(surface.mesh.children.length, 1);
// A bridge between other bodies can cross the mascot too: it must join the union.
surface.update([separate], [{ ...bridge, a: 4, b: 5, ax: -0.2, bx: 0.2, ay: separate.py, by: separate.py }]);
assert.equal(surface.mesh.children.length, 0);
surface.update([separate], [{ ...bridge, a: 4, b: 5, ax: -0.2, bx: 0.2, ay: 0.8, by: 0.8 }]);
assert.equal(surface.mesh.children.length, 1);
surface.dispose();
shellMaterial.dispose();

const { JellyWorld } = await import("../src/physics/world.ts");
const world = new JellyWorld();
world.reset(true);
world.removeBodies(world.bodies.map((b) => b.id));
const actor = world.spawn("blob", "blueberry", true)!;
actor.mascot = true;
actor.cage = actor.makeCage();
actor.scale = 1;
actor.px = actor.pz = 0;
actor.py = 0.04;
const actorFace = new FaceController("stress-face");
const seen = new Set<string>();
for (let cycle = 0; cycle < 30; cycle++) {
  const anchor = mascotSurfacePoint(actor.toSample(), 0, 0.014);
  world.beginGrab(actor.id, ...anchor);
  const grab = {
    bodyId: actor.id,
    targetX: anchor[0] + 0.008,
    targetY: anchor[1] + 0.025,
    targetZ: anchor[2],
    velX: 0.03,
    velY: 0.2,
    velZ: 0,
  };
  for (let step = 0; step < 300; step++) {
    if (step === 24) world.endGrab(grab);
    world.step(step < 24 ? grab : null, false);
    if (step % 4 === 0) {
      const sample = actor.toSample();
      actorFace.step(faceCuesFromBody(sample, (cycle * 300 + step + 1) * PHYS.step, false), 1 / 60);
      seen.add(actorFace.situation);
      assert.ok(Object.values(actorFace.pose).every(Number.isFinite), "repeated grabs keep finite expressions");
      assert.ok(
        [sample.px, sample.py, sample.pz, sample.squash].every(Number.isFinite),
        "repeated release/impact remains finite",
      );
    }
  }
}
assert.ok(seen.has("grab") && seen.has("impact") && seen.has("joy"), "thirty grabs return through impact and recovery");
console.log("verify-mascot: isolated/contact routing and thirty real grab/release cycles passed", [...seen]);

// Face projection must stay bit-identical to the pre-cache formula, and a repeated
// identical update must not upload again. Float32 writes are compared exactly.
const { sceneForUI } = await import("../src/ui/fixtures.ts");
const faceDoc = sceneForUI("mascots")!;
faceDoc.objects = faceDoc.objects.slice(0, 8);
const faceBodies: BodySample[] = faceDoc.objects.map((object, index) => ({
  id: index + 1,
  char: "blob",
  flavor: "blueberry",
  px: object.position[0],
  py: object.position[1],
  pz: object.position[2],
  squash: 1,
  scale: 1,
  slurp: 0,
  grabbing: false,
  yaw: 0,
  grabLocalX: 0,
  grabLocalY: 0,
  grabLocalZ: 0,
  grabDispX: 0,
  grabDispY: 0,
  grabDispZ: 0,
  fusion: 0,
  radius: BLOB_RADIUS,
  geometry: object.geometry,
  cage: createCage(0.07, 0.07, 0.07),
  mascot: true,
}));
const faceId = (id: string) => {
  const index = faceDoc.objects.findIndex((object) => object.id === id);
  return index < 0 ? null : index + 1;
};
const liveFaces = new MascotFaces();
const mirrored = new Map<string, { controller: FaceController; lastTime: number }>();
function attributeVersions(): number {
  let version = 0;
  liveFaces.group.traverse((object) => {
    const geometry = (object as THREE.Mesh).geometry;
    const position = geometry?.getAttribute?.("position") as THREE.BufferAttribute | undefined;
    const normal = geometry?.getAttribute?.("normal") as THREE.BufferAttribute | undefined;
    if (position) version += position.version + (normal?.version ?? 0);
  });
  return version;
}
function projectPart(
  sample: BodySample,
  kind: string,
  center: number,
  restX: number,
  restY: number,
  restZ: number,
  pose: FacePose,
): [number, number, number] {
  const opening = mouthOpening(pose);
  const pupilReveal = Math.max(0, Math.min(1, (pose.eyeOpen - 0.22) / 0.35));
  let x = restX,
    y = restY,
    z = restZ;
  if (kind === "eye") {
    x = center + restX + pose.lookX * 0.0022 + pose.sway * 0.0004;
    y = 0.0062 + restY * (0.075 + 0.925 * pose.eyeOpen) + eyelidCurveY(restX, pose.eyeOpen) + pose.lookY * 0.0011;
    z *= 0.35 + 0.65 * pose.eyeOpen;
  } else if (kind === "pupil") {
    x = center - 0.00065 + restX * pose.pupil * pupilReveal + pose.lookX * 0.0022 + pose.sway * 0.0004;
    y = 0.0076 + restY * pose.eyeOpen * pupilReveal + pose.lookY * 0.0011;
    z += 0.00165;
  } else if (kind === "glint") {
    x = center + 0.0012 + restX * pupilReveal + pose.lookX * 0.0022 + pose.sway * 0.0004;
    y = 0.0047 + restY * pose.eyeOpen * pupilReveal + pose.lookY * 0.0011;
    z += 0.00165;
  } else if (kind === "brow") {
    x = center + restX;
    y = restY + eyebrowY(restX, Math.sign(center), pose);
  } else if (kind === "cheek") {
    const warmth = cheekWarmth(pose);
    x = center + restX * warmth + pose.sway * 0.0004;
    y = -0.0018 + restY * warmth + pose.smile * 0.0006;
  } else if (kind === "tongue") {
    const reveal = tongueReveal(pose);
    x = restX * reveal + pose.sway * 0.00035;
    y = -0.0068 - 0.0022 * opening + restY * reveal;
    z += 0.0018;
  } else {
    x = restX * mouthWidth(pose) + pose.sway * 0.00035;
    y = mouthCurveY(restX, -0.0068, pose) + restY * (0.00055 + 0.0036 * opening);
  }
  return mascotSurfacePoint(sample, x, y, 0.0008 + z);
}
function restParts(): { kind: string; center: number; rest: Float32Array }[] {
  const parts: { kind: string; center: number; rest: Float32Array }[] = [];
  for (const center of [-0.0105, 0.0105]) {
    const eye = new THREE.SphereGeometry(1, 16, 10);
    eye.scale(0.0035, 0.0055, 0.0018);
    parts.push({ kind: "eye", center, rest: Float32Array.from(eye.attributes.position.array) });
    eye.dispose();
    const pupil = new THREE.SphereGeometry(1, 10, 8);
    pupil.scale(0.00065, 0.0009, 0.00025);
    parts.push({ kind: "pupil", center, rest: Float32Array.from(pupil.attributes.position.array) });
    pupil.dispose();
  }
  for (const center of [-0.0105, 0.0105]) {
    const points = Array.from({ length: 13 }, (_, i) => new THREE.Vector3(((i / 12) * 2 - 1) * 0.0042, 0, 0));
    const brow = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 16, 0.00052, 6, false);
    parts.push({ kind: "brow", center, rest: Float32Array.from(brow.attributes.position.array) });
    brow.dispose();
  }
  const mouth = new THREE.SphereGeometry(1, 24, 12);
  mouth.scale(0.0065, 1, 0.0007);
  parts.push({ kind: "mouth", center: 0, rest: Float32Array.from(mouth.attributes.position.array) });
  mouth.dispose();
  for (const center of [-0.017, 0.017]) {
    const cheek = new THREE.SphereGeometry(1, 12, 8);
    cheek.scale(0.0027, 0.00135, 0.00025);
    parts.push({ kind: "cheek", center, rest: Float32Array.from(cheek.attributes.position.array) });
    cheek.dispose();
  }
  const tongue = new THREE.SphereGeometry(1, 12, 8);
  tongue.scale(0.0027, 0.0009, 0.00025);
  parts.push({ kind: "tongue", center: 0, rest: Float32Array.from(tongue.attributes.position.array) });
  tongue.dispose();
  for (const center of [-0.0105, 0.0105]) {
    const glint = new THREE.SphereGeometry(1, 8, 6);
    glint.scale(0.00034, 0.00042, 0.00018);
    parts.push({ kind: "glint", center, rest: Float32Array.from(glint.attributes.position.array) });
    glint.dispose();
  }
  return parts;
}
const partRests = restParts();
function stepMirror(id: string, sample: BodySample, time: number, reduced: boolean, dt?: number): FacePose {
  const slot = mirrored.get(id) ?? { controller: new FaceController(id), lastTime: 0 };
  mirrored.set(id, slot);
  const step = dt ?? Math.max(0, Math.min(0.05, time - slot.lastTime));
  slot.lastTime = time;
  return slot.controller.step(faceCuesFromBody(sample, time, reduced), step);
}
function assertFaceMatches(time: number, reduced: boolean, dt?: number): void {
  for (const object of faceDoc.objects) {
    const sample = faceBodies[faceDoc.objects.findIndex((item) => item.id === object.id)]!;
    if (sample.slurp >= 0.98) continue;
    const pose = stepMirror(object.id, sample, time, reduced, dt);
    const group = liveFaces.group.children.find((child) => child.name === `mascot-${object.id}`)!;
    assert.equal(group.children.length, partRests.length, "face keeps eyes, pupils, brows and one mouth");
    let maxPosition = 0,
      maxNormal = 0,
      worst = "";
    group.children.forEach((child, index) => {
      const mesh = child as THREE.Mesh;
      const part = partRests[index]!;
      const position = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
      const produced = Float32Array.from((mesh.geometry.getAttribute("normal") as THREE.BufferAttribute).array);
      mesh.geometry.computeVertexNormals();
      const rebuilt = mesh.geometry.getAttribute("normal") as THREE.BufferAttribute;
      for (let i = 0; i < position.count; i++) {
        const expected = projectPart(
          sample,
          part.kind,
          part.center,
          part.rest[i * 3]!,
          part.rest[i * 3 + 1]!,
          part.rest[i * 3 + 2]!,
          pose,
        );
        // The attribute stores float32. One rounding ulp is the numeric tolerance.
        const qx = Math.fround(expected[0]),
          qy = Math.fround(expected[1]),
          qz = Math.fround(expected[2]);
        const dx = Math.abs(position.getX(i) - qx),
          dy = Math.abs(position.getY(i) - qy),
          dz = Math.abs(position.getZ(i) - qz);
        if (Math.max(dx, dy, dz) > maxPosition)
          worst = `${part.kind}@${i} live ${position.getX(i)},${position.getY(i)},${position.getZ(i)} float32 ${qx},${qy},${qz} poseEye ${pose.eyeOpen}`;
        maxPosition = Math.max(maxPosition, dx, dy, dz);
        maxNormal = Math.max(
          maxNormal,
          Math.abs(produced[i * 3]! - rebuilt.getX(i)),
          Math.abs(produced[i * 3 + 1]! - rebuilt.getY(i)),
          Math.abs(produced[i * 3 + 2]! - rebuilt.getZ(i)),
        );
      }
      const normal = mesh.geometry.getAttribute("normal") as THREE.BufferAttribute;
      (normal.array as Float32Array).set(produced);
      normal.needsUpdate = true;
    });
    assert.equal(
      maxPosition,
      0,
      `face positions stay on the current projection at t=${time} (delta ${maxPosition} ${worst})`,
    );
    assert.equal(maxNormal, 0, "lit ink normals stay identical to computeVertexNormals");
  }
}
function present(time: number, reduced = false, dt?: number): void {
  liveFaces.update(faceDoc, faceBodies, faceId, time, reduced, dt === undefined ? {} : { dt });
  assertFaceMatches(time, reduced, dt);
}
present(1, false);
const stableUpload = attributeVersions();
for (let frame = 0; frame < 30; frame++) liveFaces.update(faceDoc, faceBodies, faceId, 1, false);
assert.equal(attributeVersions(), stableUpload, "thirty identical updates must not upload face geometry again");
assert.equal(liveFaces.group.children.length, 8);
// Time still advances the blink while the body stays put.
const phase = new FaceController(faceDoc.objects[0]!.id).phase;
let blinkTime = 0;
for (let time = 0; time < 5; time += 0.001)
  if (blinkWeight(time, phase) > 0.99) {
    blinkTime = time;
    break;
  }
assert.ok(blinkTime > 0, "a full blink exists on the simulation clock");
const openEye = Float32Array.from(
  ((liveFaces.group.children[0]!.children[0] as THREE.Mesh).geometry.getAttribute("position") as THREE.BufferAttribute)
    .array,
);
present(blinkTime, false);
const closedEye = (liveFaces.group.children[0]!.children[0] as THREE.Mesh).geometry.getAttribute(
  "position",
) as THREE.BufferAttribute;
let blinkDelta = 0;
for (let i = 0; i < openEye.length; i++) blinkDelta = Math.max(blinkDelta, Math.abs(openEye[i]! - closedEye.array[i]!));
assert.ok(blinkDelta > 1e-4, "a resting body still completes a blink as time advances");
const closedCopy = Float32Array.from(closedEye.array);
// Same simulation time, but an explicit step: dt 0 would keep the previous blink.
present(blinkTime, true, 0.05);
const reducedEye = (liveFaces.group.children[0]!.children[0] as THREE.Mesh).geometry.getAttribute(
  "position",
) as THREE.BufferAttribute;
let reducedDelta = 0;
for (let i = 0; i < closedCopy.length; i++)
  reducedDelta = Math.max(reducedDelta, Math.abs(closedCopy[i]! - reducedEye.array[i]!));
assert.ok(reducedDelta > 1e-5, "reduced motion does not play the autonomous blink");
faceBodies[0]!.impactAge = 0;
present(blinkTime + 0.05, true);
const impactMouth = Float32Array.from(
  ((liveFaces.group.children[0]!.children[6] as THREE.Mesh).geometry.getAttribute("position") as THREE.BufferAttribute)
    .array,
);
faceBodies[0]!.impactAge = 99;
present(blinkTime + 0.5, true);
const calmMouth = (liveFaces.group.children[0]!.children[6] as THREE.Mesh).geometry.getAttribute(
  "position",
) as THREE.BufferAttribute;
let impactDelta = 0;
for (let i = 0; i < impactMouth.length; i++)
  impactDelta = Math.max(impactDelta, Math.abs(impactMouth[i]! - calmMouth.array[i]!));
assert.ok(impactDelta > 1e-5, "reduced motion keeps the impact expression");
// Pointer and camera reach the face only through the pose computed for that frame.
const lookCamera = new THREE.PerspectiveCamera(32, 960 / 540, 0.01, 10);
lookCamera.position.set(0, 0.2, 0.55);
lookCamera.lookAt(faceBodies[0]!.px, faceBodies[0]!.py, faceBodies[0]!.pz);
lookCamera.updateProjectionMatrix();
const projected = new THREE.Vector3(faceBodies[0]!.px, faceBodies[0]!.py, faceBodies[0]!.pz).project(lookCamera);
const hover = { x: projected.x + 0.08, y: projected.y };
liveFaces.update(faceDoc, faceBodies, faceId, 3, true, { camera: lookCamera, hover, dt: 1 });
const looked = (
  (liveFaces.group.children[0]!.children[0] as THREE.Mesh).geometry.getAttribute("position") as THREE.BufferAttribute
).getX(8);
lookCamera.position.set(0.45, 0.25, 0.05);
lookCamera.lookAt(0, 0.04, 0);
lookCamera.updateProjectionMatrix();
liveFaces.update(faceDoc, faceBodies, faceId, 3.05, true, { camera: lookCamera, hover, dt: 1 });
const lookedAway = (
  (liveFaces.group.children[0]!.children[0] as THREE.Mesh).geometry.getAttribute("position") as THREE.BufferAttribute
).getX(8);
assert.ok(Math.abs(looked - lookedAway) > 1e-5, "camera and pointer move the gaze on the next allowed update");
faceDoc.objects = [];
liveFaces.update(faceDoc, faceBodies, faceId, 0, true);
mirrored.clear();
faceDoc.objects = sceneForUI("mascots")!.objects.slice(0, 8);
const parked = faceBodies[0]!.px;
faceBodies[0]!.px += 0.03;
faceBodies[0]!.yaw = 0.4;
faceBodies[0]!.squash = 0.62;
present(3.1, true);
const moved = (
  (liveFaces.group.children[0]!.children[6] as THREE.Mesh).geometry.getAttribute("position") as THREE.BufferAttribute
).getX(0);
faceBodies[0]!.px = parked;
faceBodies[0]!.yaw = 0;
faceBodies[0]!.squash = 1;
present(3.15, true);
const restored = (
  (liveFaces.group.children[0]!.children[6] as THREE.Mesh).geometry.getAttribute("position") as THREE.BufferAttribute
).getX(0);
assert.ok(Math.abs(moved - restored) > 0.02, "translation, yaw and squash move the features immediately");
(faceBodies[0]!.cage!.displacements as number[])[4] = 0.004;
present(3.2, true);
const caged = (
  (liveFaces.group.children[0]!.children[0] as THREE.Mesh).geometry.getAttribute("position") as THREE.BufferAttribute
).getY(2);
(faceBodies[0]!.cage!.displacements as number[])[4] = 0;
present(3.25, true);
const uncaged = (
  (liveFaces.group.children[0]!.children[0] as THREE.Mesh).geometry.getAttribute("position") as THREE.BufferAttribute
).getY(2);
assert.ok(Math.abs(caged - uncaged) > 1e-6, "an in-place cage edit reprojects the face");
const pupil = () => liveFaces.group.children[0]!.children[1] as THREE.Mesh;
assert.equal(pupil().visible, true, "open eyes show the pupil");
present(blinkTime, false);
assert.equal(pupil().visible, false, "a closed blink hides the pupil");
const hiddenPupil = Float32Array.from((pupil().geometry.getAttribute("position") as THREE.BufferAttribute).array);
present(1.4, false);
assert.equal(pupil().visible, true, "the pupil returns with the lids");
let pupilDelta = 0;
const shownPupil = pupil().geometry.getAttribute("position") as THREE.BufferAttribute;
for (let i = 0; i < hiddenPupil.length; i++)
  pupilDelta = Math.max(pupilDelta, Math.abs(hiddenPupil[i]! - shownPupil.array[i]!));
assert.ok(pupilDelta > 1e-5, "a returning pupil is not the hidden frame");
const hiddenAnchor = (
  (liveFaces.group.children[0]!.children[0] as THREE.Mesh).geometry.getAttribute("position") as THREE.BufferAttribute
).getX(0);
faceBodies[0]!.slurp = 0.99;
liveFaces.update(faceDoc, faceBodies, faceId, 1.4, true);
assert.equal(liveFaces.group.children[0]!.visible, false);
faceBodies[0]!.slurp = 0;
faceBodies[0]!.px += 0.02;
liveFaces.update(faceDoc, faceBodies, faceId, 1.4, true);
assert.equal(liveFaces.group.children[0]!.visible, true);
const revealed = (
  (liveFaces.group.children[0]!.children[0] as THREE.Mesh).geometry.getAttribute("position") as THREE.BufferAttribute
).getX(0);
assert.ok(Math.abs(revealed - hiddenAnchor - 0.02) < 1e-5, "a face hidden by slurp reprojects when it returns");
faceBodies[0]!.px -= 0.02;
faceDoc.objects = [];
liveFaces.update(faceDoc, faceBodies, faceId, 0, true);
mirrored.clear();
faceDoc.objects = sceneForUI("mascots")!.objects.slice(0, 8);
present(1.55, true);
// Pause freezes the upload; a later rewind still refreshes the geometry.
const pausedAt = attributeVersions();
for (let frame = 0; frame < 10; frame++) liveFaces.update(faceDoc, faceBodies, faceId, 1.55, true);
assert.equal(attributeVersions(), pausedAt, "pause does not accumulate a face upload");
present(0.2, true);
assert.ok(attributeVersions() !== pausedAt, "rewind refreshes the projected face");
for (let cycle = 0; cycle < 20; cycle++) {
  const count = cycle % 2 === 0 ? 8 : 2;
  faceDoc.objects = sceneForUI("mascots")!.objects.slice(0, count);
  liveFaces.update(faceDoc, faceBodies, faceId, 1.6 + cycle * 0.01, true);
  assert.equal(liveFaces.group.children.length, count, "face cache follows the live identities");
}
faceDoc.objects = [];
liveFaces.update(faceDoc, faceBodies, faceId, 0, true);
mirrored.clear();
faceDoc.objects = sceneForUI("mascots")!.objects.slice(0, 8);
present(2.05, true);
assert.equal(liveFaces.group.children.length, 8, "eight identities stay independent");
faceBodies[1]!.grabbing = true;
present(2.1, true);
const firstMouth = (
  (liveFaces.group.children[0]!.children[6] as THREE.Mesh).geometry.getAttribute("position") as THREE.BufferAttribute
).getY(5);
const secondMouth = (
  (liveFaces.group.children[1]!.children[6] as THREE.Mesh).geometry.getAttribute("position") as THREE.BufferAttribute
).getY(5);
assert.ok(Math.abs(firstMouth - secondMouth) > 1e-5, "two faces do not share one pose");
faceBodies[1]!.grabbing = false;
for (const size of [0.5, 1, 2]) {
  for (const sample of faceBodies) sample.geometry = { size, thickness: 1, roundness: 1 };
  present(2.2 + size, true);
}
liveFaces.dispose();
// New details use the same expression owner and release all shared materials once.
const detailFaces = new MascotFaces();
const detailDocument = structuredClone(faceDoc);
detailDocument.objects = [detailDocument.objects[0]!];
const detailBody = { ...faceBodies[0]!, grabbing: true, impactAge: 99, vy: 0, vx: 0, vz: 0, slurp: 0 };
detailFaces.update(detailDocument, [detailBody], () => detailBody.id, 1, false, { dt: 0.05 });
detailBody.grabbing = false;
for (let frame = 1; frame <= 10; frame++)
  detailFaces.update(detailDocument, [detailBody], () => detailBody.id, 1 + frame * 0.05, false, { dt: 0.05 });
const detailGroup = detailFaces.group.children[0]!;
const happyTongue = detailGroup.children.find((child) => child.name === "mascot-tongue") as THREE.Mesh;
assert.ok(happyTongue.visible, "release reveals the tongue in the actual 3D joy face");
assert.equal(happyTongue.renderOrder, 4, "tongue draws after the transparent mouth");
assert.ok((happyTongue.material as THREE.Material).depthTest, "body depth still occludes the tongue from behind");
detailBody.grabbing = true;
for (let frame = 11; frame <= 22; frame++)
  detailFaces.update(detailDocument, [detailBody], () => detailBody.id, 1 + frame * 0.05, false, { dt: 0.05 });
assert.ok(!happyTongue.visible, "effort conceals the tongue without removing the face");
const detailMaterials = new Set(detailGroup.children.map((child) => (child as THREE.Mesh).material as THREE.Material));
let detailDisposals = 0;
for (const material of detailMaterials) material.addEventListener("dispose", () => detailDisposals++);
detailFaces.dispose();
assert.equal(
  detailDisposals,
  detailMaterials.size,
  "ink, highlights, blush and tongue materials are each disposed once",
);
assert.equal(liveFaces.group.children.length, 0);
console.log("verify-mascot: face invalidation, blink, gaze, cage and differential projection passed", {
  blinkDelta,
  reducedDelta,
});

// Resting breath is presentation only: anchored on the base, absent while handled.
{
  const calm: BodySample = {
    id: 7,
    char: "blob",
    flavor: "blueberry",
    px: 0,
    py: 0,
    pz: 0,
    squash: 1,
    scale: 1,
    slurp: 0,
    grabbing: false,
    grabLocalX: 0,
    grabLocalY: 0,
    grabLocalZ: 0,
    grabDispX: 0,
    grabDispY: 0,
    grabDispZ: 0,
    fusion: 0,
    radius: BLOB_RADIUS,
    mascot: true,
    vx: 0,
    vy: 0,
    vz: 0,
    impactAge: 4,
  };
  calm.py = bodyHalfHeight(calm);
  const bottom = (sample: BodySample) => sample.py - bodyHalfHeight(sample);
  let low = Infinity,
    high = -Infinity;
  for (let time = 0; time < BREATH.period; time += 0.05) {
    const [breathed] = breathingSamples([calm], time, false);
    assert.ok(Math.abs(bottom(breathed!) - bottom(calm)) < 1e-9, "breathing keeps the base on its support");
    low = Math.min(low, breathed!.squash);
    high = Math.max(high, breathed!.squash);
  }
  assert.ok(
    high - low > BREATH.amplitude * 1.5 && high - low < BREATH.amplitude * 2.1,
    "one full, bounded breath per period",
  );
  const still = [calm];
  assert.equal(breathingSamples(still, 1, true), still, "reduced motion keeps the simulated pose");
  assert.equal(
    breathingSamples(still, 1, false, () => false),
    still,
    "fused mascots keep the shared field pose",
  );
  assert.equal(breathWeight({ ...calm, grabbing: true }), 0, "no breath while held");
  assert.equal(breathWeight({ ...calm, walking: true }), 0, "no breath while walking");
  assert.equal(breathWeight({ ...calm, vy: 0.4 }), 0, "no breath in flight");
  assert.equal(breathWeight({ ...calm, impactAge: 0 }), 0, "no breath during an impact");
  assert.equal(breathWeight({ ...calm, mascot: undefined }), 0, "letters do not breathe");
  // Idle glances are deterministic, bounded and actually move.
  const glances = new Set<string>();
  for (let time = 0; time < 30; time += 0.3) {
    const gaze = idleGaze(time, 1.3);
    assert.deepEqual(gaze, idleGaze(time, 1.3));
    assert.ok(Math.abs(gaze.x) <= 0.55 && Math.abs(gaze.y) <= 0.2);
    glances.add(`${gaze.x.toFixed(3)},${gaze.y.toFixed(3)}`);
  }
  assert.ok(
    glances.size >= 4 && glances.has("0.000,0.000"),
    "the idle gaze visits several points and returns to the viewer",
  );
  console.log("verify-mascot: resting breath and idle glances passed", {
    breath: +(high - low).toFixed(4),
    glances: glances.size,
  });
}

// Mood is worn by the material: joy brightens and fizzes, tiredness sags, fright trembles.
{
  const calm = moodLook(CALM_MOOD);
  assert.ok(
    calm.tint.every((channel) => Math.abs(channel - 1) < 1e-9) &&
      calm.sag === 0 &&
      calm.tremble === 0 &&
      calm.fizz === 0,
    "a calm mascot looks exactly as before",
  );
  let petted = CALM_MOOD;
  for (let i = 0; i < 60; i++) petted = stepMood(petted, 0.1, true);
  const happy = moodLook(petted);
  assert.ok(happy.tint[0] > 1.05 && happy.fizz > 0.1, "petting brightens the gel and makes it fizz");
  let idle = CALM_MOOD;
  for (let i = 0; i < 1200; i++) idle = stepMood(idle, 0.1, false);
  const sleepy = moodLook(idle);
  assert.ok(
    sleepy.sag > 0.02 && sleepy.breathPeriod > BREATH.period + 0.5 && sleepy.tint[2] < 1,
    "two idle minutes sag, slow the breath and wash out the colour",
  );
  const startled = stimulate(CALM_MOOD, { type: "impact", speed: STARTLE_SPEED + 0.4 });
  assert.ok(
    moodLook(startled).tremble > 0.01 && stimulate(CALM_MOOD, { type: "impact", speed: 0.3 }).fright === 0,
    "only a hard landing startles",
  );
  assert.ok(stepMood(startled, 3, false).fright < 0.05, "fright fades within seconds");
  assert.ok(
    stimulate(CALM_MOOD, { type: "tickle" }).joy > stimulate(CALM_MOOD, { type: "poke" }).joy,
    "a tickle pleases more than a boop",
  );
  assert.equal(stepMood(startled, 0, false), startled, "pause freezes the mood");
  // The tracker integrates the breath cycle: a mood change never jumps its phase.
  const tracker = new MoodTracker();
  tracker.step([3], 0.5, null);
  const before = tracker.breath(3)!.cycle;
  tracker.stimulate(3, { type: "tickle" });
  tracker.stimulate(3, { type: "tickle" });
  tracker.step([3], 1 / 60, null);
  assert.ok(Math.abs(tracker.breath(3)!.cycle - before) < 0.02, "excitement speeds the breath without a phase jump");
  tracker.step([], 0.1, null);
  assert.equal(tracker.breath(3), undefined, "removed mascots are forgotten");
  // Mood-styled breath stays anchored and a fright trembles even in flight.
  const body: BodySample = {
    id: 9,
    char: "blob",
    flavor: "blueberry",
    px: 0,
    py: 0,
    pz: 0,
    squash: 1,
    scale: 1,
    slurp: 0,
    grabbing: false,
    grabLocalX: 0,
    grabLocalY: 0,
    grabLocalZ: 0,
    grabDispX: 0,
    grabDispY: 0,
    grabDispZ: 0,
    fusion: 0,
    radius: BLOB_RADIUS,
    mascot: true,
    vx: 0,
    vy: 0.5,
    vz: 0,
    impactAge: 4,
  };
  body.py = 0.2;
  const shaken = breathingSamples(
    [body],
    0.27,
    false,
    () => true,
    () => ({ cycle: 0, amplitude: 0, sag: 0, tremble: 0.03 }),
  )[0]!;
  assert.ok(shaken.squash !== 1, "a startled mascot trembles in mid-air");
  assert.equal(
    breathingSamples(
      [{ ...body, grabbing: true }],
      0.27,
      false,
      () => true,
      () => ({ cycle: 0, amplitude: 0, sag: 0, tremble: 0.03 }),
    )[0]!.squash,
    1,
    "a held mascot does not tremble",
  );
  // Bubbles fizz upward and shrink before wrapping, never popping at full size.
  assert.deepEqual(risenHeight(0.001, 0), { y: 0.001, size: 1 });
  let previous = risenHeight(0, 0).y,
    wraps = 0;
  for (let rise = 0.01; rise < 3; rise += 0.01) {
    const risen = risenHeight(0, rise);
    if (risen.y < previous) {
      wraps++;
      assert.ok(risen.size < 0.2, "a bubble wraps only once it has shrunk");
    }
    previous = risen.y;
  }
  assert.ok(wraps >= 1, "fizzing bubbles cycle through the body");
  console.log("verify-mascot: mood worn by the material passed", {
    happyTint: +happy.tint[0].toFixed(3),
    sleepySag: +sleepy.sag.toFixed(3),
  });
}

// She eats words: the document keeps what she swallowed; undo gives it back.
{
  const { app: feeder } = createMockApp();
  await feeder.dispatch({ type: "addBlob", mascot: true });
  await feeder.dispatch({ type: "addText", text: "MIAM" });
  const doc = () => feeder.getState().document;
  const mascotId = doc().objects.find((object) => object.mascot)!.id;
  const letterOf = (char: string) => doc().objects.find((object) => object.char === char)!;
  const textBefore = doc().text;
  const eaten = await feeder.dispatch({ type: "swallowLetter", mascotId, letterId: letterOf("I").id });
  assert.equal(eaten.ok, true);
  assert.equal(feeder.getState().history.undoLabel, "Avaler une lettre");
  assert.ok(
    !doc().objects.some((object) => object.char === "I") && doc().text === textBefore.replace("I", ""),
    "the letter leaves the text",
  );
  assert.deepEqual(doc().objects.find((object) => object.id === mascotId)!.eaten, [
    { char: "I", flavor: letterOf("M").flavor },
  ]);
  assert.deepEqual(
    decodeScene(encodeScene(doc())).objects.find((object) => object.id === mascotId)!.eaten,
    doc().objects.find((object) => object.id === mascotId)!.eaten,
    "a saved scene keeps the swallowed letters",
  );
  await feeder.dispatch({ type: "undo" });
  assert.ok(
    letterOf("I") && !doc().objects.find((object) => object.id === mascotId)!.eaten,
    "undo gives the letter back",
  );
  assert.equal(
    (await feeder.dispatch({ type: "swallowLetter", mascotId: letterOf("M").id, letterId: letterOf("A").id })).ok,
    false,
    "only a mascot eats",
  );
  for (let i = 0; i < MAX_EATEN + 2; i++) {
    await feeder.dispatch({ type: "addText", text: "B" });
    const b = doc()
      .objects.filter((object) => object.char === "B")
      .at(-1)!;
    await feeder.dispatch({ type: "swallowLetter", mascotId, letterId: b.id });
  }
  assert.equal(
    doc().objects.find((object) => object.id === mascotId)!.eaten!.length,
    MAX_EATEN,
    "older letters dissolve beyond the limit",
  );
  const bad = structuredClone(doc()) as unknown as { objects: { mascot?: boolean; eaten?: unknown }[] };
  bad.objects.find((object) => !object.mascot)!.eaten = [{ char: "A", flavor: "blueberry" }];
  assert.throws(() => validateScene(bad), /Lettres avalées/, "only mascots carry swallowed letters in a file");
  // Rendering: beads cover the glyph at a few millimetres and stay inside every shape.
  const beads = glyphBeads("A");
  assert.ok(
    beads.length > 6 && beads.every((bead) => Math.abs(bead.x) < EATEN_SCALE && Math.abs(bead.y) < EATEN_SCALE),
    "an eaten A is a small bead letter",
  );
  assert.equal(glyphBeads("blob").length, 0);
  for (const shape of MASCOT_SHAPES)
    for (let i = 0; i < MAX_EATEN; i++) {
      const [x, y] = eatenSlot(i, shape.id);
      assert.ok(
        sdMascotUnit(x / LETTER.height, y / LETTER.height, 0, shape.id) < 0,
        `slot ${i} sits inside ${shape.id}`,
      );
    }
  console.log("verify-mascot: swallowed letters passed");
}
