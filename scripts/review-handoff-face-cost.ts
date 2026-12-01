// One-off split of MascotFaces.update. Not imported by the app or npm test.
import * as THREE from "three/webgpu";
import { sceneForUI } from "../src/ui/fixtures.ts";
import { MascotFaces } from "../src/graphics/mascot.ts";
import { createCage } from "../src/physics/cage.ts";
import { BLOB_RADIUS } from "../src/constants.ts";
import type { BodySample } from "../src/sdf/field.ts";

const originalNormals = THREE.BufferGeometry.prototype.computeVertexNormals;
let normalMs = 0;
let normalCalls = 0;
THREE.BufferGeometry.prototype.computeVertexNormals = function (this: THREE.BufferGeometry) {
  const start = performance.now();
  originalNormals.call(this);
  normalMs += performance.now() - start;
  normalCalls++;
};

const doc = sceneForUI("mascots")!;
doc.objects = doc.objects.slice(0, 8);
const bodies: BodySample[] = doc.objects.map((object, index) => ({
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
  grabLocalX: 0,
  grabLocalY: 0,
  grabLocalZ: 0,
  grabDispX: 0,
  grabDispY: 0,
  grabDispZ: 0,
  fusion: 0,
  radius: BLOB_RADIUS * (object.geometry?.size ?? 1),
  geometry: object.geometry,
  cage: createCage(0.07, 0.07, 0.07),
  mascot: true,
  yaw: 0,
  vx: 0,
  vy: 0,
  vz: 0,
}));
const map = (id: string) => {
  const index = doc.objects.findIndex((object) => object.id === id);
  return index < 0 ? null : index + 1;
};

function poseKey(face: { controller: { pose: Record<string, number> } }, body: BodySample): string {
  const pose = face.controller.pose;
  const cage = body.cage?.displacements.join(",") ?? "";
  return [
    pose.eyeOpen,
    pose.lookX,
    pose.lookY,
    pose.pupil,
    pose.mouthOpen,
    pose.smile,
    pose.sway,
    pose.browHeight,
    pose.browTilt,
    pose.browCurve,
    pose.browAsymmetry,
    body.px,
    body.py,
    body.pz,
    body.yaw ?? 0,
    body.squash,
    body.scale,
    body.slurp,
    body.geometry?.size ?? 1,
    body.cage?.halfX,
    body.cage?.halfY,
    body.cage?.halfZ,
    cage,
  ].join("|");
}

function run(label: string, frames: number, mutate: (frame: number, time: number) => void): void {
  const faces = new MascotFaces();
  let time = 0;
  faces.update(doc, bodies, map, time, false);
  const internal = (faces as unknown as { faces: Map<string, { controller: { pose: Record<string, number> } }> }).faces;
  let same = 0;
  let compared = 0;
  const previous = new Map<string, string>();
  normalMs = 0;
  normalCalls = 0;
  const start = performance.now();
  for (let frame = 0; frame < frames; frame++) {
    time += 1 / 60;
    mutate(frame, time);
    faces.update(doc, bodies, map, time, false);
    for (const [id, face] of internal) {
      const body = bodies[doc.objects.findIndex((object) => object.id === id)]!;
      const key = poseKey(face, body);
      if (previous.has(id)) {
        compared++;
        if (previous.get(id) === key) same++;
      }
      previous.set(id, key);
    }
  }
  const total = performance.now() - start;
  console.log(
    JSON.stringify({
      label,
      frames,
      faces: doc.objects.length,
      totalMs: total,
      perFrameMs: total / frames,
      normalMs,
      normalPerFrameMs: normalMs / frames,
      projectPerFrameMs: (total - normalMs) / frames,
      normalCalls,
      identicalKeyFrames: same,
      compared,
      identicalRatio: compared ? same / compared : 0,
    }),
  );
  faces.dispose();
}

