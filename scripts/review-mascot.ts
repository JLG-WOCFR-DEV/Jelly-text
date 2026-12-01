// Development-only visual fixture. Not an entry point in the production build.
import * as THREE from "three/webgpu";
import { createRenderer } from "../src/graphics/renderer.ts";
import { createEnvironment } from "../src/graphics/environment.ts";
import { createJellyMaterial, syncJellyEnvironment } from "../src/graphics/jelly-material.ts";
import { createComposite } from "../src/graphics/composite.ts";
import { MascotSurfaces } from "../src/graphics/mascot-surface.ts";
import { MascotFaces } from "../src/graphics/mascot.ts";
import { MascotBubbles } from "../src/graphics/bubbles.ts";
import { FaceController, blinkWeight } from "../src/graphics/expression.ts";
import { GpuMesher } from "../src/sdf/gpu-mesher.ts";
import { createDefaultDocument } from "../src/app/scene.ts";
import { createCage } from "../src/physics/cage.ts";
import { BLOB_RADIUS } from "../src/constants.ts";
import { MASCOT_DROP } from "../src/sdf/mascot-profile.ts";
import type { BodySample } from "../src/sdf/field.ts";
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
const gpu = new GpuMesher();
await gpu.init(renderer);
const root = new THREE.Mesh(gpu.geometry, material);
root.frustumCulled = false;
scene.add(root);
root.onBeforeRender = (_renderer, scene) => syncJellyEnvironment(material, scene);
const skins = new MascotSurfaces(root);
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
function reset(): void {
  doc = createDefaultDocument();
  doc.quality = checked("eco") ? "eco" : "high";
  const count = Number(value("count")),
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
    px: count === 1 ? 0 : ((i % 4) - 1.5) * 0.13 * size,
    py: BLOB_RADIUS * (MASCOT_DROP.ry - MASCOT_DROP.lift) * size,
    pz: count > 4 ? (Math.floor(i / 4) - 0.5) * 0.13 * size : 0,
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
  camera.position.set(0, 0.06 * size, (count === 1 ? 0.19 : 0.65) * size);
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

/** Drive the production face controller. Rest leaves the eyelid fixture unchanged. */
function applyReaction(body: BodySample, elapsed: number, reaction: string, deform: boolean): void {
  body.grabbing = false;
  body.grabDispX = 0;
  body.grabDispY = 0;
  body.grabDispZ = 0;
  body.vy = 0;
  body.vx = 0;
  body.vz = 0;
  body.impactAge = 99;
  const schedule = reaction === "chain" ? Math.min(elapsed, 2.55) : elapsed;
  const mode =
    reaction === "chain"
      ? schedule < 0.4
        ? "rest"
        : schedule < 1.1
          ? "grab"
          : schedule < 1.45
            ? "lift"
            : schedule < 1.7
              ? "impact"
              : "joy"
      : reaction;
  let squash = deform && reaction === "rest" ? 0.85 + Math.sin(elapsed * 1.5) * 0.3 : 1;
  if (mode === "grab" || (mode === "joy" && reaction !== "chain" && elapsed < 0.12)) {
    body.grabbing = true;
    body.grabDispY = body.radius * 0.55;
  }
  if (mode === "lift") body.vy = 0.45;
  if (mode === "impact") {
    body.impactAge = 0.04;
    squash = 0.62;
  }
  body.squash = squash;
}

renderer.setAnimationLoop((now: number) => {
  const elapsed = (now - changedAt) / 1000;
  const dt = previous ? now - previous : 0;
  previous = now;
  const size = Number(value("size"));
  const reaction = value("reaction");
  for (const body of bodies) {
    body.yaw = Number(value("view"));
    applyReaction(body, elapsed, reaction, checked("deform"));
    body.py = BLOB_RADIUS * (MASCOT_DROP.ry - MASCOT_DROP.lift) * size * body.squash;
  }
  const smooth = value("surface") === "smooth";
  gpu.update(smooth ? [] : bodies, []);
  skins.update(smooth ? bodies : []);
  const phase = new FaceController(doc.objects[0]!.id).phase;
  const eye = value("eyes");
  const playing = eye === "play" || eye === "blink";
  const time =
    reaction === "rest"
      ? eye === "closed"
        ? 4.48 - phase
        : eye === "half"
          ? 4.4175 - phase
          : playing
            ? ((4.3 + elapsed * (eye === "blink" ? 1 : 0.15)) % 4.7) - phase
            : 1
      : 0.4 + elapsed;
  const lid = blinkWeight(time, phase);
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
  const situation = faces.report()[0]?.situation ?? "rest";
  output.value = JSON.stringify({
    surface: value("surface"),
    count: bodies.length,
    bubbles: bubbles.liveCount(),
    eye,
    reaction,
    situation,
    elapsed: Number(elapsed.toFixed(3)),
    lid: Number(lid.toFixed(3)),
    median: stats.medianMs,
    p95: stats.p95Ms,
    samples: frames.length,
    buffers: gpu.metrics.allocatedBufferBytes + skins.allocatedBufferBytes,
    skinBytes: skins.allocatedBufferBytes,
  });
});
window.addEventListener(
  "pagehide",
  () => {
    renderer.setAnimationLoop(null);
    faces.dispose();
    bubbles.dispose();
    skins.dispose();
    gpu.dispose();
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
