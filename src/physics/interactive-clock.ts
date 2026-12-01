// Plan 020, A6: the interactive simulation's clock. Physics advances in fixed substeps, and the game's logic
// (the residents' driver, the player's intent) runs once every four of them, counted across frames. How real time
// is cut into frames changes neither the order of what runs nor where anybody ends up: a 200 ms frame runs
// exactly what twelve 60 Hz frames would have. No DOM, no rendering: the runtime only feeds it frame durations.
import { PHYS } from "../constants.ts";

/** Physics substeps between two runs of the logic: the logic runs at 60 Hz. */
export const LOGIC_SUBSTEPS = 4;
export const LOGIC_STEP = PHYS.step * LOGIC_SUBSTEPS;
/** The most simulation one frame may bring. A longer frame loses the rest: the world never jumps ahead further. */
export const MAX_CATCH_UP = 0.25;

export type ClockStep = {
  requestedSeconds: number;
  /** What the frame was allowed to bring: `requestedSeconds`, up to `MAX_CATCH_UP`. */
  acceptedSeconds: number;
  /** Time lost: beyond the catch-up, or dropped because the machine could not keep up. */
  discardedSeconds: number;
  substeps: number;
  /** Exactly what was simulated: `substeps` × the physics step. */
  simulatedSeconds: number;
  remainderSeconds: number;
};
export type ClockState = { accumulator: number; phase: number };
/**
 * A simulated instant on the grid of physics substeps: the instant nearest to `seconds`, `substeps` further on.
 * Simulated time is a count of substeps. Summing frame durations instead gives 29.999999999999577 s or 30 s for the
 * same count depending on how the frames were cut, and the residents' driver picks its destination from
 * `Math.floor(time / 30)` (relecture de Codex, A6).
 */
export const onGrid = (seconds: number, substeps = 0): number =>
  (Math.round(seconds / PHYS.step) + substeps) * PHYS.step;

export class InteractiveClock {
  /** Real time accepted and not yet simulated: always less than one substep after a frame. */
  private accumulator = 0;
  /** Substeps run since the logic last ran, 0 to `LOGIC_SUBSTEPS` - 1. */
  private phase = 0;

  reset(): void {
    this.accumulator = 0;
    this.phase = 0;
  }
  capture(): ClockState {
    return { accumulator: this.accumulator, phase: this.phase };
  }
  restore(state: Partial<ClockState>): void {
    this.accumulator = state.accumulator ?? 0;
    this.phase = state.phase ?? 0;
  }

  /**
   * Exact progress, for replays, captures and benchmarks: every requested second is simulated, and the logic
   * is not called (a replay applies its own recorded intents).
   */
  exact(seconds: number, substep: () => void): number {
    this.accumulator += seconds;
    let substeps = 0;
    while (this.accumulator >= PHYS.step - 1e-10) {
      substep();
      this.ran();
      substeps++;
    }
    return substeps;
  }

  /**
   * One interactive frame. `logic` runs before the first of every four substeps, with the duration it covers and
   * the number of substeps already run in this frame: with `onGrid`, the caller gets the instant the logic runs at. `overloaded` is asked once the frame has run a normal frame's worth of substeps:
   * answering true drops the whole substeps still owed, so a machine too slow for real time slows the world down
   * instead of falling further behind.
   */
  frame(
    seconds: number,
    substep: () => void,
    logic?: (seconds: number, ran: number) => void,
    overloaded?: () => boolean,
  ): ClockStep {
    if (!Number.isFinite(seconds) || seconds < 0) throw new Error("Durée interactive invalide.");
    const accepted = Math.min(seconds, MAX_CATCH_UP);
    let discarded = seconds - accepted,
      substeps = 0;
    this.accumulator += accepted;
    while (this.accumulator >= PHYS.step - 1e-10) {
      if (this.phase === 0) logic?.(LOGIC_STEP, substeps);
      substep();
      this.ran();
      substeps++;
      if (substeps >= PHYS.maxSubsteps && this.accumulator >= PHYS.step - 1e-10 && overloaded?.()) {
        const owed = Math.floor((this.accumulator + 1e-10) / PHYS.step);
        this.accumulator -= owed * PHYS.step;
        discarded += owed * PHYS.step;
        break;
      }
    }
    return {
      requestedSeconds: seconds,
      acceptedSeconds: accepted,
      discardedSeconds: discarded,
      substeps,
      simulatedSeconds: substeps * PHYS.step,
      remainderSeconds: Math.max(0, this.accumulator),
    };
  }
  private ran(): void {
    this.accumulator -= PHYS.step;
    this.phase = (this.phase + 1) % LOGIC_SUBSTEPS;
  }
}
