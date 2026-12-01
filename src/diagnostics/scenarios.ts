import { getSceneFixture } from "./fixtures.ts";
import type { SceneFixture } from "./fixtures.ts";
import type { RecordedClip, TimedIntent, Vector3Tuple } from "../services/recording.ts";

export type DiagnosticScenario = "drop" | "compress" | "stretch" | "contact" | "separate" | "light" | "walk";

/** Intent fixtures, never screen coordinates. Runtime adapters validate/map command payloads. */
export function createDiagnosticClip(fixtureId: string, scenario: DiagnosticScenario): RecordedClip<SceneFixture> {
  const scene = getSceneFixture(fixtureId);
  if (!scene) throw new Error(`Unknown diagnostic fixture: ${fixtureId}`);
  const first = scene.bodies[0];
  const second = scene.bodies[1];
  const events: TimedIntent[] = [];
  const start = (objectId: string, target: Vector3Tuple, atMs: number): void => {
    events.push({ atMs, intent: { type: "grab-start", objectId, localPoint: [0, 0.025, 0], target } });
  };
  const move = (objectId: string, target: Vector3Tuple, atMs: number): void => {
    events.push({ atMs, intent: { type: "grab-move", objectId, target } });
  };
  const end = (objectId: string, atMs: number): void => {
    events.push({ atMs, intent: { type: "grab-end", objectId } });
  };
  if (scenario === "compress" || scenario === "stretch") {
    start(first.id, [first.position[0], 0.065, 0], 2000);
    move(first.id, [first.position[0], scenario === "compress" ? 0.018 : 0.18, 0], 6500);
    move(first.id, [first.position[0], scenario === "compress" ? 0.018 : 0.18, 0], 9000);
    end(first.id, 9500);
  } else if (scenario === "contact" || scenario === "separate") {
    if (!second) throw new Error("Contact scenario requires two objects");
    start(second.id, [second.position[0], 0.065, 0], 2000);
    move(second.id, [first.position[0] + 0.035, 0.065, 0], 5500);
    move(second.id, [first.position[0] + 0.035, 0.065, 0], 12_000);
    if (scenario === "separate") move(second.id, [first.position[0] + 0.2, 0.08, 0], 19_000);
    end(second.id, scenario === "separate" ? 20_000 : 12_500);
  } else if (scenario === "walk") {
    const mascot = scene.bodies.find((body) => body.mascot);
    if (!mascot) throw new Error("Walk scenario requires a mascot");
    events.push({ atMs: 200, intent: { type: "walk", objectId: mascot.id, x: 0, z: -1 } });
    events.push({ atMs: 900, intent: { type: "jump", objectId: mascot.id } });
    events.push({ atMs: 1600, intent: { type: "walk", objectId: mascot.id, x: 0, z: 0 } });
    return { format: "jelly-clip", version: 1, scene, durationMs: 4_000, sampleHz: 60, events, loop: false };
  } else if (scenario === "light") {
    events.push({
      atMs: 3000,
      intent: { type: "command", command: { type: "diagnostic-light", position: [-0.25, 0.35, 0.1], intensity: 2 } },
    });
    events.push({
      atMs: 10_000,
      intent: { type: "command", command: { type: "diagnostic-light", position: [0.25, 0.35, 0.1], intensity: 2 } },
    });
    events.push({
      atMs: 20_000,
      intent: { type: "command", command: { type: "diagnostic-light", position: [0, 0.5, -0.15], intensity: 2 } },
    });
  }
  return { format: "jelly-clip", version: 1, scene, durationMs: 30_000, sampleHz: 60, events, loop: false };
}
