/** Synthesised jelly voice: no samples, every sound derives from the body.
 * Pitch follows size and firmness, loudness follows impact speed, and the
 * wobble depth follows softness, so a syrup gloops and a candy clicks. */

export type JellyCueKind =
  | "tap"
  | "release"
  | "grab"
  | "crouch"
  | "launch"
  | "impact"
  | "purr"
  | "giggle"
  | "gulp"
  | "wave"
  | "splash";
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
  const size = clamp(body.size ?? 1, 0.25, 3);
  return ((180 + firm * 240) / Math.sqrt(size)) * (body.mascot ? 1.18 : 1);
}

export function jellyCue(kind: JellyCueKind, body: JellyBodyVoice): JellyCue | null {
  const soft = clamp(body.softness, 0, 1);
  const base = jellyPitch(body);
  const wobbleDepth = 0.03 + 0.07 * soft;
  switch (kind) {
    case "wave":
      return { from: base * 0.38, to: base * 0.6, seconds: 0.32, gain: 0.025, wobble: 6, wobbleDepth: 0.06 };
    case "splash":
      return { from: base * 1.6, to: base * 0.35, seconds: 0.16, gain: 0.035, wobble: 29, wobbleDepth: 0.18 };
    case "tap":
      return { from: base * 1.5, to: base * 1.1, seconds: 0.12 + 0.12 * soft, gain: 0.06, wobble: 18, wobbleDepth };
    case "release":
      return { from: base * 0.85, to: base * 1.35, seconds: 0.16 + 0.1 * soft, gain: 0.05, wobble: 16, wobbleDepth };
    case "grab":
      return { from: base * 1.25, to: base * 0.7, seconds: 0.1 + 0.06 * soft, gain: 0.05, wobble: 20, wobbleDepth };
    case "crouch":
      return {
        from: base * 0.8,
        to: base * 0.56,
        seconds: 0.1,
        gain: 0.035,
        wobble: 12,
        wobbleDepth: wobbleDepth * 0.6,
      };
    case "launch":
      return {
        from: base * 0.7,
        to: base * 2.1,
        seconds: 0.2,
        gain: 0.065,
        wobble: 22,
        wobbleDepth: wobbleDepth * 1.3,
      };
    case "purr":
      // Low and rolling: a deep, fast vibrato reads as a contented trill.
      return { from: base * 0.5, to: base * 0.44, seconds: 0.34, gain: 0.03, wobble: 26, wobbleDepth: 0.12 };
    case "gulp":
      // A wide falling glug while a letter goes down.
      return { from: base * 1.1, to: base * 0.42, seconds: 0.26, gain: 0.06, wobble: 9, wobbleDepth: 0.16 };
    case "giggle":
      // A slow, deep vibrato on a high glide: "hihihi".
      return { from: base * 1.7, to: base * 1.45, seconds: 0.3, gain: 0.05, wobble: 11, wobbleDepth: 0.22 };
    case "impact": {
      const speed = body.speed ?? 0;
      if (speed < QUIET_IMPACT) return null;
      const hard = clamp((speed - QUIET_IMPACT) / 0.8, 0, 1);
      return {
        from: base * (1.25 + 0.5 * hard),
        to: base * 0.62,
        seconds: 0.12 + 0.14 * soft,
        gain: 0.025 + 0.07 * hard,
        wobble: 16,
        wobbleDepth: wobbleDepth * (1 + hard * 0.5),
      };
    }
  }
}

const MAX_VOICES = 6;
const MIN_GAP = 0.035;

/** One-shot glides. A context starts only after the page has had a user gesture,
 * so nothing queues behind the autoplay policy and bursts out later. */
export class JellyVoice {
  private context: AudioContext | null = null;
  private live = 0;
  private lastStart = -1;

  /** True when the sound really started: a cue may be refused (no gesture yet, too many voices, one just begun). */
  play(cue: JellyCue | null): boolean {
    if (!cue) return false;
    const activation = (globalThis.navigator as Navigator | undefined)?.userActivation;
    if (activation && !activation.hasBeenActive) return false;
    const Ctx =
      globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (typeof Ctx !== "function") return false;
    if (!this.context) this.context = new Ctx();
    const context = this.context;
    if (context.state === "suspended") {
      void context.resume().catch(() => {});
      return false;
    }
    if (this.live >= MAX_VOICES || context.currentTime - this.lastStart < MIN_GAP) return false;
    this.lastStart = context.currentTime;
    this.glide(context, cue);
    return true;
  }

  dispose(): void {
    const context = this.context;
    this.context = null;
    if (context) void context.close().catch(() => {});
  }

