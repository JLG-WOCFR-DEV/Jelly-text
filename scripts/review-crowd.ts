// Developer-only repeatable load test; production components, no synthetic skin motion.
import * as THREE from "three/webgpu";
import { createRenderer } from "../src/graphics/renderer.ts";
import { createEnvironment } from "../src/graphics/environment.ts";
import { createJellyMaterial } from "../src/graphics/jelly-material.ts";
import { createComposite } from "../src/graphics/composite.ts";
import { createTable } from "../src/graphics/table.ts";
import { loadFloorTextures } from "../src/graphics/floor-textures.ts";
import { FLOOR_TEXTURE_URLS } from "../src/graphics/floor-assets.ts";
import { CausticField } from "../src/graphics/caustics.ts";
import { SceneLighting } from "../src/graphics/lighting.ts";
import { EngineHost } from "../src/engines/host.ts";
import { MascotFaces } from "../src/graphics/mascot.ts";
import { MascotBubbles } from "../src/graphics/bubbles.ts";
import { sceneForUI } from "../src/ui/fixtures.ts";
import { QUALITY_PROFILES, renderPixelRatio, type QualityMode } from "../src/services/quality.ts";
import { distribution } from "../src/diagnostics/metrics.ts";

const status = document.querySelector<HTMLOutputElement>("#status")!;
const result = document.querySelector<HTMLElement>("#result")!;
const run = document.querySelector<HTMLButtonElement>("#run")!;
const value = (id: string) => document.querySelector<HTMLSelectElement>(`#${id}`)!.value;
const handle = await createRenderer(document.querySelector<HTMLElement>("#stage")!, (error) => {
  status.value = error.message;
});
const { renderer, camera } = handle;
handle.suspendResize(true);
const scene = new THREE.Scene();
const environment = createEnvironment(renderer, scene);
const floorTextures = await loadFloorTextures(FLOOR_TEXTURE_URLS);
const caustics = new CausticField(),
  table = createTable(caustics, floorTextures),
  lighting = new SceneLighting(scene, caustics);
scene.add(table.mesh);
table.setKind("wood");
const material = createJellyMaterial(),
  host = new EngineHost(renderer, scene, material, () => false);
const faces = new MascotFaces(),
  bubbles = new MascotBubbles();
scene.add(faces.group, bubbles.group);
const composite = createComposite(renderer, scene, camera);
const device = (renderer.backend as unknown as { device: GPUDevice }).device;
const stages = ["physics", "surface", "faces", "bubbles", "caustics", "composition", "total"] as const;
type Stage = (typeof stages)[number];
type Sample = {
  frame: number;
  active: number;
  changed: boolean;
  cpu: Record<Stage, number>;
  discarded: number;
  bricks: number;
};
let samples: Sample[] = [],
  doc = sceneForUI("mascots")!;
let settings = QUALITY_PROFILES.high,
  motion = "bounce",
  elapsed = 0,
  simTime = 0,
  previous = 0,
  active = false,
  disposed = false;
let bounces = 0,
  maxBricks = 0,
  overflow = false;
