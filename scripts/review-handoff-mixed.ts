// Development fixture for mixed mascot/letter capacity. Not a production entry.
import * as THREE from "three/webgpu";
import { createRenderer } from "../src/graphics/renderer.ts";
import { createEnvironment } from "../src/graphics/environment.ts";
import { createJellyMaterial } from "../src/graphics/jelly-material.ts";
import { createComposite } from "../src/graphics/composite.ts";
import { EngineHost } from "../src/engines/host.ts";
import { MascotFaces } from "../src/graphics/mascot.ts";
import { MascotBubbles } from "../src/graphics/bubbles.ts";
import { createDefaultDocument } from "../src/app/scene.ts";
import { QUALITY_PROFILES } from "../src/services/quality.ts";
import { inspectSurface } from "./inspect-surface.ts";
import type { SceneDocument, SceneObject } from "../src/app/types.ts";
import type { FlavorName } from "../src/flavors.ts";
import type { Tether } from "../src/sdf/field.ts";

const status = document.querySelector<HTMLOutputElement>("#status")!;
const result = document.querySelector<HTMLElement>("#result")!;
const handle = await createRenderer(document.querySelector<HTMLElement>("#stage")!, (error) => {
  status.value = error.message;
});
const { renderer, camera } = handle;
handle.suspendResize(true);
renderer.setPixelRatio(1);
renderer.setSize(960, 540, false);
camera.aspect = 960 / 540;
camera.position.set(0, 0.28, 0.62);
camera.lookAt(0, 0.04, 0);
camera.updateProjectionMatrix();
const scene = new THREE.Scene();
createEnvironment(renderer, scene);
const material = createJellyMaterial();
const host = new EngineHost(renderer, scene, material, () => false);
const faces = new MascotFaces();
const bubbles = new MascotBubbles();
scene.add(faces.group, bubbles.group);
const composite = createComposite(renderer, scene, camera);
const settings = QUALITY_PROFILES.high;
let doc = createDefaultDocument();
const report: Record<string, unknown>[] = [];

function blank(name: string): SceneDocument {
  const next = createDefaultDocument();
  next.name = name;
  next.quality = "high";
  next.fusionMode = "contact";
  next.objects = [];
  next.text = "";
  return next;
}
function actor(
  id: string,
  char: string,
  position: [number, number, number],
  size: number,
  flavor: FlavorName,
  mascot = false,
): SceneObject {
  return {
    id,
    char,
    flavor,
    recipeId: "jelly",
    position,
    ...(mascot ? { mascot: true as const } : {}),
    geometry: { ...doc.defaults.geometry, size },
    parameters: { ...doc.defaults.parameters },
  };
}
function place(id: string, x: number, y: number, z: number): void {
  const physical = host.physicalId(id);
  const body = host.hybrid?.world.bodies.find((item) => item.id === physical);
  if (!body) return;
  body.px = x;
  body.py = y;
  body.pz = z;
  body.vx = body.vy = body.vz = 0;
  body.asleep = false;
}
async function load(next: SceneDocument): Promise<void> {
  if (!host.hybrid) await host.prepare(next);
  else host.hybrid.load(next);
  doc = next;
}
function render(): void {
  const bodies = host.samples();
  faces.update(doc, bodies, (id) => host.physicalId(id), 1.2, false, { camera });
  bubbles.update(doc, bodies, (id) => host.physicalId(id), false, settings);
  composite.render();
}
async function hold(name: string, refresh = true): Promise<void> {
  if (refresh) host.refresh();
  render();
  status.value = name;
  const view = window as unknown as { __phase: string | null; __go: boolean };
  view.__phase = name;
  await new Promise<void>((resolve) => {
    const timer = setInterval(() => {
      if (!view.__go) return;
      view.__go = false;
      view.__phase = null;
      clearInterval(timer);
      resolve();
    }, 30);
  });
}
function snapshot(name: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  render();
  const metrics = host.metrics() as {
    bricks?: number;
    vertices?: number | null;
    overflow?: boolean;
    refinementLimited?: boolean;
    allocatedBufferBytes?: number;
    error?: string | null;
  } | null;
  const row = {
    name,
    solver: "production",
    bodies: host.hybrid?.world.bodies.length ?? 0,
    skins: host.mesh?.children.length ?? 0,
    bricks: metrics?.bricks ?? null,
    vertices: metrics?.vertices ?? null,
    overflow: metrics?.overflow ?? null,
    refinementLimited: metrics?.refinementLimited ?? null,
    buffers: metrics?.allocatedBufferBytes ?? null,
    bubbles: bubbles.liveCount(),
    error: metrics?.error ?? null,
    ...extra,
  };
  report.push(row);
  return row;
}
async function settle(frames: number): Promise<void> {
  for (let frame = 0; frame < frames; frame++) {
    host.hybrid?.stepInteractive(1 / 60, null);
    if (frame % 5 === 0) host.refresh();
  }
  host.refresh();
}
async function gpuSample(): Promise<unknown> {
  let sample: unknown = null;
  host.hybrid?.surface.beginTiming(performance.now(), (value) => {
    sample = value.gpuMs;
  });
  host.refresh();
  await host.hybrid?.surface.flushTimings();
  return sample;
}

