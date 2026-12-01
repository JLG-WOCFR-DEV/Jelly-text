import { startGame } from "../src/runtime.ts";
import { sceneForUI } from "../src/ui/fixtures.ts";
import { createDefaultDocument, clone } from "../src/app/index.ts";
import { HybridEngine } from "../src/engines/hybrid.ts";
import { PHYS } from "../src/constants.ts";
import { ReplayClock } from "../src/services/recording.ts";

const advance = ReplayClock.prototype.advanceTo;
ReplayClock.prototype.advanceTo = async function (...args) {
  await advance.apply(this, args);
  Object.assign(window, { replayProbe: { target: args[0], elapsed: this.elapsedMs, complete: this.complete } });
};

// Read-only trajectory probe for the real runtime's two UI-triggered replays.
const traces: number[][][] = [];
Object.assign(window, { climbTraces: traces });
const step = HybridEngine.prototype.step;
let previousBody: object | undefined,
  elapsed = 0;
HybridEngine.prototype.step = function (...args) {
  const result = step.apply(this, args),
    body = this.world.bodies[0]!;
  if (!traces.length || body !== previousBody) {
    traces.push([]);
    previousBody = body;
    elapsed = 0;
  }
  elapsed += result * PHYS.step;
  if (body && result)
    traces.at(-1)!.push([elapsed, body.px, body.py, body.pz, body.control?.running ? 1 : 0, body.control?.x ?? 0]);
  return result;
};

// Controlled starting positions only. Every gesture uses the production runtime.
const kind = new URLSearchParams(location.search).get("case") ?? "block";
const scene = kind === "squeeze" ? sceneForUI("squeeze")! : createDefaultDocument();
scene.name = `Recette escalade · ${kind}`;
scene.quality = "high";
scene.fusionMode = "off";
scene.camera = { position: [0, 0.22, 0.42], target: [0, 0.08, -0.05] };
if (kind !== "squeeze") {
  scene.text = "";
  scene.objects = [
    {
      id: "hero",
      char: "blob",
      mascot: true,
      flavor: "blueberry",
      recipeId: "jelly",
      position: [0, 0.035, 0],
      geometry: clone(scene.defaults.geometry),
      parameters: clone(scene.defaults.parameters),
    },
  ];
  scene.floor = kind === "salon" ? "salon" : kind === "water" ? "pool" : "wood";
  if (kind === "salon") {
    scene.objects[0]!.position = [0.55, 0.035, -0.35];
    scene.camera = { position: [0.55, 0.37, 0.32], target: [0.55, 0.12, -0.38] };
  } else {
    scene.objects.push({
      id: "obstacle",
      char: "blob",
      prop: kind === "ramp" ? "ramp" : kind === "post" ? "post" : "block",
      flavor: "blueberry",
      recipeId: "jelly",
      position: [0, kind === "post" ? 0.06 : 0.032, -0.08],
      geometry: clone(scene.defaults.geometry),
      parameters: clone(scene.defaults.parameters),
    });
    if (kind === "block") scene.objects[1]!.geometry.size = 2;
  }
  if (kind === "dry") scene.objects[0]!.parameters.adhesion = 0.05;
  if (kind === "water") scene.objects[0]!.position[1] = 0.065;
}
const status = document.querySelector<HTMLElement>("#status")!;
try {
  await startGame(
    document.querySelector("#viewport")!,
    document.querySelector("#chrome")!,
    (message) => {
      status.textContent = message;
    },
    (error) => {
      status.hidden = false;
      status.textContent = error.message;
    },
    scene,
  );
  status.hidden = true;
} catch (error) {
  status.textContent = String(error);
  throw error;
}