const landedAt = new Map<number, number>();
function paint(cpu: Record<Stage, number>): boolean {
  const measure = (stage: Stage, work: () => void) => {
    const start = performance.now();
    work();
    cpu[stage] = performance.now() - start;
  };
  let changed = false;
  measure("surface", () => {
    changed = host.refresh();
  });
  const bodies = host.samples();
  measure("faces", () => faces.update(doc, bodies, (id) => host.physicalId(id), simTime, false, { camera }));
  measure("bubbles", () => bubbles.update(doc, bodies, (id) => host.physicalId(id), false, settings));
  if (changed) {
    caustics.updateBounds(host.bounds());
    lighting.invalidateShadow();
  }
  measure("caustics", () => {
    if (host.mesh) caustics.render(renderer, scene, host.mesh);
  });
  measure("composition", () => composite.render());
  return changed;
}
function finish(): void {
  active = false;
  run.disabled = false;
  const cpu = Object.fromEntries(stages.map((stage) => [stage, distribution(samples.map((s) => s.cpu[stage]))]));
  const activeCounts = distribution(samples.map((s) => s.active));
  const size = renderer.getSize(new THREE.Vector2());
  result.textContent = JSON.stringify(
    {
      count: doc.objects.length,
      quality: doc.quality,
      causticSize: settings.causticSize,
      motion,
      viewport: { width: size.x, height: size.y, dpr: renderer.getPixelRatio() },
      adapter: Object.fromEntries(
        ["vendor", "architecture", "device", "description"].map((key) => [
          key,
          (device as unknown as { adapterInfo?: Record<string, string> }).adapterInfo?.[key] ?? "",
        ]),
      ),
      warmupMs: 3000,
      measurementTargetMs: 15000,
      completed: elapsed >= 18000 && !overflow,
      measuredMs: samples.reduce((sum, s) => sum + s.frame, 0),
      elapsedMs: elapsed,
      bounces,
      frame: distribution(samples.map((s) => s.frame)),
      cpu,
      activeBodies: {
        samples: activeCounts.samples,
        median: activeCounts.medianMs,
        p95: activeCounts.p95Ms,
        max: activeCounts.maxMs,
      },
      surfaceUpdates: samples.filter((s) => s.changed).length,
      discardedSimulationMs: samples.reduce((sum, s) => sum + s.discarded, 0) * 1000,
      maxBricks,
      overflow,
      bubbles: bubbles.liveCount(),
      buffers: host.metrics()?.allocatedBufferBytes,
      resources: { ...renderer.info.memory },
    },
    null,
    2,
  );
  status.value = overflow ? "Terminé — dépassement de capacité" : "Terminé";
}
async function start(): Promise<void> {
  if (run.disabled) return;
  active = false;
  run.disabled = true;
  result.textContent = "";
  status.value = "Compilation et préparation…";
  try {
    doc = sceneForUI("mascots")!;
    doc.objects = doc.objects.slice(0, Number(value("count")));
    doc.quality = value("quality") as Exclude<QualityMode, "auto">;
    settings = QUALITY_PROFILES[doc.quality];
    motion = value("motion");
    if (motion === "pairs")
      doc.objects.forEach((o, i) => {
        o.position[0] = (Math.floor((i % 4) / 2) - 0.5) * 0.23 + ((i % 2) - 0.5) * 0.06;
      });
    renderer.setPixelRatio(renderPixelRatio(960, 540, Number(value("dpr")), settings.pixelBudget));
    renderer.setSize(960, 540, false);
    camera.aspect = 960 / 540;
    camera.position.set(0, 0.36, 0.62);
    camera.lookAt(0, 0.04, 0);
    camera.updateProjectionMatrix();
    caustics.setSize(settings.causticSize);
    lighting.apply(doc.light);
    await host.prepare(doc);
    host.refresh();
    caustics.updateBounds(host.bounds());
    simTime = 0;
    paint({} as Record<Stage, number>);
    await renderer.compileAsync(scene, camera);
    await device.queue.onSubmittedWorkDone();
    samples = [];
    landedAt.clear();
    bounces = maxBricks = 0;
    overflow = false;
    elapsed = previous = 0;
    active = true;
    status.value = "Préchauffage · 3 secondes";
  } catch (error) {
    run.disabled = false;
    status.value = `ÉCHEC : ${error}`;
  }
}
run.addEventListener("click", () => {
  void start();
});
document.querySelector("#stop")!.addEventListener("click", () => {
  if (active) finish();
});
renderer.setAnimationLoop((now: number) => {
  if (!active || disposed) return;
  if (document.hidden) {
    active = false;
    run.disabled = false;
    status.value = "Mesure interrompue : onglet masqué";
    return;
  }
  const frame = previous ? now - previous : 0;
  previous = now;
  elapsed += frame;
  const cpu = {} as Record<Stage, number>,
    startCpu = performance.now();
  try {
    const world = host.hybrid!.world;
    if (motion !== "rest")
      for (const body of world.bodies) {
        if (world.grounded(body) && body.vy <= 0.01 && simTime - (landedAt.get(body.id) ?? -1) > 0.3) {
          world.bounce([body.id]);
          landedAt.set(body.id, simTime);
          bounces++;
        }
      }
    const physicalStart = performance.now();
    const step = host.hybrid!.stepInteractive(Math.max(0, frame / 1000), null);
    cpu.physics = performance.now() - physicalStart;
    simTime += step.acceptedSeconds;
    const changed = paint(cpu);
    cpu.total = performance.now() - startCpu;
    host.sampleDiagnostics(now);
    const metrics = host.metrics();
    maxBricks = Math.max(maxBricks, metrics?.bricks ?? 0);
    overflow ||= !!metrics?.error;
    if (elapsed >= 3000 && frame > 0)
      samples.push({
        frame,
        cpu,
        changed,
        active: world.bodies.filter((b) => !b.asleep).length,
        discarded: step.discardedSeconds,
        bricks: metrics?.bricks ?? 0,
      });
    if (elapsed >= 18000 || overflow) finish();
    else
      status.value = `${elapsed < 3000 ? "Préchauffage" : "Mesure"} · ${(elapsed / 1000).toFixed(1)} s · ${bounces} rebonds`;
  } catch (error) {
    active = false;
    run.disabled = false;
    status.value = `ÉCHEC : ${error}`;
  }
});
status.value = "Prêt · 3 secondes de préchauffage puis 15 secondes mesurées";
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    disposed = true;
    renderer.setAnimationLoop(null);
    host.dispose();
    faces.dispose();
    bubbles.dispose();
    composite.dispose();
    lighting.dispose();
    table.dispose();
    caustics.dispose();
    material.dispose();
    environment.dispose();
    handle.dispose();
  });
