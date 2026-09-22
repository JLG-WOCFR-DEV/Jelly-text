/** Rest breath and the short wind-up before a jump. Both live on the fixed step. */

/** Under 120 ms, so the keyboard does not feel late. */
export const ANTICIPATE_S = 0.09;

/** Quiet rest breathes, then the existing deep sleep still freezes the body. */
export const BREATH_HOLD = 2.6;

/** Slow squash offset. Blobs breathe more than letters. Velocity stays under the sleep gate. */
export function breathSquashOffset(time: number, id: number, blob: boolean): number {
  const amp = blob ? 0.016 : 0.006;
  return amp * Math.sin(time * 1.5 + id * 0.85);
}

/** Compression on each step. The phase advances with horizontal speed, not the display clock. */
export function walkSquashOffset(phase: number): number {
  return -0.05 * Math.max(0, Math.sin(phase));
}
