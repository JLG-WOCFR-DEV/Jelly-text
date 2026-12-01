const assert = {
  ok(value: unknown, message = "Assertion failed") {
    if (!value) throw new Error(message);
  },
  equal(actual: unknown, expected: unknown, message?: string) {
    if (actual !== expected) throw new Error(message ?? `Expected ${expected}, got ${actual}`);
  },
  deepEqual(actual: unknown, expected: unknown) {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error("Values differ");
  },
};

import * as THREE from "three/webgpu";
import { createMockApp } from "../src/app/index.ts";
import { BLOB_RADIUS } from "../src/constants.ts";
import { MascotBubbles, bubbleCount, bubbleRadius, bubbleRest } from "../src/graphics/bubbles.ts";
import { mascotBodyPoint } from "../src/graphics/mascot.ts";
import { createCage } from "../src/physics/cage.ts";
import { bodySdf, type BodySample } from "../src/sdf/field.ts";
import { QUALITY_PROFILES } from "../src/services/quality.ts";

const per = bubbleCount(false, "high");
assert.equal(bubbleCount(true, "high"), per, "static bubbles remain with reduced motion");
assert.ok(bubbleCount(false, "eco") < per && bubbleCount(false, "eco") > 0, "eco keeps a lighter interior");
assert.ok(bubbleCount(false, "high", 8) < per, "a crowd reduces per-body density");
assert.equal(
  bubbleCount(false, "auto", 8, QUALITY_PROFILES.eco),
  bubbleCount(false, "eco", 8),
  "auto follows its real budget",
);
assert.equal(bubbleCount(false, "auto", 1, { pixelBudget: 2_000_000, causticSize: 256 }), bubbleCount(false, "eco"));

const a = bubbleRest("jelly-1", 0);
assert.deepEqual(bubbleRest("jelly-1", 0), a);
assert.ok(JSON.stringify(bubbleRest("jelly-2", 0)) !== JSON.stringify(a), "ids keep their own rest field");
assert.ok(JSON.stringify(bubbleRest("jelly-1", 1)) !== JSON.stringify(a), "indices stay distinct");

const body: BodySample = {
  id: 1,
  char: "blob",
  flavor: "blueberry",
  px: 0,
  py: 0.04,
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
  geometry: { size: 1, thickness: 1, roundness: 1 },
  cage: createCage(0.07, 0.07, 0.07),
  mascot: true,
};
for (let i = 0; i < per; i++) {
  const rest = bubbleRest("jelly-1", i);
  const point = mascotBodyPoint(body, ...rest);
  assert.ok(bodySdf(...point, body) < 0, `bubble ${i} stays inside the drop`);
}
body.squash = 0.55;
for (let i = 0; i < per; i++) {
  const rest = bubbleRest("jelly-1", i);
  const point = mascotBodyPoint(body, ...rest);
  assert.ok(bodySdf(...point, body) < 0, `squashed bubble ${i} stays inside`);
}
body.squash = 1;

const { app } = createMockApp();
assert.equal((await app.dispatch({ type: "addBlob", mascot: true })).ok, true);
assert.equal((await app.dispatch({ type: "addBlob", mascot: true })).ok, true);
const ids = app
  .getState()
  .document.objects.filter((object) => object.mascot)
  .map((object) => object.id);
const bodyB: BodySample = { ...body, id: 2, px: 0.12, cage: createCage(0.07, 0.07, 0.07) };
const map = (id: string) => (id === ids[0] ? 1 : id === ids[1] ? 2 : null);
const bubbles = new MascotBubbles();
bubbles.update(app.getState().document, [body, bodyB], map, false);
assert.equal(bubbles.group.children.length, 1, "one instanced cloud for every mascot");
const cloud = bubbles.group.children[0] as THREE.InstancedMesh;
assert.equal(cloud.count, per * 2);
assert.equal(bubbles.liveCount(), per * 2);
const before = new THREE.Matrix4();
const again = new THREE.Matrix4();
cloud.getMatrixAt(0, before);
cloud.geometry.computeBoundingSphere();
const worldRadius = cloud.geometry.boundingSphere!.radius * new THREE.Vector3().setFromMatrixScale(before).x;
assert.ok(
  Math.abs(worldRadius - bubbleRadius(ids[0]!, 0)) < 1e-6,
  `bubble radius uses metres once; got ${worldRadius}m`,
);
let smallest = Infinity,
  largest = 0;
for (let i = 0; i < per; i++) {
  const radius = bubbleRadius("spread", i);
  smallest = Math.min(smallest, radius);
  largest = Math.max(largest, radius);
}
assert.ok(largest > smallest * 1.6, "inclusions vary in size");
assert.ok(smallest > 0.0004 && largest < BLOB_RADIUS * 0.12, "inclusions stay small inside the drop");
bubbles.update(app.getState().document, [body, bodyB], map, false);
cloud.getMatrixAt(0, again);
assert.deepEqual(Array.from(again.elements), Array.from(before.elements));

