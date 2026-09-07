import { PHYS } from "../constants.ts";

export class FixedStepper {
  private accumulator = 0;

  reset(): void {
    this.accumulator = 0;
  }

  advance(dt: number, step: () => void): void {
    this.accumulator += Math.min(0.05, Math.max(0, dt));
    let n = 0;
    while (this.accumulator >= PHYS.step && n < PHYS.maxSubsteps) {
      step();
      this.accumulator -= PHYS.step;
      n += 1;
    }
    if (n === PHYS.maxSubsteps) {
      this.accumulator = 0;
    }
  }
}
