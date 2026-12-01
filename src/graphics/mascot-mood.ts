/** A mascot's mood, worn by its jelly rather than by accessories.
 * Joy brightens and fizzes the gel, low energy sags it into syrup and slows the
 * breath, fright makes it tremble. Presentation only: physics, picking and the
 * saved recipe keep their values. Advanced on the simulation clock, so pause
 * freezes it. The live session may seed it from private browser memory. */

export type Mood = {
  /** 0 glum … 1 delighted. */
  joy: number;
  /** 0 sleepy … 1 excited. */
  energy: number;
  /** 0 calm … 1 startled; decays within a couple of seconds. */
  fright: number;
};

export type MoodStimulus =
  | { type: "poke" }
  | { type: "tickle" }
  | { type: "launch" }
  | { type: "grab" }
  | { type: "release" }
  | { type: "eat" }
  | { type: "impact"; speed: number };

export const CALM_MOOD: Mood = { joy: 0.45, energy: 0.55, fright: 0 };

/** Where an untouched mascot drifts: content, then slowly drowsy. */
const RESTING: Mood = { joy: 0.4, energy: 0.12, fright: 0 };
const DRIFT = { joy: 1 / 35, energy: 1 / 45, fright: 1 / 0.9 } as const;
/** Landings faster than this startle; slower ones are play. */
export const STARTLE_SPEED = 0.75;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function stimulate(mood: Mood, stimulus: MoodStimulus): Mood {
  const next = { ...mood };
  switch (stimulus.type) {
    case "poke":
      next.joy += 0.06;
      next.energy += 0.14;
      break;
    case "tickle":
      next.joy += 0.22;
      next.energy += 0.25;
      break;
    case "launch":
      next.joy += 0.08;
      next.energy += 0.2;
      break;
    case "grab":
      next.energy += 0.12;
      break;
    case "release":
      next.joy += 0.05;
      break;
    case "eat":
      next.joy += 0.18;
      next.energy += 0.08;
      break;
    case "impact":
      if (stimulus.speed > STARTLE_SPEED) {
        next.fright += Math.min(1, (stimulus.speed - STARTLE_SPEED) * 1.6 + 0.35);
        next.joy -= 0.08;
      } else next.energy += 0.04;
      break;
  }
  next.joy = clamp01(next.joy);
  next.energy = clamp01(next.energy);
  next.fright = clamp01(next.fright);
  return next;
}

/** Afloat in calm water, swaying on a gentle swell, or tossed by a storm. */
export type Bath = "calm" | "swell" | "storm";

/** Exponential drift toward rest; petting pulls joy up and energy toward calm.
 * A bath has its own pull: calm water soothes and pleases, a swell is play,
 * a long storm wears her out. Petting still wins. */
export function stepMood(mood: Mood, dt: number, caressed: boolean, bath: Bath | null = null, evening = false): Mood {
  if (dt <= 0) return mood;
  const toward = (value: number, target: number, rate: number) => target + (value - target) * Math.exp(-rate * dt);
  const [joyTarget, joyRate, energyTarget, energyRate] = caressed
    ? [1, 0.5, 0.4, 0.4]
    : bath === "calm"
      ? [0.72, 1 / 20, 0.38, 1 / 30]
      : bath === "swell"
        ? [0.8, 1 / 12, 0.75, 1 / 10]
        : bath === "storm"
          ? [0.42, 1 / 25, 0.04, 1 / 22]
          : [RESTING.joy, DRIFT.joy, evening ? 0.06 : RESTING.energy, evening ? 1 / 22 : DRIFT.energy];
  return {
    joy: toward(mood.joy, joyTarget, joyRate),
    energy: toward(mood.energy, energyTarget, energyRate),
    fright: toward(mood.fright, 0, DRIFT.fright),
  };
}

/** What the material, breath and bubbles do with a mood. */
export type MoodLook = {
  /** Linear multiplier on the gel pigment: >1 brighter and warmer, <1 greyer. */
  tint: readonly [number, number, number];
  breathPeriod: number;
  breathAmplitude: number;
  /** Fractional squash lost to tiredness, anchored on the base. */
  sag: number;
  /** Squash jitter amplitude from fright. */
  tremble: number;
  /** Upward bubble drift, in rest radii per second. */
  fizz: number;
};

