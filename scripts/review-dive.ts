import * as THREE from "three/webgpu";
import { startGame } from "../src/runtime.ts";
import { sceneForUI } from "../src/ui/fixtures.ts";
import { JellyWorld } from "../src/physics/world.ts";
import { FreeBubbles } from "../src/graphics/free-bubbles.ts";
import type { FreeBubbleSnapshot } from "../src/physics/free-bubbles.ts";

const scene = sceneForUI(new URLSearchParams(location.search).has("resource") ? "pool" : "bath")!;
scene.objects[0]!.position[1] = 0.24; // A controlled starting drop, using the unchanged production water physics.
scene.camera = { position: [0.05, 0.2, 0.35], target: [-0.02, 0.065, 0.04] };
const runs: { tick: number; bubbles: FreeBubbleSnapshot; pose: number[]; energy: number }[][] = [];
Object.assign(window, { diveRuns: runs });
let previousBody: object | undefined,
  tick = 0;
const step = JellyWorld.prototype.step;
JellyWorld.prototype.step = function (...args) {
  step.apply(this, args);
  const body = this.bodies.find((b) => b.mascot);
  if (!runs.length || body !== previousBody) {
    runs.push([]);
    previousBody = body;
    tick = 0;
  }
  if (body)
    runs.at(-1)!.push({
      tick: ++tick,
      bubbles: this.freeBubbles.snapshot(),
      pose: [body.px, body.py, body.pz],
      energy: this.water?.energy() ?? 0,
    });
};
const update = FreeBubbles.prototype.update;
FreeBubbles.prototype.update = function (...args) {
  update.apply(this, args);
  Object.assign(window, { freeProbe: { count: this.liveCount(), states: structuredClone(args[0]) } });
};
const render = THREE.WebGPURenderer.prototype.render;
THREE.WebGPURenderer.prototype.render = function (...args) {
  const result = render.apply(this, args),
    memory = this.info.memory as unknown as Record<string, number>;
  Object.assign(window, {
    gpuMemory: Object.fromEntries(
      ["geometries", "textures", "uniformBuffers", "storageAttributes", "indirectStorageAttributes"].map((k) => [
        k,
        memory[k] ?? null,
      ]),
    ),
  });
  return result;
};
const status = document.querySelector<HTMLElement>("#status")!;
await startGame(
  document.querySelector("#viewport")!,
  document.querySelector("#chrome")!,
  (text) => {
    status.textContent = text;
  },
  (error) => {
    status.hidden = false;
    status.textContent = error.message;
  },
  scene,
);
status.hidden = true;
