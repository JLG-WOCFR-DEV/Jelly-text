const assert = {
  ok(value: unknown, message = "Assertion failed") { if (!value) throw new Error(message); },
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
import { MascotBubbles, bubbleCount, bubbleRest } from "../src/graphics/bubbles.ts";
import { mascotBodyPoint } from "../src/graphics/mascot.ts";
import { createCage } from "../src/physics/cage.ts";
import { bodySdf, type BodySample } from "../src/sdf/field.ts";

assert.equal(bubbleCount(true, "high"), 0);
assert.equal(bubbleCount(false, "eco"), 3);
assert.equal(bubbleCount(false, "balanced"), 6);
assert.equal(bubbleCount(false, "high"), 6);

const a = bubbleRest("jelly-1", 0);
assert.deepEqual(bubbleRest("jelly-1", 0), a);
assert.ok(JSON.stringify(bubbleRest("jelly-2", 0)) !== JSON.stringify(a), "ids keep their own rest field");
assert.ok(JSON.stringify(bubbleRest("jelly-1", 1)) !== JSON.stringify(a), "indices stay distinct");

const body: BodySample = {
  id: 1, char: "blob", flavor: "blueberry", px: 0, py: 0.04, pz: 0,
  squash: 1, scale: 1, slurp: 0, grabbing: false,
  grabLocalX: 0, grabLocalY: 0, grabLocalZ: 0, grabDispX: 0, grabDispY: 0, grabDispZ: 0,
  fusion: 0, radius: BLOB_RADIUS, geometry: { size: 1, thickness: 1, roundness: 1 },
  cage: createCage(0.07, 0.07, 0.07), mascot: true,
};
for (let i = 0; i < 6; i++) {
  const rest = bubbleRest("jelly-1", i);
  const point = mascotBodyPoint(body, ...rest);
  assert.ok(bodySdf(...point, body) < 0, `bubble ${i} stays inside the drop`);
}

const { app } = createMockApp();
assert.equal((await app.dispatch({ type: "addBlob", mascot: true })).ok, true);
assert.equal((await app.dispatch({ type: "addBlob", mascot: true })).ok, true);
const ids = app.getState().document.objects.filter(object => object.mascot).map(object => object.id);
const bodyB: BodySample = { ...body, id: 2, px: 0.12, cage: createCage(0.07, 0.07, 0.07) };
const map = (id: string) => id === ids[0] ? 1 : id === ids[1] ? 2 : null;
const bubbles = new MascotBubbles();
bubbles.update(app.getState().document, [body, bodyB], map, false);
assert.equal(bubbles.group.children.length, 2);
const first = bubbles.group.children[0] as THREE.InstancedMesh;
assert.equal(first.count, 6);
const before = new THREE.Matrix4();
const again = new THREE.Matrix4();
first.getMatrixAt(0, before);
bubbles.update(app.getState().document, [body, bodyB], map, false);
first.getMatrixAt(0, again);
assert.deepEqual(Array.from(again.elements), Array.from(before.elements));

body.squash = 0.55;
bubbles.update(app.getState().document, [body, bodyB], map, false);
const squashed = new THREE.Matrix4();
first.getMatrixAt(0, squashed);
assert.ok(JSON.stringify(Array.from(squashed.elements)) !== JSON.stringify(Array.from(before.elements)), "cage squash moves the instances");

const eco = { ...app.getState().document, quality: "eco" as const };
bubbles.update(eco, [body, bodyB], map, false);
assert.equal((bubbles.group.children[0] as THREE.InstancedMesh).count, 3);

bubbles.update(app.getState().document, [body, bodyB], map, true);
assert.equal(bubbles.group.children.length, 0, "reduced motion drops the instances");
bubbles.update(app.getState().document, [body, bodyB], map, false);
assert.equal(bubbles.group.children.length, 2);
await app.dispatch({ type: "select", ids: [ids[0]!] });
await app.dispatch({ type: "deleteSelection" });
bubbles.update(app.getState().document, [body, bodyB], map, false);
assert.equal(bubbles.group.children.length, 1);
bubbles.dispose();
assert.equal(bubbles.group.children.length, 0);
console.log("verify-bubbles: rest stability, interior, quality, two mascots and disposal passed");
