import * as THREE from "three/webgpu";
import { createRenderer } from "./graphics/renderer.ts";
import { createEnvironment } from "./graphics/environment.ts";
import { createTable } from "./graphics/table.ts";
import { createJellyMaterial } from "./graphics/jelly-material.ts";
import { createComposite } from "./graphics/composite.ts";
import { CausticField } from "./graphics/caustics.ts";
import { JellySurface } from "./sdf/mesher.ts";
import { JellyWorld, type GrabState } from "./physics/world.ts";
import { FixedStepper } from "./physics/fixed-step.ts";
import { PlayInput } from "./input.ts";
import { mountChrome } from "./ui/chrome.ts";
import type { FlavorName } from "./flavors.ts";
import { normalizeChar } from "./sdf/glyphs.ts";

export async function startGame(
  viewport: HTMLElement,
  chromeRoot: HTMLElement,
  onStage: (message: string) => void,
  onFatal: (error: Error) => void,
): Promise<() => void> {
  onStage("Initialisation WebGPU…");
  const { renderer, camera, dispose: disposeRenderer } = await createRenderer(viewport, onFatal);

  onStage("Éclairage du plateau…");
  const scene = new THREE.Scene();
  const env = createEnvironment(renderer, scene);
  const caustics = new CausticField();
  const table = createTable(caustics.texture);
  scene.add(table.mesh);

  const jellyMaterial = createJellyMaterial();
  const surface = new JellySurface(jellyMaterial);
  surface.mesh.layers.enable(0);
  surface.mesh.layers.enable(1);
  scene.add(surface.mesh);
  await surface.attachRenderer(renderer);

  const composite = createComposite(renderer, scene, camera);
  const world = new JellyWorld();
  const stepper = new FixedStepper();
  const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const reduced = (): boolean => reducedQuery.matches;

  world.reset(reduced());
  surface.update(world.samples(), world.tethers());

  const chrome = mountChrome(chromeRoot);
  const input = new PlayInput(camera, renderer.domElement);
  input.setFieldSource(
    () => world.samples(),
    () => world.tethers(),
  );

  const applyGrabStart = (id: number, x: number, y: number, z: number): void => {
    world.beginGrab(id, x, y, z);
  };
  input.onGrabBegin = applyGrabStart;
  input.onGrabEnd = () => {
    world.endGrab(input.grab);
  };
  input.typed = (char) => {
    world.spawn(char, chrome.getFlavor(), reduced());
  };
  input.slurp = () => {
    world.slurpLast();
  };
  input.reset = () => {
    world.reset(reduced());
    stepper.reset();
    input.resetView();
  };
  chrome.onFlavor((name: FlavorName) => {
    world.recolorGrabbed(name, input.grab);
  });
  chrome.onReset(() => {
    world.reset(reduced());
    stepper.reset();
    input.resetView();
  });
  chrome.onType((raw) => {
    const char = normalizeChar(raw);
    if (char) {
      world.spawn(char, chrome.getFlavor(), reduced());
    }
  });
  chrome.onSlurp(() => {
    world.slurpLast();
  });

  onStage("Compilation du matériau…");
  await renderer.compileAsync(scene, camera);

  let last = performance.now();
  let running = true;
  let hidden = document.hidden;

  const onVisibility = (): void => {
    hidden = document.hidden;
    if (hidden) {
      stepper.reset();
    } else {
      last = performance.now();
    }
  };
  document.addEventListener("visibilitychange", onVisibility);

  const frame = (now: number): void => {
    if (!running) {
      return;
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!hidden) {
      stepper.advance(dt, () => {
        world.step(input.grab as GrabState | null, reduced());
      });
      surface.update(world.samples(), world.tethers());
      chrome.setBodyCount(world.bodies.length);
      renderer.domElement.dataset.mesher = surface.source;
      renderer.domElement.dataset.grabbing = input.grab ? "1" : "0";
      const focus = world.centroid();
      input.follow(focus.x, focus.y, focus.z);
      caustics.render(renderer, scene, surface.mesh);
      input.update();
      composite.render();
    }
  };
  renderer.setAnimationLoop(frame);
  chrome.focusCapture();
  onStage("");

  return () => {
    running = false;
    renderer.setAnimationLoop(null);
    document.removeEventListener("visibilitychange", onVisibility);
    input.dispose();
    surface.dispose();
    table.dispose();
    caustics.dispose();
    composite.dispose();
    env.dispose();
    jellyMaterial.dispose();
    disposeRenderer();
  };
}