const rest = () => {};
run("rest-time-advances", 180, rest);
run("bounce-pose", 180, (frame) => {
  for (const body of bodies) {
    body.px += 0.0004;
    body.py = 0.032 + Math.abs(Math.sin(frame / 8)) * 0.02;
    body.squash = 0.7 + (frame % 20) * 0.02;
    body.vy = frame % 20 < 8 ? 0.4 : -0.1;
  }
});
run("identical-repeat", 30, () => {});
// Freeze the clock the way a paused simulation would: same time, dt path depends on lastTime.
const faces = new MascotFaces();
faces.update(doc, bodies, map, 1, false);
const start = performance.now();
for (let i = 0; i < 30; i++) faces.update(doc, bodies, map, 1, false);
console.log(JSON.stringify({ label: "paused-same-time", perFrameMs: (performance.now() - start) / 30 }));
faces.dispose();

// Compare one fast normal implementation against Three on the live face geometries.
function fastNormals(geometry: THREE.BufferGeometry): void {
  const index = geometry.index;
  const position = geometry.getAttribute("position") as THREE.BufferAttribute;
  const normal = geometry.getAttribute("normal") as THREE.BufferAttribute;
  if (!index || !position || !normal) return;
  const p = position.array as Float32Array;
  const n = normal.array as Float32Array;
  n.fill(0);
  const idx = index.array as ArrayLike<number>;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i]! * 3,
      b = idx[i + 1]! * 3,
      c = idx[i + 2]! * 3;
    const abx = p[a]! - p[b]!,
      aby = p[a + 1]! - p[b + 1]!,
      abz = p[a + 2]! - p[b + 2]!;
    const cbx = p[c]! - p[b]!,
      cby = p[c + 1]! - p[b + 1]!,
      cbz = p[c + 2]! - p[b + 2]!;
    const nx = cby * abz - cbz * aby;
    const ny = cbz * abx - cbx * abz;
    const nz = cbx * aby - cby * abx;
    n[a]! += nx;
    n[a + 1]! += ny;
    n[a + 2]! += nz;
    n[b]! += nx;
    n[b + 1]! += ny;
    n[b + 2]! += nz;
    n[c]! += nx;
    n[c + 1]! += ny;
    n[c + 2]! += nz;
  }
  for (let i = 0; i < n.length; i += 3) {
    const length = Math.hypot(n[i]!, n[i + 1]!, n[i + 2]!);
    const scale = length > 0 ? 1 / length : 0;
    n[i]! *= scale;
    n[i + 1]! *= scale;
    n[i + 2]! *= scale;
  }
  normal.needsUpdate = true;
}

THREE.BufferGeometry.prototype.computeVertexNormals = originalNormals;
const probe = new MascotFaces();
probe.update(doc, bodies, map, 2.4, false);
let maxDelta = 0;
let vertices = 0;
const group = probe.group;
group.traverse((object) => {
  const mesh = object as THREE.Mesh;
  if (!mesh.geometry?.getAttribute) return;
  const position = mesh.geometry.getAttribute("position");
  if (!position) return;
  const before = Float32Array.from((mesh.geometry.getAttribute("normal") as THREE.BufferAttribute).array);
  fastNormals(mesh.geometry);
  const after = mesh.geometry.getAttribute("normal") as THREE.BufferAttribute;
  for (let i = 0; i < before.length; i++) maxDelta = Math.max(maxDelta, Math.abs(before[i]! - after.array[i]!));
  vertices += position.count;
  mesh.geometry.computeVertexNormals();
});
const repeats = 40;
let slow = 0;
let fast = 0;
const geometries: THREE.BufferGeometry[] = [];
group.traverse((object) => {
  const mesh = object as THREE.Mesh;
  if (mesh.geometry?.index) geometries.push(mesh.geometry);
});
for (let i = 0; i < repeats; i++) {
  const a = performance.now();
  for (const geometry of geometries) geometry.computeVertexNormals();
  slow += performance.now() - a;
  const b = performance.now();
  for (const geometry of geometries) fastNormals(geometry);
  fast += performance.now() - b;
}
console.log(
  JSON.stringify({
    label: "normals-oracle",
    meshes: geometries.length,
    vertices,
    maxAbsDelta: maxDelta,
    threeMs: slow / repeats,
    fastMs: fast / repeats,
  }),
);
probe.dispose();
