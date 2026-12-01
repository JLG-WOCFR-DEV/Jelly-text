import * as THREE from "three/webgpu";
import {
  MASCOT_SHAPES,
  isMascotShape,
  mascotRestPoint,
  mascotShapeBounds,
  sdMascotUnit,
} from "../src/sdf/mascot-shapes.ts";
import { LETTER } from "../src/constants.ts";
import { createDefaultDocument, createMockApp, encodeScene, decodeScene } from "../src/app/index.ts";
import { JellyBody, JellyWorld } from "../src/physics/world.ts";
import { bodyHalfHeight, bodySdf } from "../src/sdf/field.ts";
import { bodyBounds } from "../src/sdf/bricks.ts";
import { packGpuScene, BODY_FLOATS, SCENE_FLOATS } from "../src/sdf/gpu-field.ts";
import { MascotSurfaces } from "../src/graphics/mascot-surface.ts";
import { mascotSurfacePoint } from "../src/graphics/mascot.ts";
import { bubbleRest, bubbleRadius } from "../src/graphics/bubbles.ts";
import { applyRecordedDocumentCommand, captureRecordedCommand } from "../src/app/replay-command.ts";
import { sceneForUI } from "../src/ui/fixtures.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions++;
  if (!value) throw new Error(message);
}
assert(
  MASCOT_SHAPES.length === 6 && !isMascotShape("bean") && !isMascotShape("haricot"),
  "only the drop and five selected forms are available",
);
const document = createDefaultDocument();
document.text = "";
document.objects = [];
const { app } = createMockApp(document);
for (const { id } of MASCOT_SHAPES) {
  assert((await app.dispatch({ type: "addBlob", mascot: true, mascotShape: id })).ok, `${id}: creation accepted`);
}
const roundTrip = decodeScene(encodeScene(app.getState().document));
assert(
  roundTrip.objects.map((object) => object.mascotShape).join() === MASCOT_SHAPES.map((shape) => shape.id).join(),
  "every silhouette survives portable scene export/import",
);
const legacy = structuredClone(roundTrip);
legacy.objects.forEach((object) => delete object.mascotShape);
assert(
  decodeScene(encodeScene(legacy)).objects.every((object) => !object.mascotShape),
  "old scenes remain unchanged and inherit the original drop",
);
const bad = structuredClone(roundTrip);
(bad.objects[0] as unknown as { mascotShape: string }).mascotShape = "haricot";
let refused = false;
try {
  encodeScene(bad);
} catch {
  refused = true;
}
assert(refused, "unknown imported shapes are rejected rather than silently changing the body");
assert(
  !(await app.dispatch({ type: "addBlob", mascotShape: "bunny" })).ok,
  "a shape cannot be attached to a non-mascot",
);
const mochi = roundTrip.objects[1]!;
await app.dispatch({ type: "select", ids: [mochi.id] });
const before = app.getState();
const intent = captureRecordedCommand(
  { type: "setMascotShape", shape: "bunny" },
  { document: before.document, selection: before.presentation.selection },
)!;
assert((await app.dispatch({ type: "setMascotShape", shape: "bunny" })).ok, "selected mascot changes shape");
await app.dispatch({ type: "undo" });
assert(app.getState().document.objects[1]!.mascotShape === "mochi", "undo restores the previous shape");
await app.dispatch({ type: "redo" });
assert(app.getState().document.objects[1]!.mascotShape === "bunny", "redo restores the chosen shape");
await app.dispatch({ type: "duplicateSelection" });
assert(app.getState().document.objects.at(-1)!.mascotShape === "bunny", "duplication preserves the silhouette");
const replay = createMockApp(structuredClone(roundTrip)).app;
await applyRecordedDocumentCommand(replay, intent);
assert(
  replay.getState().document.objects[1]!.mascotShape === "bunny",
  "document command replay changes the recorded target",
);
assert(
  sceneForUI("shapes")!
    .objects.map((object) => object.mascotShape)
    .join() ===
    MASCOT_SHAPES.slice(1)
      .map((shape) => shape.id)
      .join(),
  "Petite famille presents exactly the five requested forms",
);

let maxSkinError = 0,
  maxFaceError = 0;
const parent = new THREE.Mesh(),
  skins = new MascotSurfaces(parent);