async function pair(name: string, letter: string, gap: number, frames: number): Promise<void> {
  const next = blank(name);
  next.objects = [
    actor("mascot", "blob", [-gap / 2, 0.04, 0], 1, "blueberry", true),
    actor("letter", letter, [gap / 2, 0.08, 0], 1, "strawberry"),
  ];
  await load(next);
  await settle(frames);
  await hold(name);
  const row = snapshot(name);
  if (name.endsWith("contact")) {
    try {
      row.inspection = await inspectSurface(renderer, host.hybrid!.surface.geometry, host.samples(), host.tethers());
    } catch (error) {
      row.inspection = `ÉCHEC : ${error}`;
    }
    row.gpuMs = await gpuSample();
  }
}

const view = window as unknown as { __phase: string | null; __go: boolean; __report: unknown };
view.__phase = null;
view.__go = false;

async function measureContact(letter: string, frames: number): Promise<Record<string, unknown>> {
  const name = `mascot-${letter}-contact`;
  const next = blank(name);
  next.objects = [
    actor("mascot", "blob", [-0.035, 0.04, 0], 1, "blueberry", true),
    actor("letter", letter, [0.035, 0.08, 0], 1, "strawberry"),
  ];
  await load(next);
  await settle(frames);
  host.refresh();
  const bodies = host.samples();
  const tethers = host.tethers();
  const geometry = host.hybrid!.surface.geometry;
  const withoutTethers = await inspectSurface(renderer, geometry, bodies);
  const withTethers = await inspectSurface(renderer, geometry, bodies, tethers);
  return {
    name,
    frames,
    gap: 0.07,
    solver: "production",
    tetherCount: tethers.length,
    tethers: tethers.map((tether) => ({ a: tether.a, b: tether.b, radius: tether.radius })),
    skins: host.mesh?.children.length ?? 0,
    bricks: (host.metrics() as { bricks?: number } | null)?.bricks ?? null,
    withoutTethers,
    withTethers,
  };
}

