/** Synthesised jelly voice: no samples, every sound derives from the body.
 * Pitch follows size and firmness, loudness follows impact speed, and the
 * wobble depth follows softness, so a syrup gloops and a candy clicks. */

export type JellyCueKind = "tap" | "release" | "grab" | "crouch" | "launch" | "impact" | "purr" | "giggle" | "gulp" | "wave" | "splash";
export type JellyCue = {
  /** Start and end pitch of the glide, in hertz. */
  from: number;
  to: number;
  seconds: number;
  gain: number;
  /** Vibrato rate and relative depth: the jiggle heard in the gel. */
  wobble: number;
  wobbleDepth: number;
};
export type JellyBodyVoice = { softness: number; size?: number; mascot?: boolean; speed?: number };

/** Impacts slower than this stay silent: settling and micro-bounces. */
export const QUIET_IMPACT = 0.12;

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

/** Fundamental for one body: smaller and firmer is higher. Mascots sit a little brighter. */
export function jellyPitch(body: JellyBodyVoice): number {
  const firm = 1 - clamp(body.softness, 0, 1);
  const size = clamp(body.size ?? 1, .25, 3);
  return (180 + firm * 240) / Math.sqrt(size) * (body.mascot ? 1.18 : 1);
}

export function jellyCue(kind: JellyCueKind, body: JellyBodyVoice): JellyCue | null {
  const soft = clamp(body.softness, 0, 1);
  const base = jellyPitch(body);
  const wobbleDepth = .03 + .07 * soft;
  switch (kind) {
    case "wave":
      return { from: base * .38, to: base * .6, seconds: .32, gain: .025, wobble: 6, wobbleDepth: .06 };
    case "splash":
      return { from: base * 1.6, to: base * .35, seconds: .16, gain: .035, wobble: 29, wobbleDepth: .18 };
    case "tap":
      return { from: base * 1.5, to: base * 1.1, seconds: .12 + .12 * soft, gain: .06, wobble: 18, wobbleDepth };
    case "release":
      return { from: base * .85, to: base * 1.35, seconds: .16 + .1 * soft, gain: .05, wobble: 16, wobbleDepth };
    case "grab":
      return { from: base * 1.25, to: base * .7, seconds: .1 + .06 * soft, gain: .05, wobble: 20, wobbleDepth };
    case "crouch":
      return { from: base * .8, to: base * .56, seconds: .1, gain: .035, wobble: 12, wobbleDepth: wobbleDepth * .6 };
    case "launch":
      return { from: base * .7, to: base * 2.1, seconds: .2, gain: .065, wobble: 22, wobbleDepth: wobbleDepth * 1.3 };
    case "purr":
      // Low and rolling: a deep, fast vibrato reads as a contented trill.
      return { from: base * .5, to: base * .44, seconds: .34, gain: .03, wobble: 26, wobbleDepth: .12 };
    case "gulp":
      // A wide falling glug while a letter goes down.
      return { from: base * 1.1, to: base * .42, seconds: .26, gain: .06, wobble: 9, wobbleDepth: .16 };
    case "giggle":
      // A slow, deep vibrato on a high glide: "hihihi".
      return { from: base * 1.7, to: base * 1.45, seconds: .3, gain: .05, wobble: 11, wobbleDepth: .22 };
    case "impact": {
      const speed = body.speed ?? 0;
      if (speed < QUIET_IMPACT) return null;
      const hard = clamp((speed - QUIET_IMPACT) / .8, 0, 1);
      return {
        from: base * (1.25 + .5 * hard), to: base * .62, seconds: .12 + .14 * soft,
        gain: .025 + .07 * hard, wobble: 16, wobbleDepth: wobbleDepth * (1 + hard * .5),
      };
    }
  }
}

const MAX_VOICES = 6;
const MIN_GAP = .035;

/** One-shot glides. A context starts only after the page has had a user gesture,
 * so nothing queues behind the autoplay policy and bursts out later. */
export class JellyVoice {
  private context: AudioContext | null = null;
  private live = 0;
  private lastStart = -1;

  play(cue: JellyCue | null): void {
    if (!cue) return;
    const activation = (globalThis.navigator as Navigator | undefined)?.userActivation;
    if (activation && !activation.hasBeenActive) return;
    const Ctx = globalThis.AudioContext
      ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (typeof Ctx !== "function") return;
    if (!this.context) this.context = new Ctx();
    const context = this.context;
    if (context.state === "suspended") { void context.resume().catch(() => {}); return; }
    if (this.live >= MAX_VOICES || context.currentTime - this.lastStart < MIN_GAP) return;
    this.lastStart = context.currentTime;
    this.glide(context, cue);
  }

  dispose(): void {
    const context = this.context;
    this.context = null;
    if (context) void context.close().catch(() => {});
  }

  private glide(context: AudioContext, cue: JellyCue): void {
    const now = context.currentTime;
    const end = now + Math.max(.04, cue.seconds);
    const fundamental = context.createOscillator();
    const shimmer = context.createOscillator();
    const vibrato = context.createOscillator();
    const depth = context.createGain();
    const shimmerGain = context.createGain();
    const amp = context.createGain();
    const soften = context.createBiquadFilter();
    fundamental.type = "sine";
    shimmer.type = "sine";
    fundamental.frequency.setValueAtTime(cue.from, now);
    fundamental.frequency.exponentialRampToValueAtTime(Math.max(20, cue.to), end);
    // A slightly sharp second partial reads as wet rather than electronic.
    shimmer.frequency.setValueAtTime(cue.from * 2.01, now);
    shimmer.frequency.exponentialRampToValueAtTime(Math.max(40, cue.to * 2.01), end);
    vibrato.frequency.value = cue.wobble;
    depth.gain.value = cue.from * cue.wobbleDepth;
    vibrato.connect(depth);
    depth.connect(fundamental.frequency);
    depth.connect(shimmer.frequency);
    shimmerGain.gain.setValueAtTime(.18, now);
    shimmerGain.gain.exponentialRampToValueAtTime(.01, now + (end - now) * .6);
    soften.type = "lowpass";
    soften.frequency.value = 2400;
    amp.gain.setValueAtTime(.0001, now);
    amp.gain.exponentialRampToValueAtTime(Math.max(.0002, cue.gain), now + .006);
    amp.gain.exponentialRampToValueAtTime(.0006, end);
    fundamental.connect(amp);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(amp);
    amp.connect(soften);
    soften.connect(context.destination);
    for (const oscillator of [fundamental, shimmer, vibrato]) { oscillator.start(now); oscillator.stop(end + .02); }
    this.live += 1;
    fundamental.onended = () => {
      this.live = Math.max(0, this.live - 1);
      for (const node of [fundamental, shimmer, vibrato, depth, shimmerGain, amp, soften]) node.disconnect();
    };
  }
}

const SOUND_KEY = "jelly-text:sound";
const listeners = new Set<(enabled: boolean) => void>();
let enabled = readSound();

function readSound(): boolean {
  try { return globalThis.localStorage?.getItem(SOUND_KEY) !== "off"; } catch { return true; }
}

/** Per-viewer preference; a blocked storage keeps sound on for this visit. */
export function soundEnabled(): boolean { return enabled; }
export function setSoundEnabled(next: boolean): void {
  if (next === enabled) return;
  enabled = next;
  try { globalThis.localStorage?.setItem(SOUND_KEY, next ? "on" : "off"); } catch { /* per-visit only */ }
  for (const listener of listeners) listener(next);
}
export function onSoundChange(listener: (enabled: boolean) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
