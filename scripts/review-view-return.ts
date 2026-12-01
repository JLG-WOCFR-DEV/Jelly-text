import "../src/style.css";
import { PlayInput } from "../src/input.ts";
import { createDefaultDocument } from "../src/app/scene.ts";
import { startGame } from "../src/runtime.ts";
import { Vector3 } from "three/webgpu";
declare global {
  interface Window {
    viewProbe: { position: number[]; target: number[]; distance: number; center: number[] } | undefined;
  }
}
const update = PlayInput.prototype.update;
PlayInput.prototype.update = function () {
  const result = update.call(this);
  const camera = this.controls.object,
    canvas = document.querySelector<HTMLCanvasElement>("canvas[data-engine]"),
    rect = canvas?.getBoundingClientRect(),
    pose = canvas?.dataset.mascot?.split(",").map(Number),
    point = pose ? new Vector3(pose[0], pose[1], pose[2]).project(camera) : null;
  window.viewProbe = {
    position: camera.position.toArray(),
    target: this.controls.target.toArray(),
    distance: camera.position.distanceTo(this.controls.target),
    center:
      point && rect ? [rect.left + ((point.x + 1) * rect.width) / 2, rect.top + ((1 - point.y) * rect.height) / 2] : [],
  };
  return result;
};
const scene = createDefaultDocument();
scene.objects[0]!.mascot = true;
scene.objects[0]!.position = [0, 0.08, 0];
const status = document.querySelector<HTMLElement>("#status")!;
await startGame(
  document.querySelector<HTMLElement>("#viewport")!,
  document.querySelector<HTMLElement>("#chrome")!,
  (message) => {
    status.textContent = message;
    status.hidden = !message;
  },
  (error) => {
    status.textContent = error.message;
    status.hidden = false;
  },
  scene,
);