export function moodLook(mood: Mood): MoodLook {
  const sleepy = clamp01((0.35 - mood.energy) / 0.35);
  const excited = clamp01((mood.energy - 0.55) / 0.45);
  const happy = clamp01((mood.joy - 0.45) / 0.55);
  const glum = clamp01((0.35 - mood.joy) / 0.35);
  // Joy lifts the gel toward a lit candy; tiredness and gloom wash it out.
  const lift = 1 + 0.16 * happy - 0.14 * Math.max(sleepy, glum);
  const warm = 0.05 * happy;
  return {
    tint: [lift * (1 + warm), lift * (1 + warm * 0.4), lift * (1 - warm * 0.5)],
    breathPeriod: 3.4 - 1.3 * excited + 1.6 * sleepy,
    breathAmplitude: 0.018 + 0.012 * sleepy + 0.006 * excited,
    sag: 0.045 * sleepy,
    tremble: 0.035 * mood.fright,
    fizz: 0.5 * happy * (0.4 + 0.6 * mood.energy),
  };
}

type Tracked = { mood: Mood; cycle: number; rise: number };
/** Extra upward bubble drift while bathing, in rest radii per second. */
export const BATH_FIZZ = 0.3;

/** Runtime owner of every mascot's mood, keyed by physical id. Integrates the
 * breath cycle and bubble rise so a changing mood never jumps either. */
export class MoodTracker {
  private readonly tracked = new Map<number, Tracked>();

  private entry(id: number): Tracked {
    let entry = this.tracked.get(id);
    if (!entry) {
      entry = { mood: { ...CALM_MOOD }, cycle: (id * 0.618) % 1, rise: 0 };
      this.tracked.set(id, entry);
    }
    return entry;
  }

  stimulate(id: number, stimulus: MoodStimulus): void {
    const entry = this.entry(id);
    entry.mood = stimulate(entry.mood, stimulus);
  }

  /** Advance live mascots by simulation seconds; forget the others. A bath also lifts the bubbles. */
  step(
    ids: readonly number[],
    dt: number,
    caressing: number | null,
    bathOf: (id: number) => Bath | null = () => null,
    evening = false,
  ): void {
    const live = new Set(ids);
    for (const id of this.tracked.keys()) if (!live.has(id)) this.tracked.delete(id);
    for (const id of ids) {
      const entry = this.entry(id);
      const bath = bathOf(id);
      entry.mood = stepMood(entry.mood, dt, caressing === id, bath, evening);
      const look = moodLook(entry.mood);
      entry.cycle = (entry.cycle + dt / look.breathPeriod) % 1;
      entry.rise = (entry.rise + dt * (look.fizz + (bath ? BATH_FIZZ : 0))) % 1000;
    }
  }

  mood(id: number): Mood | undefined {
    return this.tracked.get(id)?.mood;
  }
  look(id: number): MoodLook | undefined {
    const mood = this.mood(id);
    return mood && moodLook(mood);
  }
  breath(id: number): { cycle: number; amplitude: number; sag: number; tremble: number } | undefined {
    const entry = this.tracked.get(id);
    if (!entry) return undefined;
    const look = moodLook(entry.mood);
    return { cycle: entry.cycle, amplitude: look.breathAmplitude, sag: look.sag, tremble: look.tremble };
  }
  /** Bubble rise so far, in rest radii. */
  rise(id: number): number {
    return this.tracked.get(id)?.rise ?? 0;
  }
  seed(id: number, mood: Mood): void {
    this.entry(id).mood = { ...mood };
  }
  snapshot(): [number, Tracked][] {
    return structuredClone([...this.tracked]);
  }
  restore(snapshot: readonly [number, Tracked][]): void {
    this.tracked.clear();
    for (const [id, value] of snapshot) this.tracked.set(id, structuredClone(value));
  }
  clear(): void {
    this.tracked.clear();
  }
}
