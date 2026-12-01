import { startGame } from "../src/runtime.ts";
import { sceneForUI } from "../src/ui/fixtures.ts";
import { MoodTracker } from "../src/graphics/mascot-mood.ts";
import { SalonContactShadows } from "../src/graphics/contact-shadows.ts";
import type { FloorKind } from "../src/app/types.ts";

const query = new URLSearchParams(location.search),
  floor = query.get("floor") ?? "wood",
  phase = query.get("phase");
const scene = sceneForUI(floor === "pool" ? "pool" : "mascot")!;
scene.floor = floor as FloorKind;
scene.camera = { position: [0.055, 0.15, 0.29], target: [0, 0.023, 0] };
if (phase !== null) {
  // Staged phase only: both skin and light consume the same production BreathStyle.
  const breath = MoodTracker.prototype.breath;
  MoodTracker.prototype.breath = function (id) {
    const style = breath.call(this, id);
    return style && { ...style, cycle: Number(phase) / 3.4 + ((id * 0.618) % 1) };
  };
}
if (query.get("crowd") === "8") {
  scene.waveMachine = { mode: "storm" };
  scene.camera = { position: [0, 0.45, 0.76], target: [0, 0.065, 0] };
  scene.objects = Array.from({ length: 8 }, (_, i) => ({
    ...structuredClone(scene.objects[0]!),
    id: `ground-${i}`,
    position: [((i % 4) - 1.5) * 0.115, 0.1, (Math.floor(i / 4) - 0.5) * 0.15],
    geometry: { ...scene.defaults.geometry, size: 0.8 },
  }));
}
const update = SalonContactShadows.prototype.update;
SalonContactShadows.prototype.update = function (...args) {
  update.apply(this, args);
  Object.assign(window, {
    groundProbe: {
      lights: args[0].filter((b) => b.mascot).map((b) => args[3]?.(b)),
      matrices: Array.from(this.mesh.instanceMatrix.array).slice(0, this.mesh.count * 16),
      strength: Array.from(this.mesh.geometry.getAttribute("contactStrength").array).slice(0, this.mesh.count),
      tint: Array.from(this.mesh.geometry.getAttribute("contactTint").array).slice(0, this.mesh.count * 3),
    },
  });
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