const worlds: JellyBody[] = [];
for (const { id } of MASCOT_SHAPES) {
  const body = new JellyBody("blob", "blueberry", worlds.length * 0.16, 0, 0, true);
  body.mascot = true;
  body.mascotShape = id;
  body.cage = body.makeCage();
  body.py = bodyHalfHeight(body.toSample());
  worlds.push(body);
  assert(sdMascotUnit(0, 0, 0, id) < 0, `${id}: the body encloses a solid center`);
  const bounds = mascotShapeBounds(id);
  for (let i = 0; i < 192; i++) {
    const y = 1 - (2 * (i + 0.5)) / 192,
      theta = i * 2.399963229728653,
      ring = Math.sqrt(1 - y * y);
    const direction = [ring * Math.cos(theta), y, ring * Math.sin(theta)] as const;
    const point = mascotRestPoint(...direction, id);
    const distance = Math.abs(
      sdMascotUnit(point[0] / LETTER.height, point[1] / LETTER.height, point[2] / LETTER.height, id) * LETTER.height,
    );
    assert(distance < 2e-6, `${id}: parametric surface matches the implicit field (${distance})`);
    assert(
      point.every(
        (value, k) => value / LETTER.height >= bounds.min[k]! - 1e-5 && value / LETTER.height <= bounds.max[k]! + 1e-5,
      ),
      `${id}: the surface fits its declared bounds`,
    );
    if (id !== "drop")
      for (const fraction of [0.1, 0.3, 0.5, 0.7, 0.9])
        assert(
          sdMascotUnit(
            (point[0] * fraction) / LETTER.height,
            (point[1] * fraction) / LETTER.height,
            (point[2] * fraction) / LETTER.height,
            id,
          ) < 0,
          `${id}: rays contain one connected volume`,
        );
  }
  for (let i = 0; i < 64; i++) {
    const rest = bubbleRest(`shape-${id}`, i, id);
    const d =
      sdMascotUnit(rest[0] / LETTER.height, rest[1] / LETTER.height, rest[2] / LETTER.height, id) * LETTER.height;
    assert(d < -bubbleRadius(`shape-${id}`, i), `${id}: air bubbles stay within the gel (${d})`);
  }
  // Exercise the actual same cage/squash/yaw used by skin and face vertices.
  body.squash = 0.76;
  body.yaw = 0.65;
  (body.cage.displacements as number[])[3] = 0.002;
  body.dents = [{ id: "post", velocity: 0, point: [-0.032, 0, 0], normal: [1, 0, 0], radius: 0.034, depth: 0.005 }];
  body.py = bodyHalfHeight(body.toSample());
  const sample = body.toSample();
  const face = mascotSurfacePoint(sample, 0.0105, 0.004, 0.0008);
  const faceError = bodySdf(...face, sample);
  maxFaceError = Math.max(maxFaceError, Math.abs(faceError));
  assert(faceError > -0.00005 && faceError < 0.0012, `${id}: the eye anchor stays on the deformed front`);
}
skins.update(worlds.map((body) => body.toSample()));
for (const body of worlds) {
  const mesh = parent.children.find((child) => child.name === `mascot-surface-${body.id}`) as THREE.Mesh;
  const positions = mesh.geometry.getAttribute("position"),
    sample = body.toSample(),
    bounds = bodyBounds(sample);
  for (let i = 0; i < positions.count; i += 5) {
    const point = [positions.getX(i), positions.getY(i), positions.getZ(i)] as const;
    const error = Math.abs(bodySdf(...point, sample));
    maxSkinError = Math.max(maxSkinError, error);
    assert(error < 1e-5, `${body.mascotShape}: deformed skin agrees with its SDF (${error})`);
    assert(
      point.every((value, k) => value >= bounds.min[k]! && value <= bounds.max[k]!),
      `${body.mascotShape}: yaw does not clip the visible shape`,
    );
  }
}
const packed = new Float32Array(SCENE_FLOATS);
packGpuScene(
  packed,
  worlds.map((body) => body.toSample()),
  [],
  [],
  [],
);
assert(
  worlds.every((_, i) => packed[i * BODY_FLOATS + 7] === i + 2),
  "all six profile codes reach the GPU without changing the fixed body layout",
);
let oldDisposals = 0;
const oldSkin = parent.children[0] as THREE.Mesh;
oldSkin.geometry.addEventListener("dispose", () => oldDisposals++);
worlds[0]!.mascotShape = "mochi";
worlds[0]!.cage = worlds[0]!.makeCage();
skins.update(worlds.map((body) => body.toSample()));
assert(
  oldDisposals === 1 && parent.children.length === 6,
  "changing shape replaces only its owned geometry without leaking a second body",
);
skins.dispose();
assert(parent.children.length === 0, "all character skins detach on disposal");
const world = new JellyWorld();
world.removeBodies(world.bodies.map((body) => body.id));
const body = world.spawn("blob", "blueberry", true)!;
body.mascot = true;
world.setMascotShape(body.id, "bunny");
const snapshot = world.snapshot();
world.setMascotShape(body.id, "star");
world.restore(snapshot);
assert(world.bodies[0]!.mascotShape === "bunny", "physical checkpoints restore the actual profile");
assert(
  world.bodies[0]!.py >= bodyHalfHeight(world.bodies[0]!.toSample()) - 0.00001,
  "changing a grounded silhouette preserves floor support",
);
console.log(
  `verify-mascot-shapes: ${assertions} assertions passed (skin max ${maxSkinError}, face max ${maxFaceError})`,
);