  private glide(context: AudioContext, cue: JellyCue): void {
    const now = context.currentTime;
    const end = now + Math.max(0.04, cue.seconds);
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
    shimmerGain.gain.setValueAtTime(0.18, now);
    shimmerGain.gain.exponentialRampToValueAtTime(0.01, now + (end - now) * 0.6);
    soften.type = "lowpass";
    soften.frequency.value = 2400;
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, cue.gain), now + 0.006);
    amp.gain.exponentialRampToValueAtTime(0.0006, end);
    fundamental.connect(amp);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(amp);
    amp.connect(soften);
    soften.connect(context.destination);
    for (const oscillator of [fundamental, shimmer, vibrato]) {
      oscillator.start(now);
      oscillator.stop(end + 0.02);
    }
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
  try {
    return globalThis.localStorage?.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

/** Per-viewer preference; a blocked storage keeps sound on for this visit. */
export function soundEnabled(): boolean {
  return enabled;
}
export function setSoundEnabled(next: boolean): void {
  if (next === enabled) return;
  enabled = next;
  try {
    globalThis.localStorage?.setItem(SOUND_KEY, next ? "on" : "off");
  } catch {
    /* per-visit only */
  }
  for (const listener of listeners) listener(next);
}
export function onSoundChange(listener: (enabled: boolean) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// ── Babbled speech (plan 020, C5) ────────────────────────────────────────────────────────────────────────────
// Villagers do not speak words: each has a timbre, and a line is babbled one syllable at a time while its
// bubble writes itself. Same synthesiser as every other sound of the gel, no sample.

/** A character's speaking voice. */
export type Timbre = {
  /** The pitch it speaks around, in hertz. */
  pitch: number;
  /** How far the melody wanders from that pitch, in semitones. */
  range: number;
  /** End pitch over start pitch of one syllable: above 1 it lilts up, below 1 it drops. */
  glide: number;
  /** Length of one syllable, in seconds. */
  seconds: number;
  /** The jiggle heard in the voice: vibrato rate (hertz) and relative depth. */
  wobble: number;
  wobbleDepth: number;
};
/** One syllable of a line: where its vowel starts (in graphemes), and how the line's melody bends it. */
export type Syllable = { at: number; lift: number; stress: number };

/** One voice per temperament; a villager's own name then shifts it, so two grumps do not sound alike. */
const TEMPERAMENTS: Readonly<Record<string, Timbre>> = {
  douce: { pitch: 430, range: 3, glide: 1.06, seconds: 0.115, wobble: 6, wobbleDepth: 0.025 },
  grognon: { pitch: 185, range: 2, glide: 0.84, seconds: 0.095, wobble: 31, wobbleDepth: 0.075 },
  sportive: { pitch: 480, range: 4, glide: 1.16, seconds: 0.07, wobble: 14, wobbleDepth: 0.03 },
  théâtral: { pitch: 320, range: 8, glide: 1.1, seconds: 0.135, wobble: 7, wobbleDepth: 0.06 },
  gourmand: { pitch: 245, range: 3, glide: 0.93, seconds: 0.125, wobble: 5, wobbleDepth: 0.05 },
  curieuse: { pitch: 600, range: 5, glide: 1.26, seconds: 0.08, wobble: 12, wobbleDepth: 0.035 },
  chic: { pitch: 365, range: 2, glide: 1, seconds: 0.075, wobble: 9, wobbleDepth: 0.015 },
  "grande sœur": { pitch: 295, range: 4, glide: 0.95, seconds: 0.105, wobble: 8, wobbleDepth: 0.04 },
};
const PLAIN: Timbre = { pitch: 340, range: 3, glide: 1, seconds: 0.1, wobble: 10, wobbleDepth: 0.03 };
const semitones = (n: number): number => 2 ** (n / 12);
function nameHash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * The voice of one character: its temperament's, moved by its own name by up to three semitones either way
 * and a little faster or slower. The same character always has the same voice.
 */
export function characterTimbre(id: string, temperament?: string): Timbre {
  const base = TEMPERAMENTS[temperament ?? ""] ?? PLAIN,
    h = nameHash(id);
  const shift = ((h >>> 7) % 7) - 3,
    pace = 1 + (((h >>> 15) % 5) - 2) * 0.06;
  return { ...base, pitch: base.pitch * semitones(shift), seconds: base.seconds * pace };
}
/** How unlike two voices are: semitones apart in pitch, plus what their pace and lilt add. 1 is plainly audible. */
export function timbreDistance(a: Timbre, b: Timbre): number {
  return (
    Math.abs(12 * Math.log2(a.pitch / b.pitch)) +
    Math.abs(Math.log2(a.seconds / b.seconds)) * 4 +
    Math.abs(12 * Math.log2(a.glide / b.glide)) * 0.5
  );
}

const VOWELS = "aeiouyàâäéèêëîïôöùûüÿœæ";
/** Where each vowel sits in the mouth, as a lift in semitones: i and é are high and bright, o and u low and round. */
const VOWEL_LIFT: Readonly<Record<string, number>> = {
  i: 4,
  î: 4,
  ï: 4,
  y: 3,
  é: 3,
  è: 2,
  ê: 2,
  e: 1,
  ë: 1,
  a: 0,
  à: 0,
  â: 0,
  ä: 0,
  æ: 1,
  œ: 0,
  o: -2,
  ô: -2,
  ö: -2,
  u: -3,
  ù: -3,
  û: -3,
  ü: -3,
};

/**
 * Cuts a line into the syllables to babble: one per group of vowels, a silent final « e » left out
 * (« porte » is one syllable), each figure counted as one. Punctuation makes no sound, which gives the pauses;
 * it bends what comes before it instead: the voice rises into a question mark, falls into a full stop, and
 * presses on an exclamation. `at` counts graphemes, as the bubble that writes the line does.
 */
export function syllables(text: string): Syllable[] {
  const glyphs = [...new Intl.Segmenter("fr", { granularity: "grapheme" }).segment(text)].map((g) =>
    g.segment.toLowerCase(),
  );
  const isLetter = (g: string | undefined): boolean => !!g && /\p{L}/u.test(g),
    vowelAt = (i: number): boolean => i >= 0 && VOWELS.includes(glyphs[i] ?? "\0");
  // « qu » and « gu » before a vowel: that u is not a vowel of its own (« qui », « guimauve »).
  const mute = (i: number): boolean =>
    glyphs[i] === "u" && (glyphs[i - 1] === "q" || glyphs[i - 1] === "g") && vowelAt(i + 1);
  const sounds = (i: number): boolean => vowelAt(i) && !mute(i);
  const found: Syllable[] = [];
  let wordStart = 0;
  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i]!;
    if (!isLetter(g)) {
      wordStart = i + 1;
      if (/\p{N}/u.test(g)) found.push({ at: i, lift: 0, stress: 0 });
      continue;
    }
    // A syllable starts at the first vowel of each group.
    if (!sounds(i) || (sounds(i - 1) && i > wordStart)) continue;
    let end = i;
    while (sounds(end + 1)) end++;
    // A lone « e » (or « es », « ent ») closing a word that already has a syllable is silent.
    const closes = /^(s|nt)?(?!\p{L})/u.test(glyphs.slice(end + 1, end + 4).join("")),
      silent = g === "e" && end === i && closes && found.some((s) => s.at >= wordStart);
    if (!silent) found.push({ at: i, lift: VOWEL_LIFT[g] ?? 0, stress: 0 });
  }
  // The melody: the last syllable before each mark takes its turn.
  for (let i = 0; i < glyphs.length; i++) {
    const mark = glyphs[i]!;
    if (!"?!.…".includes(mark)) continue;
    const last = [...found].reverse().find((s) => s.at < i);
    if (!last || last.stress) continue;
    if (mark === "?") {
      last.lift += 5;
      last.stress = 1;
    } else if (mark === "!") {
      last.lift += 2;
      last.stress = 2;
    } else {
      last.lift -= 4;
      last.stress = 1;
    }
  }
  return found;
}

