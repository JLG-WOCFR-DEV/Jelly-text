import { PHYS } from "../constants.ts";
import { BASIN } from "./water.ts";
import type { WaterField } from "./water-field.ts";

export const WAVE_MODES = ["off", "gentle", "swell", "storm"] as const;
export type WaveMode = (typeof WAVE_MODES)[number];
export const WAVE_SETTINGS = {
  off: { period: 1.8, amplitude: 0 },
  gentle: { period: 1.8, amplitude: 0.002 },
  swell: { period: 1.4, amplitude: 0.004 },
  storm: { period: 1, amplitude: 0.007 },
} as const;
export const WAVE_LABELS: Record<WaveMode, string> = {
  off: "Arrêt",
  gentle: "Douce",
  swell: "Houle",
  storm: "Tempête",
};
export function effectiveWaveMode(mode: WaveMode, reduced: boolean): WaveMode {
  return reduced && mode !== "off" ? "gentle" : mode;
}
export function nextWaveMode(mode: WaveMode, reduced = false): WaveMode {
  return reduced
    ? mode === "off"
      ? "gentle"
      : "off"
    : WAVE_MODES[(WAVE_MODES.indexOf(mode) + 1) % WAVE_MODES.length]!;
}
export type WaveMachineSnapshot = {
  mode: WaveMode;
  effective: WaveMode;
  phase: number;
  amplitude: number;
  period: number;
  startedAt: number;
  transitionAt: number;
  fromAmplitude: number;
  targetAmplitude: number;
};

/** The paddle and the source share this phase. All times are simulation seconds. */
export class WaveMachine {
  readonly state: WaveMachineSnapshot = {
    mode: "off",
    effective: "off",
    phase: 0,
    amplitude: 0,
    period: 1.8,
    startedAt: 0,
    transitionAt: 0,
    fromAmplitude: 0,
    targetAmplitude: 0,
  };
  private field: WaterField | null = null;
  private band: { index: number; weight: number }[] = [];

  setMode(mode: WaveMode, time: number, reduced = false): void {
    if (!WAVE_MODES.includes(mode)) throw new Error("Mode de vagues inconnu.");
    const effective = effectiveWaveMode(mode, reduced),
      s = this.state;
    s.mode = mode;
    if (effective === s.effective) return;
    if (s.amplitude === 0 && effective !== "off") {
      s.startedAt = time;
      s.phase = 0;
    }
    s.fromAmplitude = s.amplitude;
    s.targetAmplitude = WAVE_SETTINGS[effective].amplitude;
    s.transitionAt = time;
    s.effective = effective;
    if (effective !== "off") s.period = WAVE_SETTINGS[effective].period;
    // Switching the OS preference must cap the source immediately, including its ramp.
    if (reduced) {
      s.amplitude = Math.min(s.amplitude, 0.002);
      s.fromAmplitude = Math.min(s.fromAmplitude, 0.002);
    }
  }

  step(field: WaterField, time: number, reduced: boolean): void {
    this.setMode(this.state.mode, time, reduced);
    const s = this.state,
      duration = s.effective === "off" ? 2 : 1.5;
    const t = Math.max(0, Math.min(1, (time - s.transitionAt) / duration));
    const blend = t * t * (3 - 2 * t);
    s.amplitude = s.fromAmplitude + (s.targetAmplitude - s.fromAmplitude) * blend;
    if (s.amplitude === 0) return;
    s.phase = (s.phase + (2 * Math.PI * PHYS.step) / s.period) % (2 * Math.PI);
    if (this.field !== field) {
      this.field = field;
      this.band = [];
      for (const index of field.active) {
        const x = (index % field.nx) * field.sx - BASIN.rx;
        const z = Math.floor(index / field.nx) * field.sz - BASIN.rz;
        if (x < -0.245 && Math.abs(z) < 0.13)
          this.band.push({ index, weight: 0.65 + 0.35 * Math.cos(((z / 0.13) * Math.PI) / 2) ** 2 });
      }
    }
    const height = s.amplitude * Math.sin(s.phase);
    const rampVelocity = ((s.targetAmplitude - s.fromAmplitude) * 6 * t * (1 - t)) / duration;
    const velocity = ((s.amplitude * 2 * Math.PI) / s.period) * Math.cos(s.phase) + rampVelocity * Math.sin(s.phase);
    // A finite-width wavemaker imposes elevation and velocity only at the -X end.
    for (const { index, weight } of this.band) {
      field.heights[index] = height * weight;
      field.velocities[index] = velocity * weight;
    }
    field.revision++;
  }

  snapshot(): WaveMachineSnapshot {
    return { ...this.state };
  }
  restore(snapshot: WaveMachineSnapshot): void {
    Object.assign(this.state, snapshot);
    this.field = null;
    this.band = [];
  }
}
