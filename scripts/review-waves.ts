import { startGame } from "../src/runtime.ts";
import { sceneForUI } from "../src/ui/fixtures.ts";
import { WAVE_MODES, type WaveMode } from "../src/physics/wave-machine.ts";

// Same production runtime, controlled initial composition for repeatable camera/performance reviews.
const query = new URLSearchParams(location.search),
  scene = sceneForUI("pool")!;
const mode = query.get("mode") ?? "swell";
if (!WAVE_MODES.includes(mode as WaveMode)) throw new Error("Mode inconnu");
scene.waveMachine = { mode: mode as WaveMode };
scene.camera = {
  position: query.get("view") === "quarter" ? [0.43, 0.45, 0.65] : [0, 0.45, 0.76],
  target: [0, 0.065, 0],
};
scene.quality = query.get("quality") === "eco" ? "eco" : "high";
if (query.get("bodies") === "8")
  scene.objects = Array.from({ length: 8 }, (_, i) => ({
    ...structuredClone(scene.objects[i % 3]!),
    id: `wave-body-${i}`,
    position: [((i % 4) - 1.5) * 0.115, 0.1, (Math.floor(i / 4) - 0.5) * 0.15],
    geometry: { ...scene.defaults.geometry, size: 0.8 },
  }));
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
