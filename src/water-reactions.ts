import type { BodyEvent } from "./physics/world.ts";
import { STARTLE_SPEED, type MoodStimulus } from "./graphics/mascot-mood.ts";

export function waterReaction(
  event: BodyEvent,
  reduced: boolean,
): { cue: "wave" | "splash"; stimulus?: MoodStimulus } | null {
  if (event.type === "waterEnter") return { cue: "splash" };
  if (event.type !== "waveLift" && event.type !== "waveHit") return null;
  const intensity = Math.max(0, Math.min(1, event.intensity ?? 0));
  // Water moves in millimetres: map its intensity to the existing impact mood
  // scale without changing either its physical speed or the mascot's API.
  const stimulus: MoodStimulus =
    event.type === "waveHit" && !reduced
      ? { type: "impact", speed: STARTLE_SPEED + 0.1 + intensity * 0.3 }
      : { type: "launch" };
  return { cue: "wave", stimulus };
}

/** Shared by all bodies: a group meeting one crest should not become a chord. */
export class WaterSoundCadence {
  private last = -Infinity;
  allow(time: number): boolean {
    if (time < this.last) this.clear();
    if (time - this.last < 0.18) return false;
    this.last = time;
    return true;
  }
  clear(): void {
    this.last = -Infinity;
  }
}