/** The loudest a babbled syllable ever gets: at the loudest ambience, an exclamation included. */
const BABBLE_GAIN = 0.06;
/**
 * The sound of one syllable in one voice. `volume` is the village's ambience setting (0 to .25): at zero the
 * village is muted and there is no cue at all. `nth` is the syllable's rank in the line: the melody sways with it.
 */
export function babbleCue(timbre: Timbre, syllable: Syllable, nth: number, volume: number): JellyCue | null {
  if (!(volume > 0)) return null;
  // A slow sway over the line, scaled to the voice's range, on top of the vowel's own height.
  const sway = Math.sin(nth * 1.7) * timbre.range * 0.5,
    lift = clamp(sway + (syllable.lift * timbre.range) / 4, -12, 12);
  const from = timbre.pitch * semitones(lift),
    glide =
      syllable.stress === 1 && syllable.lift > 0
        ? Math.max(timbre.glide, 1.18)
        : syllable.stress === 1
          ? Math.min(timbre.glide, 0.86)
          : timbre.glide;
  return {
    from,
    to: from * glide,
    seconds: timbre.seconds * (syllable.stress ? 1.35 : 1),
    gain: clamp(volume * 0.7 * (syllable.stress === 2 ? 1.3 : 1), 0, BABBLE_GAIN),
    wobble: timbre.wobble,
    wobbleDepth: timbre.wobbleDepth,
  };
}

/**
 * A line being babbled. The bubble that writes the line calls the result each time more of it shows, with the
 * graphemes newly written (`from` included, `to` not); every syllable whose vowel is among them sounds once,
 * in order. Returns how many sounds it asked for: `play` may still refuse one (sound switched off, another sound
 * begun less than 35 ms before). `volume` is read at each call: muting mid-sentence silences the rest.
 */
export function babbler(
  timbre: Timbre,
  text: string,
  volume: () => number,
  play: (cue: JellyCue) => void,
): (from: number, to: number) => number {
  const cut = syllables(text);
  let next = 0;
  return (from, to) => {
    let played = 0;
    // What was written without being heard (a skipped stretch) is not caught up on.
    while (next < cut.length && cut[next]!.at < from) next++;
    for (; next < cut.length && cut[next]!.at < to; next++) {
      const cue = babbleCue(timbre, cut[next]!, next, volume());
      if (cue) {
        play(cue);
        played++;
      }
    }
    return played;
  };
}
