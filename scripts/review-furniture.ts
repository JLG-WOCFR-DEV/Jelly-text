import "../src/style.css";
import { Vector3 } from "three/webgpu";
import { PlayInput } from "../src/input.ts";
import { JellyWorld } from "../src/physics/world.ts";
import { createDefaultDocument } from "../src/app/scene.ts";
import { startGame } from "../src/runtime.ts";
declare global {
  interface Window {
    furnitureCenter: number[];
    furnitureTrace: number[][];
  }
}
window.furnitureTrace = [];
const step = JellyWorld.prototype.step;
JellyWorld.prototype.step = function (...args) {
  const result = step.apply(this, args);
  const body = this.bodies.find((b) => b.mascot);
  if (body)
    window.furnitureTrace.push([
      window.furnitureTrace.length / 240,
      body.px,
      body.py,
      body.pz,
      this.grounded(body) ? 1 : 0,
      body.climbing ? 1 : 0,
    ]);
  return result;
};
const update = PlayInput.prototype.update;
PlayInput.prototype.update = function () {
  const result = update.call(this),
    canvas = document.querySelector<HTMLCanvasElement>("canvas[data-engine]"),
    pose = canvas?.dataset.mascot?.split(",").map(Number),
    rect = canvas?.getBoundingClientRect();
  if (pose && rect) {
    const p = new Vector3(pose[0], pose[1], pose[2]).project(this.controls.object);
    window.furnitureCenter = [rect.left + ((p.x + 1) * rect.width) / 2, rect.top + ((1 - p.y) * rect.height) / 2];
  }
  return result;
};
const table = new URLSearchParams(location.search).get("case") === "table";
const scene = createDefaultDocument(),
  body = scene.objects[0]!;
body.mascot = true;
body.parameters.adhesion = 0;
body.position = [table ? 0.26 : -0.125, 0.028, -0.145];
scene.name = table ? "Saut sur la table" : "Sauts sur le canapé";
scene.quality = "balanced";
scene.camera = { position: [body.position[0], 0.24, 0.5], target: [body.position[0], 0.055, -0.26] };
const status = document.querySelector<HTMLElement>("#status")!;
await startGame(
  document.querySelector<HTMLElement>("#viewport")!,
  document.querySelector<HTMLElement>("#chrome")!,
  (message) => {
    status.hidden = !message;
    status.textContent = message;
  },
  (error) => {
    status.hidden = false;
    status.textContent = error.message;
  },
  scene,
);