// Check the entire rendered envelope, including a sheared cage, rather than
// accepting an interior centre with a sphere that protrudes through the skin.
const vertex = new THREE.Vector3();
const positions = cloud.geometry.getAttribute("position");
for (const size of [0.5, 1, 2])
  for (const squash of [0.55, 1, 1.4]) {
    body.geometry = { size, thickness: 1, roundness: 1 };
    body.squash = squash;
    body.yaw = Math.PI / 2;
    const deformedCage = createCage(0.07, 0.07, 0.07);
    const displacements = [...deformedCage.displacements];
    displacements[3] = 0.002;
    body.cage = { ...deformedCage, displacements };
    bubbles.update(app.getState().document, [body, bodyB], map, false);
    for (let instance = 0; instance < per; instance++) {
      cloud.getMatrixAt(instance, again);
      for (let v = 0; v < positions.count; v++) {
        vertex.fromBufferAttribute(positions, v).applyMatrix4(again);
        assert.ok(
          bodySdf(vertex.x, vertex.y, vertex.z, body) < 0,
          `bubble envelope stays inside at size ${size}, squash ${squash}`,
        );
      }
    }
  }
body.cage = createCage(0.07, 0.07, 0.07);
body.yaw = 0;
body.squash = 1;
body.geometry = { size: 2, thickness: 1, roundness: 1 };
bubbles.update(app.getState().document, [body, bodyB], map, false);
cloud.getMatrixAt(0, again);
assert.ok(
  Math.abs(new THREE.Vector3().setFromMatrixScale(again).x / new THREE.Vector3().setFromMatrixScale(before).x - 2) <
    1e-6,
  "doubling body size doubles bubble radius",
);
body.geometry = { size: 1, thickness: 1, roundness: 1 };

body.squash = 0.55;
bubbles.update(app.getState().document, [body, bodyB], map, false);
const squashed = new THREE.Matrix4();
cloud.getMatrixAt(0, squashed);
assert.ok(
  JSON.stringify(Array.from(squashed.elements)) !== JSON.stringify(Array.from(before.elements)),
  "cage squash moves the instances",
);
const meshId = cloud.uuid;

const eco = { ...app.getState().document, quality: "eco" as const };
bubbles.update(eco, [body, bodyB], map, false);
assert.equal(cloud.count, bubbleCount(false, "eco") * 2);
assert.equal(cloud.uuid, meshId, "quality changes keep the same instances");
assert.equal(
  cloud.geometry.uuid,
  (bubbles.group.children[0] as THREE.InstancedMesh).geometry.uuid,
  "quality changes keep a shared sphere",
);

bubbles.update(app.getState().document, [body, bodyB], map, true);
assert.equal(bubbles.liveCount(), per * 2, "reduced motion retains static inclusions");
assert.equal(bubbles.group.children.length, 1, "the cloud stays allocated");
bubbles.update(app.getState().document, [body, bodyB], map, false);
assert.equal(bubbles.liveCount(), per * 2);
await app.dispatch({ type: "select", ids: [ids[0]!] });
await app.dispatch({ type: "deleteSelection" });
bubbles.update(app.getState().document, [body, bodyB], map, false);
assert.equal(bubbles.liveCount(), per);
bubbles.dispose();
assert.equal(bubbles.group.children.length, 0);

const charge = createMockApp();
for (let i = 0; i < 8; i++) assert.equal((await charge.app.dispatch({ type: "addBlob", mascot: true })).ok, true);
const eightIds = charge.app
  .getState()
  .document.objects.filter((object) => object.mascot)
  .map((object) => object.id);
assert.equal(eightIds.length, 8);
const eightBodies = eightIds.map((_, index) => ({
  ...body,
  id: index + 1,
  px: (index % 4) * 0.12,
  pz: Math.floor(index / 4) * 0.12,
  cage: createCage(0.07, 0.07, 0.07),
}));
const eightMap = (id: string) => {
  const index = eightIds.indexOf(id);
  return index >= 0 ? index + 1 : null;
};
const highEight = { ...charge.app.getState().document, quality: "high" as const };
const leak = new MascotBubbles();
const emptyEight = { ...highEight, objects: highEight.objects.filter((object) => !object.mascot) };
for (let cycle = 0; cycle < 8; cycle++) {
  leak.update(highEight, eightBodies, eightMap, false);
  assert.equal(leak.group.children.length, 1, `cycle ${cycle} keeps one cloud`);
  assert.equal(leak.liveCount(), bubbleCount(false, "high", 8) * 8, `cycle ${cycle} respects the crowd budget`);
  leak.update(emptyEight, [], eightMap, false);
  assert.equal(leak.liveCount(), 0, `cycle ${cycle} hides every instance`);
  assert.equal(leak.group.children.length, 1, `cycle ${cycle} does not allocate a new mesh`);
}
leak.update(highEight, eightBodies, eightMap, false);
const ecoEight = { ...highEight, quality: "eco" as const };
leak.update(ecoEight, eightBodies, eightMap, false);
assert.equal(leak.liveCount(), bubbleCount(false, "eco", 8) * 8, "eco reduces a crowd without removing all inclusions");
leak.dispose();
console.log(
  "verify-bubbles: rest stability, interior, quality, two mascots, eight-mascot leak cycle and disposal passed",
);
