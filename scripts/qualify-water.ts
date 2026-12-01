import * as THREE from "three/webgpu";
import { HybridEngine, type HybridCheckpoint } from "../src/engines/hybrid.ts";
import { PHYS } from "../src/constants.ts";
import { sceneForUI } from "../src/ui/fixtures.ts";
import { BASIN, basinRadius } from "../src/physics/water.ts";
import { WATER_LIMIT } from "../src/physics/water-field.ts";
import { ReplayClock, type RecordedClip } from "../src/services/recording.ts";
import {
  createDocumentCommandReplay,
  MockJellyRuntime,
  type JellyRuntimeAdapter,
  type SceneDocument,
} from "../src/app/index.ts";

function assert(value: unknown, message: string): void {
  if (!value) throw new Error(message);
}
const material = new THREE.MeshBasicMaterial(),
  engine = new HybridEngine(material, () => false);
const initial = sceneForUI("pool")!;
const clip: RecordedClip<SceneDocument> = {
  format: "jelly-clip",
  version: 1,
  sampleHz: 60,
  durationMs: 10000,
  loop: false,
  scene: initial,
  events: [
    { atMs: 0, intent: { type: "command", command: { type: "setWaveMachine", mode: "swell" } } },
    { atMs: 2050, intent: { type: "command", command: { type: "setWaveMachine", mode: "storm" } } },
    { atMs: 6250, intent: { type: "command", command: { type: "setWaveMachine", mode: "off" } } },
    { atMs: 7500, intent: { type: "command", command: { type: "setWaveMachine", mode: "gentle" } } },
  ],
};
const mock = new MockJellyRuntime(initial);
const adapter: JellyRuntimeAdapter = {
  getCapabilities: (mode) => mock.getCapabilities(mode),
  captureCheckpoint: () => engine.capture(),
  restoreCheckpoint: (checkpoint) => engine.restore(checkpoint as HybridCheckpoint),
  applyDocument: (_command, next, previous) => engine.applyDocument(next, previous),
  perform: () => ({ ok: true }),
};
let exact = "";
const replayResults = [];
for (const hz of [60, 60, 30, 120]) {
  engine.load(initial);
  const replay = createDocumentCommandReplay(adapter, initial);
  const clock = new ReplayClock(clip, {
    apply: (intent) => replay.apply(intent as Extract<typeof intent, { type: "command" }>).then(() => {}),
    step: (seconds) => {
      engine.step(seconds, null);
    },
  });
  for (let frame = 1; frame <= 10 * hz; frame++) await clock.advanceTo((frame * 1000) / hz);
  const state = JSON.stringify(engine.world.snapshot());
  if (exact) assert(state === exact, `clip state differs at ${hz}Hz`);
  else exact = state;
  replayResults.push({ hz, ticks: engine.world.water!.ticks, positions: engine.positions() });
}
console.log(JSON.stringify({ kind: "wave-clip-qualification", duration: 10, exact: true, replayResults }));

const storm = structuredClone(initial);
storm.waveMachine = { mode: "storm" };
storm.objects = Array.from({ length: 8 }, (_, i) => ({
  ...structuredClone(initial.objects[i % 3]!),
  id: `storm-${i}`,
  position: [((i % 4) - 1.5) * 0.115, 0.1, (Math.floor(i / 4) - 0.5) * 0.15],
  geometry: { ...initial.defaults.geometry, size: 0.8 },
}));
engine.load(storm);
const energies: number[] = [];
let maxHeight = 0,
  minClearance = Infinity;
const began = performance.now();
for (let second = 1; second <= 600; second++) {
  engine.step(1, null);
  const field = engine.world.water!;
  const energy = field.energy();
  energies.push(energy);
  assert(Number.isFinite(energy) && energy >= 0, "non-finite energy");
  assert(field.heights.every(Number.isFinite) && field.velocities.every(Number.isFinite), "non-finite water state");
  maxHeight = Math.max(maxHeight, ...field.heights);
  for (const body of engine.world.bodies) {
    assert([body.px, body.py, body.pz, body.vx, body.vy, body.vz].every(Number.isFinite), "non-finite body");
    assert(basinRadius(body.px, body.pz) < 1, "body escaped the wall");
  }
  minClearance = Math.min(minClearance, BASIN.rim - BASIN.level - maxHeight);
  if (second % 60 === 0) console.log(JSON.stringify({ kind: "storm-minute", minute: second / 60, energy, maxHeight }));
}
const mean = (array: number[]) => array.reduce((a, b) => a + b, 0) / array.length;
const early = mean(energies.slice(60, 180)),
  late = mean(energies.slice(-120));
assert(maxHeight <= WATER_LIMIT && minClearance > 0, "water overtops coping");
assert(late < early * 1.3, "forced energy drifts upwards after settling");
for (let cycle = 0; cycle < 30; cycle++) {
  engine.world.setBasin(false);
  assert(engine.world.water === null, "field retained after pool removed");
  engine.world.setBasin(true);
  engine.world.setWaveMachine("storm");
  engine.step(0.25, null);
  assert(engine.world.water!.ticks === Math.round(0.25 / PHYS.step), "new pool retains old field time");
}
console.log(
  JSON.stringify({
    kind: "storm-qualification",
    seconds: 600,
    bodies: 8,
    cpuElapsedMs: performance.now() - began,
    earlyMeanEnergy: early,
    lateMeanEnergy: late,
    energyRatio: late / early,
    maxHeight,
    minClearance,
    cycles: 30,
  }),
);
engine.dispose();
material.dispose();