if (new URLSearchParams(location.search).has("contacts")) {
  try {
    const rows = [];
    for (const [letter, frames] of [
      ["B", 40],
      ["O", 30],
      ["8", 30],
    ] as const)
      rows.push(await measureContact(letter, frames));
    status.value = "Terminé";
    const payload = {
      diagnostic:
        "Same settled pose. withoutTethers reproduces the old inspectSurface call. withTethers passes host.tethers().",
      rows,
    };
    view.__report = payload;
    result.textContent = JSON.stringify(payload, null, 2);
  } catch (error) {
    status.value = `ÉCHEC : ${error}`;
    view.__report = { error: String(error) };
    result.textContent = JSON.stringify(view.__report, null, 2);
  }
} else
  try {
    await pair("mascot-B-far", "B", 0.34, 20);
    await pair("mascot-B-contact", "B", 0.07, 40);
    place("mascot", -0.2, 0.04, 0);
    place("letter", 0.2, 0.08, 0);
    await settle(30);
    await hold("mascot-B-apart");
    snapshot("mascot-B-apart");
    await pair("mascot-O-contact", "O", 0.07, 30);
    await pair("mascot-8-contact", "8", 0.07, 30);

    for (const size of [0.5, 1, 2] as const) {
      const next = blank(`sizes-${size}`);
      next.objects = [
        actor("a", "blob", [-0.04 * size, 0.04 * size, 0], size, "blueberry", true),
        actor("b", "blob", [0.04 * size, 0.04 * size, 0], size, "strawberry", true),
      ];
      await load(next);
      await settle(24);
      if (size === 1 || size === 2) await hold(`sizes-${size}-contact`);
      const row = snapshot(`sizes-${size}-contact`, { size, trajectory: "solver" });
      row.gpuMs = await gpuSample();
      place("a", -0.22 * size, 0.05 * size, 0);
      place("b", 0.22 * size, 0.05 * size, 0);
      await settle(24);
      snapshot(`sizes-${size}-apart`, { size });
    }

    const pairs = blank("four-pairs");
    pairs.objects = Array.from({ length: 8 }, (_, index) =>
      actor(
        `p-${index}`,
        "blob",
        [
          (Math.floor((index % 4) / 2) - 0.5) * 0.23 + ((index % 2) - 0.5) * 0.06,
          0.04,
          Math.floor(index / 4) * 0.16 - 0.08,
        ],
        1,
        index % 2 ? "strawberry" : "blueberry",
        true,
      ),
    );
    await load(pairs);
    await settle(20);
    await hold("four-pairs");
    snapshot("four-pairs");

    const mixed = blank("eight-plus-jelly");
    mixed.text = "JELLY";
    mixed.objects = [
      ...["J", "E", "L", "L", "Y"].map((char, index) =>
        actor(`letter-${index}`, char, [(index - 2) * 0.075, 0.1, 0], 1, "lime"),
      ),
      ...Array.from({ length: 8 }, (_, index) =>
        actor(
          `m-${index}`,
          "blob",
          [((index % 4) - 1.5) * 0.16, 0.04, 0.28 + Math.floor(index / 4) * 0.16],
          1,
          "blueberry",
          true,
        ),
      ),
    ];
    await load(mixed);
    await settle(16);
    await hold("eight-plus-jelly");
    snapshot("eight-plus-jelly");

    const bridgeDoc = blank("synthetic-bridge");
    bridgeDoc.objects = [actor("mascot", "blob", [0, 0.04, 0], 1, "blueberry", true)];
    await load(bridgeDoc);
    const mascotId = host.physicalId("mascot")!;
    const crossing: Tether = {
      a: 90,
      b: 91,
      ax: -0.16,
      ay: 0.04,
      az: 0,
      bx: 0.16,
      by: 0.04,
      bz: 0,
      radius: 0.004,
      flavorA: "lime",
      flavorB: "strawberry",
    };
    host.hybrid!.surface.update(host.samples(), [crossing]);
    await hold("synthetic-bridge-cross", false);
    snapshot("synthetic-bridge-cross", {
      trajectory: "synthetic-tether",
      tetherCrossesMascot: true,
      mascotInUnion: (host.mesh?.children.length ?? 1) === 0,
    });
    host.hybrid!.surface.update(host.samples(), []);
    await hold("synthetic-bridge-clear", false);
    snapshot("synthetic-bridge-clear", { trajectory: "synthetic-tether", skins: host.mesh?.children.length ?? null });
    void mascotId;

    const heavy = blank("size2-pair");
    heavy.objects = [
      actor("a", "blob", [-0.08, 0.08, 0], 2, "blueberry", true),
      actor("b", "blob", [0.08, 0.08, 0], 2, "strawberry", true),
    ];
    await load(heavy);
    await settle(12);
    await hold("size2-pair");
    snapshot("size2-pair", { size: 2 });

    const tooBig = blank("size2-four");
    tooBig.objects = Array.from({ length: 4 }, (_, index) =>
      actor(
        `big-${index}`,
        "blob",
        [((index % 2) - 0.5) * 0.12, 0.08, (Math.floor(index / 2) - 0.5) * 0.12],
        2,
        "blueberry",
        true,
      ),
    );
    await load(tooBig);
    await settle(8);
    await hold("size2-four");
    snapshot("size2-four", { size: 2, note: "near the 384-brick ceiling" });

    async function attempt(name: string, next: SceneDocument, note: string): Promise<void> {
      try {
        await load(next);
        await settle(6);
        await hold(name);
        snapshot(name, { size: 2, note });
      } catch (error) {
        report.push({ name, note, threw: String(error) });
        host.dispose();
        const recovered = blank(`${name}-recovered`);
        recovered.objects = [actor("mascot", "blob", [0, 0.04, 0], 1, "blueberry", true)];
        await host.prepare(recovered);
        doc = recovered;
        await hold(`${name}-recovered`);
        snapshot(`${name}-recovered`, { threw: String(error) });
      }
    }
    const overload = blank("size2-five-cluster");
    overload.objects = Array.from({ length: 5 }, (_, index) =>
      actor(
        `over-${index}`,
        "blob",
        [((index % 3) - 1) * 0.1, 0.08, (Math.floor(index / 3) - 0.5) * 0.1],
        2,
        "blueberry",
        true,
      ),
    );
    await attempt("size2-five-cluster", overload, "fixed cluster, not a search loop");
    const letters = blank("letters-size2");
    letters.objects = [..."JELLYBOY"].map((char, index) =>
      actor(`L-${index}`, char, [(index - 3) * 0.2, 0.12, 0], 2, "strawberry"),
    );
    await attempt("letters-size2", letters, "fixed letter row, not a search loop");

    const empty = blank("empty");
    await load(empty);
    host.refresh();
    snapshot("empty-after-separation");
    status.value = "Terminé";
    view.__report = report;
    result.textContent = JSON.stringify(report, null, 2);
  } catch (error) {
    status.value = `ÉCHEC : ${error}`;
    view.__report = { error: String(error), report };
    result.textContent = JSON.stringify(view.__report, null, 2);
  }
