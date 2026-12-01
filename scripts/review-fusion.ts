// Development-only visual fixture. Not an entry point in the production build.
import * as THREE from "three/webgpu";
import { createRenderer } from "../src/graphics/renderer.ts";
import { createEnvironment } from "../src/graphics/environment.ts";
import { createJellyMaterial } from "../src/graphics/jelly-material.ts";
import { createComposite } from "../src/graphics/composite.ts";

import { MascotFaces } from "../src/graphics/mascot.ts";
import { MascotBubbles } from "../src/graphics/bubbles.ts";
import { FaceController } from "../src/graphics/expression.ts";
import { JellySurface } from "../src/sdf/mesher.ts";
import { createDefaultDocument } from "../src/app/scene.ts";
import { createCage } from "../src/physics/cage.ts";
import { BLOB_RADIUS } from "../src/constants.ts";
import { MASCOT_DROP } from "../src/sdf/mascot-profile.ts";
import type { BodySample } from "../src/sdf/field.ts";
import { inspectSurface, inspectAllocation } from "./inspect-surface.ts";
import { distribution } from "../src/diagnostics/metrics.ts";

const output = document.querySelector<HTMLOutputElement>("output")!;
const handle = await createRenderer(document.querySelector<HTMLElement>("#stage")!, (error) => {
  output.value = error.message;
});
const { renderer, camera } = handle;
const scene = new THREE.Scene();
const env = createEnvironment(renderer, scene);
scene.background = new THREE.Color("#f0f1f2");
scene.fog = null;
scene.environmentIntensity = 0.88;
scene.environmentRotation.y = -0.65;
const key = new THREE.DirectionalLight("#eef2f8", 1.6);
key.position.set(-0.15, 0.45, 0.18);
scene.add(key);
const plane = new THREE.Mesh(
  new THREE.PlaneGeometry(10, 10),
  new THREE.MeshStandardNodeMaterial({ color: "#eeeeec", roughness: 1 }),
);
plane.rotation.x = -Math.PI / 2;
plane.position.y = -0.001;
scene.add(plane);
const grid = new THREE.GridHelper(0.4, 40, "#172d40", "#778895");
grid.rotation.x = Math.PI / 2;
grid.position.set(0, 0.09, -0.07);
scene.add(grid);
const material = createJellyMaterial();
const surface = new JellySurface(material);
await surface.attachRenderer(renderer);
scene.add(surface.mesh);
const faces = new MascotFaces();
const bubbles = new MascotBubbles();
scene.add(faces.group, bubbles.group);
const composite = createComposite(renderer, scene, camera);
const value = (id: string) => (document.getElementById(id) as HTMLSelectElement).value;
const checked = (id: string) => (document.getElementById(id) as HTMLInputElement).checked;
let doc = createDefaultDocument();
let bodies: BodySample[] = [];
let frames: number[] = [],
  previous = 0,
  changedAt = 0;
