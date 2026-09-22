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
import { MascotBubbles, bubbleCount, bubbleDrift, bubbleRest } from "../src/graphics/bubbles.ts";
import { mascotBodyPoint } from "../src/graphics/mascot.ts";
import { createCage } from "../src/physics/cage.ts";
import { bodySdf, type BodySample } from "../src/sdf/field.ts";
import { QUALITY_PROFILES } from "../src/services/quality.ts";

assert.equal(bubbleCount(true, "high"), 0);
assert.equal(bubbleCount(false, "eco"), 3);
assert.equal(bubbleCount(false, "balanced"), 6);
assert.equal(bubbleCount(false, "high"), 6);
assert.equal(bubbleCount(false, "high", 4), 4);
assert.equal(bubbleCount(false, "eco", 4), 2);
assert.equal(bubbleCount(false, "high", 8), 2);
assert.equal(bubbleCount(false, "eco", 8), 0);
assert.equal(bubbleCount(false, "auto", 8), 2);
assert.equal(bubbleCount(false, "auto", 8, QUALITY_PROFILES.eco), 0, "auto at the eco budget drops eight-mascot bubbles");
assert.equal(bubbleCount(false, "auto", 1, { pixelBudget: 2_000_000, causticSize: 256 }), 3, "the first auto step tapers a single drop");

assert.deepEqual(bubbleDrift("jelly-1", 0, 1.2, true), [0, 0, 0]);
const drifted = bubbleDrift("jelly-1", 0, 1.4, false);
const driftSpan = Math.hypot(...drifted);
assert.ok(driftSpan > 0 && driftSpan < BLOB_RADIUS * 0.2, "drift stays a fraction of the radius");
assert.deepEqual(bubbleDrift("jelly-1", 0, 1.4, false), drifted);
assert.ok(JSON.stringify(bubbleDrift("jelly-2", 0, 1.4, false)) !== JSON.stringify(drifted), "drift phase follows the id");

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
body.squash = 0.55;
for (let i = 0; i < 6; i++) {
  const rest = bubbleRest("jelly-1", i);
  const point = mascotBodyPoint(body, ...rest);
  assert.ok(bodySdf(...point, body) < 0, `squashed bubble ${i} stays inside`);
}
body.squash = 1;

const { app } = createMockApp();
assert.equal((await app.dispatch({ type: "addBlob", mascot: true })).ok, true);
assert.equal((await app.dispatch({ type: "addBlob", mascot: true })).ok, true);
const ids = app.getState().document.objects.filter(object => object.mascot).map(object => object.id);
const bodyB: BodySample = { ...body, id: 2, px: 0.12, cage: createCage(0.07, 0.07, 0.07) };
const map = (id: string) => id === ids[0] ? 1 : id === ids[1] ? 2 : null;
const bubbles = new MascotBubbles();
bubbles.update(app.getState().document, [body, bodyB], map, false);
assert.equal(bubbles.group.children.length, 1, "one instanced cloud for every mascot");
const cloud = bubbles.group.children[0] as THREE.InstancedMesh;
assert.equal(cloud.count, 12);
assert.equal(bubbles.liveCount(), 12);
const before = new THREE.Matrix4();
const again = new THREE.Matrix4();
cloud.getMatrixAt(0, before);
bubbles.update(app.getState().document, [body, bodyB], map, false);
cloud.getMatrixAt(0, again);
assert.deepEqual(Array.from(again.elements), Array.from(before.elements));

body.squash = 0.55;
bubbles.update(app.getState().document, [body, bodyB], map, false);
const squashed = new THREE.Matrix4();
cloud.getMatrixAt(0, squashed);
assert.ok(JSON.stringify(Array.from(squashed.elements)) !== JSON.stringify(Array.from(before.elements)), "cage squash moves the instances");
const meshId = cloud.uuid;

const eco = { ...app.getState().document, quality: "eco" as const };
bubbles.update(eco, [body, bodyB], map, false);
assert.equal(cloud.count, 6);
assert.equal(cloud.uuid, meshId, "quality changes keep the same instances");
assert.equal(cloud.geometry.uuid, (bubbles.group.children[0] as THREE.InstancedMesh).geometry.uuid, "quality changes keep a shared sphere");

