import * as THREE from "three/webgpu";
import { createMockApp } from "../src/app/index.ts";
import { LETTER } from "../src/constants.ts";
import {
  InclusionField,
  flavorInclusion,
  inclusionPieces,
  inclusionPoint,
  type InclusionKind,
} from "../src/graphics/inclusions.ts";
import { JellyWorld } from "../src/physics/world.ts";
import { bodySdf, type BodySample } from "../src/sdf/field.ts";

const assert = {
  ok(value: unknown, message: string) {
    if (!value) throw new Error(message);
  },
  equal(actual: unknown, expected: unknown, message?: string) {
    if (actual !== expected) throw new Error(message ?? `Expected ${expected}, got ${actual}`);
  },
};

assert.equal(flavorInclusion("blueberry"), null, "the welcome gel stays free of a named piece");
assert.equal(flavorInclusion("yuzu"), "segment");
assert.equal(flavorInclusion("cassis"), "berries");
assert.equal(flavorInclusion("cola"), "cube");
assert.equal(flavorInclusion("tofu"), "block");

function inside(sample: BodySample, kind: InclusionKind, label: string): void {
  for (const piece of inclusionPieces(sample.char, kind)) {
    const [ux, uy, uz] = piece.unit;
    const [hx, hy, hz] = piece.half;
    const probes: readonly [number, number, number][] = [
      [ux, uy, uz],
      [ux + hx / LETTER.height, uy, uz],
      [ux - hx / LETTER.height, uy, uz],
      [ux, uy + hy / LETTER.height, uz],
      [ux, uy - hy / LETTER.height, uz],
      [ux, uy, uz + hz / LETTER.height],
      [ux, uy, uz - hz / LETTER.height],
    ];
    for (const probe of probes) {
      const point = inclusionPoint(sample, probe[0], probe[1], probe[2]);
      assert.ok(bodySdf(point[0], point[1], point[2], sample) < 0, `${label} ${kind} stays inside the gel`);
    }
  }
}

const world = new JellyWorld();
for (const char of ["O", "I", "J"] as const) {
  const body = world.spawn(char, "yuzu", true)!;
  inside(body.toSample(), "segment", char);
  inside(body.toSample(), "berries", char);
  inside(body.toSample(), "cube", char);
  inside(body.toSample(), "block", char);
  body.squash = 0.62;
  inside(body.toSample(), "segment", `${char} squashed`);
  body.squash = 1;
  (body.cage.displacements as number[])[1] = 0.004;
  inside(body.toSample(), "cube", `${char} leaned`);
}

const drop = world.spawnBlob("cassis", true)!;
drop.mascot = true;
inside(drop.toSample(), "berries", "mascot");
drop.squash = 0.62;
inside(drop.toSample(), "segment", "mascot squashed");

const { app } = createMockApp();
assert.equal((await app.dispatch({ type: "addText", text: "OJ" })).ok, true);
const letters = app.getState().document.objects.filter((object) => object.char === "O" || object.char === "J");
assert.equal(letters.length, 2);
await app.dispatch({ type: "select", ids: letters.map((object) => object.id) });
await app.dispatch({ type: "setColor", flavor: "cassis" });
const samples = new Map<string, BodySample>();
for (const object of letters) {
  const body = world.spawn(object.char, "cassis", true)!;
  samples.set(object.id, body.toSample());
}
const field = new InclusionField();
const document = app.getState().document;
field.update(document, [...samples.values()], (id) => samples.get(id)?.id ?? null);
assert.equal(field.liveCount(), 6, "two cassis letters carry three berries each");
const berry = field.group.children.find((child) => child.name === "jelly-inclusion-berries") as THREE.InstancedMesh;
assert.equal(berry.count, 6);
assert.ok(
  field.group.children.filter((child) => (child as THREE.InstancedMesh).visible).length === 1,
  "only the berry mesh is live",
);

await app.dispatch({ type: "setColor", flavor: "blueberry" });
field.update(app.getState().document, [...samples.values()], (id) => samples.get(id)?.id ?? null);
assert.equal(field.liveCount(), 0, "clearing the named gel removes the pieces");

await app.dispatch({ type: "addBlob", prop: "block" });
const block = app.getState().document.objects.find((object) => object.prop === "block")!;
await app.dispatch({ type: "select", ids: [block.id] });
await app.dispatch({ type: "setColor", flavor: "yuzu" });
const blockBody = world.spawn("blob", "yuzu", true)!;
field.update(app.getState().document, [blockBody.toSample()], (id) => (id === block.id ? blockBody.id : null));
assert.equal(field.liveCount(), 0, "a solid block does not carry an inclusion");
field.dispose();

console.log("verify-inclusions: ok");