let gpuMs: unknown = null;
function reset(): void {
  doc = createDefaultDocument();
  doc.quality = checked("eco") ? "eco" : "high";
  const count = 2,
    size = Number(value("size"));
  doc.objects = Array.from({ length: count }, (_, i) => ({
    ...structuredClone(doc.objects[0]!),
    id: `review-${i}`,
    mascot: true,
    geometry: { ...doc.defaults.geometry, size },
  }));
  bodies = doc.objects.map((object, i) => ({
    id: i + 1,
    char: "blob",
    flavor: "blueberry",
    mascot: true,
    px: (i - 0.5) * 0.16 * size,
    py: BLOB_RADIUS * (MASCOT_DROP.ry - MASCOT_DROP.lift) * size,
    pz: 0,
    squash: 1,
    scale: 1,
    slurp: 0,
    grabbing: false,
    radius: BLOB_RADIUS * size,
    grabLocalX: 0,
    grabLocalY: 0,
    grabLocalZ: 0,
    grabDispX: 0,
    grabDispY: 0,
    grabDispZ: 0,
    fusion: 0,
    shapeBlend: 0.0005,
    geometry: object.geometry,
    cage: createCage(0.05 * size, 0.05 * size, 0.05 * size),
  }));
  camera.position.set(0, 0.07 * size, 0.33 * size);
  camera.lookAt(0, 0.035 * size, 0);
  camera.near = 0.001;
  camera.updateProjectionMatrix();
  handle.setPixelBudget(checked("eco") ? 1_000_000 : 3_000_000);
  grid.visible = checked("grid");
  grid.scale.setScalar(size);
  grid.position.set(0, 0.09 * size, -0.07 * size);
  frames = [];
  changedAt = performance.now();
}
document.querySelector("header")!.addEventListener("change", reset);
reset();
let inspecting = false;
document.getElementById("capacity")!.addEventListener("click", async () => {
  const target = document.getElementById("capacity-result")!;
  target.textContent = "Vérification de la capacité…";
  try {
    target.textContent = JSON.stringify(await inspectAllocation(renderer), null, 2);
  } catch (error) {
    target.textContent = `ÉCHEC : ${error}`;
  }
});
document.getElementById("inspect")!.addEventListener("click", async () => {
  if (inspecting) return;
  inspecting = true;
  const target = document.getElementById("inspection")!;
  target.textContent = "Lecture des buffers GPU…";
  try {
    target.textContent = JSON.stringify(
      await inspectSurface(renderer, surface.geometry, structuredClone(bodies)),
      null,
      2,
    );
  } catch (error) {
    target.textContent = `ÉCHEC : ${error}`;
  } finally {
    inspecting = false;
  }
});
renderer.setAnimationLoop((now: number) => {
  if (inspecting) return;
  const elapsed = (now - changedAt) / 1000;
  const dt = previous ? now - previous : 0;
  previous = now;
  const size = Number(value("size"));
  const squash = checked("deform") ? 0.85 + Math.sin(elapsed * 1.5) * 0.3 : 1;
  for (const body of bodies) {
    body.squash = squash;
    body.yaw = Number(value("view"));
    body.py = BLOB_RADIUS * (MASCOT_DROP.ry - MASCOT_DROP.lift) * size * squash;
  }
  const distance = (checked("approach") ? 0.11 + Math.cos(elapsed * 0.8) * 0.05 : Number(value("distance"))) * size;
  bodies[0]!.px = -distance / 2;
  bodies[1]!.px = distance / 2;
  bodies[1]!.char = value("neighbor") === "letter" ? "B" : "blob";
  bodies[1]!.mascot = value("neighbor") !== "letter";
  doc.objects[1]!.mascot = bodies[1]!.mascot ? true : undefined;
  bodies[1]!.flavor = "strawberry";
  bodies.forEach((b) => {
    b.shapeBlend = 0.008 * size;
  });
  surface.beginTiming(now, (sample) => {
    gpuMs = sample.gpuMs;
  });
  surface.update(bodies);
  surface.sampleDiagnostics(now);
  const phase = new FaceController(doc.objects[0]!.id).phase;
  const eye = value("eyes");
  const time =
    eye === "closed"
      ? 4.48 - phase
      : eye === "half"
        ? 4.4175 - phase
        : eye === "play"
          ? ((4.3 + elapsed * 0.15) % 4.7) - phase
          : 1;
  faces.update(doc, bodies, (id) => doc.objects.findIndex((o) => o.id === id) + 1, time, false, { dt: 1 / 60 });
  const candidate = value("bubbles");
  bubbles.update(
    doc,
    bodies,
    (id) => doc.objects.findIndex((o) => o.id === id) + 1,
    false,
    undefined,
    candidate === "auto" ? undefined : Number(candidate),
  );
  composite.render();
  if (elapsed > 2 && dt > 0 && dt < 200) {
    frames.push(dt);
    if (frames.length > 240) frames.shift();
  }
  const stats = distribution(frames);
  output.value = JSON.stringify({
    revision: "gel-subdivision",
    gpuMs,
    size,
    quality: doc.quality,
    approach: checked("approach"),
    deform: checked("deform"),
    vertices: surface.metrics.vertices,
    refinementLimited: surface.metrics.refinementLimited,
    distance: distance.toFixed(4),
    skins: surface.mesh.children.length,
    bricks: surface.metrics.bricks,
    overflow: surface.metrics.overflow,
    count: bodies.length,
    bubbles: bubbles.liveCount(),
    eye,
    median: stats.medianMs,
    p95: stats.p95Ms,
    samples: frames.length,
    buffers: surface.metrics.allocatedBufferBytes,
  });
});
window.addEventListener(
  "pagehide",
  () => {
    renderer.setAnimationLoop(null);
    faces.dispose();
    bubbles.dispose();
    surface.dispose();
    material.dispose();
    grid.geometry.dispose();
    (grid.material as THREE.Material).dispose();
    plane.geometry.dispose();
    plane.material.dispose();
    composite.dispose();
    env.dispose();
    handle.dispose();
  },
  { once: true },
);