bubbles.update(app.getState().document, [body, bodyB], map, true);
assert.equal(bubbles.liveCount(), 0, "reduced motion drops the instances");
assert.equal(bubbles.group.children.length, 1, "the cloud stays allocated");
bubbles.update(app.getState().document, [body, bodyB], map, false);
assert.equal(bubbles.liveCount(), 12);
await app.dispatch({ type: "select", ids: [ids[0]!] });
await app.dispatch({ type: "deleteSelection" });
bubbles.update(app.getState().document, [body, bodyB], map, false);
assert.equal(bubbles.liveCount(), 6);
bubbles.dispose();
assert.equal(bubbles.group.children.length, 0);

const charge = createMockApp();
for (let i = 0; i < 8; i++) assert.equal((await charge.app.dispatch({ type: "addBlob", mascot: true })).ok, true);
const eightIds = charge.app.getState().document.objects.filter(object => object.mascot).map(object => object.id);
assert.equal(eightIds.length, 8);
const eightBodies = eightIds.map((_, index) => ({
  ...body, id: index + 1, px: (index % 4) * 0.12, pz: Math.floor(index / 4) * 0.12, cage: createCage(0.07, 0.07, 0.07),
}));
const eightMap = (id: string) => {
  const index = eightIds.indexOf(id);
  return index >= 0 ? index + 1 : null;
};
const highEight = { ...charge.app.getState().document, quality: "high" as const };
const leak = new MascotBubbles();
const emptyEight = { ...highEight, objects: highEight.objects.filter(object => !object.mascot) };
for (let cycle = 0; cycle < 8; cycle++) {
  leak.update(highEight, eightBodies, eightMap, false);
  assert.equal(leak.group.children.length, 1, `cycle ${cycle} keeps one cloud`);
  assert.equal(leak.liveCount(), 16, `cycle ${cycle} keeps two instances per mascot`);
  leak.update(emptyEight, [], eightMap, false);
  assert.equal(leak.liveCount(), 0, `cycle ${cycle} hides every instance`);
  assert.equal(leak.group.children.length, 1, `cycle ${cycle} does not allocate a new mesh`);
}
leak.update(highEight, eightBodies, eightMap, false);
const ecoEight = { ...highEight, quality: "eco" as const };
leak.update(ecoEight, eightBodies, eightMap, false);
assert.equal(leak.liveCount(), 0, "eco drops bubbles at eight mascots");
leak.dispose();

const source = app.getState().document;
const letterOnly = { ...source, objects: [{ ...source.objects[0]!, id: "ess", char: "S" }] };
const letters = new MascotBubbles();
letters.update(letterOnly, [body], () => 1, false, undefined, 1.2);
assert.equal(letters.liveCount(), 0, "letters do not grow interior bubbles");
letters.dispose();

const dropOnly = { ...source, objects: [{ ...source.objects[0]!, id: "drop", char: "blob" }] };
const dropBody: BodySample = { ...body, id: 4, mascot: undefined };
const drops = new MascotBubbles();
const dropMap = (id: string) => id === "drop" ? 4 : null;
drops.update(dropOnly, [dropBody], dropMap, false, undefined, 0);
assert.equal(drops.liveCount(), 6, "a plain drop keeps interior bubbles");
const beforeDrift = new THREE.Matrix4();
const afterDrift = new THREE.Matrix4();
(drops.group.children[0] as THREE.InstancedMesh).getMatrixAt(0, beforeDrift);
drops.update(dropOnly, [dropBody], dropMap, false, undefined, 1.6);
(drops.group.children[0] as THREE.InstancedMesh).getMatrixAt(0, afterDrift);
assert.ok(JSON.stringify(Array.from(beforeDrift.elements)) !== JSON.stringify(Array.from(afterDrift.elements)), "simulation time drifts the drop");
for (let i = 0; i < 6; i++) {
  const rest = bubbleRest("jelly-1", i);
  const drift = bubbleDrift("jelly-1", i, 1.6, false);
  const point = mascotBodyPoint(body, rest[0] + drift[0], rest[1] + drift[1], rest[2] + drift[2]);
  assert.ok(bodySdf(...point, body) < 0, `drifted mascot bubble ${i} stays inside`);
}
drops.dispose();
console.log("verify-bubbles: rest stability, interior, quality, two mascots, eight-mascot leak cycle and disposal passed");
