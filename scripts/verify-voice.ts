// Plan 020, C5: the babbled voice. Each villager has a timbre of its own; a line is cut into syllables, each
// sounded once as the bubble writes it; and a village whose ambience is at zero says nothing.
import { babbleCue, babbler, characterTimbre, syllables, timbreDistance, type JellyCue } from "../src/jelly-sound.ts";
import { VILLAGERS } from "#sim/residents.ts";
import { LINES } from "#sim/lines.ts";
let assertions = 0;
function assert(ok: unknown, message: string): asserts ok {
  assertions++;
  if (!ok) throw new Error(message);
}
const near = (a: number, b: number, e = 1e-9) => Math.abs(a - b) <= e;

// 1. Ten villagers, ten voices.
const voices = VILLAGERS.map((v) => ({ id: v.id, name: v.name, timbre: characterTimbre(v.id, v.personality) }));
assert(voices.length === 10, "the village has ten residents");
let closest = { d: Infinity, pair: "" };
for (let i = 0; i < voices.length; i++)
  for (let j = i + 1; j < voices.length; j++) {
    const d = timbreDistance(voices[i]!.timbre, voices[j]!.timbre);
    if (d < closest.d) closest = { d, pair: `${voices[i]!.name} / ${voices[j]!.name}` };
  }
// Two semitones is the step between two neighbouring notes of a scale: nobody confuses them.
assert(
  closest.d >= 2,
  `ten distinct timbres: the two closest voices are ${closest.d.toFixed(2)} apart (${closest.pair})`,
);
for (const v of voices) {
  assert(
    JSON.stringify(characterTimbre(v.id, VILLAGERS.find((x) => x.id === v.id)!.personality)) ===
      JSON.stringify(v.timbre),
    `${v.name} always has the same voice`,
  );
  assert(
    v.timbre.pitch >= 120 && v.timbre.pitch <= 700 && v.timbre.seconds >= 0.05 && v.timbre.seconds <= 0.16,
    `${v.name} speaks in a voice's range, at a talking pace (${v.timbre.pitch.toFixed(0)} Hz, ${(v.timbre.seconds * 1000).toFixed(0)} ms)`,
  );
}
// Two grumps, two athletes: the temperament is shared, the voice is not.
const twins = (a: string, b: string) =>
  timbreDistance(voices.find((v) => v.id === a)!.timbre, voices.find((v) => v.id === b)!.timbre);
assert(
  twins("reglisse", "calisson") >= 2 && twins("praline", "chouquette") >= 2,
  "two residents of one temperament do not sound alike",
);
assert(
  characterTimbre("someone", "unknown temper").pitch > 0 &&
    timbreDistance(characterTimbre("a"), characterTimbre("a")) === 0,
  "a character without a known temperament still has a voice",
);

// 2. Syllables, as French is said.
const said = (text: string) =>
  syllables(text)
    .map((s) => [...new Intl.Segmenter("fr", { granularity: "grapheme" }).segment(text)].map((g) => g.segment)[s.at])
    .join("");
const count = (text: string) => syllables(text).length;
assert(
  count("Bonjour") === 2 && count("guimauve") === 2 && count("porte") === 1 && count("La porte est ouverte.") === 5,
  "one syllable per group of vowels; a final e is silent",
);
assert(
  said("Qui a mangé les gâteaux ?") === "iaaéeâe" && count("Quelle belle journée") === 4,
  "the u of qu and gu is not a vowel of its own",
);
assert(
  count("mes amies parlent") === 4 && count("je le sais") === 3 && count("de") === 1,
  "« es » and « ent » close a word silently, but a word of one syllable keeps it",
);
assert(
  count("3 pépites") === 3 && count("…") === 0 && count("") === 0 && count("Hmm !") === 0,
  "a figure is a syllable; punctuation and a word without a vowel make no sound",
);
const melody = syllables("Tu viens ? Oui ! Bien.");
assert(
  melody.length === 4 &&
    melody[1]!.stress === 1 &&
    melody[1]!.lift > melody[0]!.lift &&
    melody[2]!.stress === 2 &&
    melody[3]!.stress === 1 &&
    melody[3]!.lift < syllables("Bien")[0]!.lift,
  "the voice rises into a question, presses on an exclamation, falls into a full stop",
);
assert(
  syllables("Ça, c’est l’été 🍬 à Noël").every((s, n, all) => n === 0 || s.at > all[n - 1]!.at) &&
    said("l’été 🍬 à") === "ééà",
  "syllables come in order, placed in graphemes like the bubble's writing",
);

// 3. One syllable's sound. Muted at zero ambience, and never louder than the gel's own sounds.
const voice = voices[0]!.timbre,
  plain = { at: 0, lift: 0, stress: 0 };
assert(
  babbleCue(voice, plain, 0, 0) === null &&
    babbleCue(voice, plain, 0, -1) === null &&
    babbleCue(voice, plain, 0, NaN) === null,
  "at zero ambience there is no sound at all",
);
const usual = babbleCue(voice, plain, 0, 0.05)!,
  loud = babbleCue(voice, plain, 0, 0.25)!;
assert(
  near(usual.gain, 0.035) && loud.gain <= 0.06 && loud.gain > usual.gain,
  "the voice follows the ambience setting, up to a ceiling",
);
// The ceiling holds for the loudest thing a voice does: an exclamation at the loudest setting (review by Codex).
const shout = { at: 0, lift: 2, stress: 2 };
let loudest = 0;
for (const level of [0.05, 0.12, 0.2, 0.25])
  for (const v of voices) loudest = Math.max(loudest, babbleCue(v.timbre, shout, 0, level)!.gain);
assert(
  loudest <= 0.06 + 1e-12 && near(babbleCue(voice, shout, 0, 0.05)!.gain, 0.0455),
  `no syllable is ever louder than the ceiling, an exclamation included (${loudest})`,
);
const asks = babbleCue(voice, { at: 0, lift: 5, stress: 1 }, 0, 0.05)!,
  ends = babbleCue(voice, { at: 0, lift: -4, stress: 1 }, 0, 0.05)!,
  shouts = babbleCue(voice, { at: 0, lift: 2, stress: 2 }, 0, 0.05)!;
assert(
  asks.to > asks.from * 1.15 && ends.to < ends.from * 0.9 && shouts.gain > usual.gain && asks.seconds > usual.seconds,
  "a question lilts up, a full stop drops, an exclamation is louder, and each lingers",
);
// Every line every villager can say, in its own voice: something to hear, in a sensible range.
let lines = 0,
  heard = 0,
  lowest = Infinity,
  highest = 0,
  longest = 0;
for (const v of voices)
  for (const line of LINES[v.id]) {
    const cut = syllables(line);
    lines++;
    heard += cut.length;
    assert(cut.length >= 1, `${v.name} has something to babble in « ${line} »`);
    cut.forEach((s, n) => {
      const cue = babbleCue(v.timbre, s, n, 0.05)!;
      lowest = Math.min(lowest, cue.from, cue.to);
      highest = Math.max(highest, cue.from, cue.to);
      longest = Math.max(longest, cue.seconds);
    });
  }
assert(
  lowest >= 90 && highest <= 1400 && longest <= 0.25,
  `all ${lines} lines stay in a voice's range (${lowest.toFixed(0)} to ${highest.toFixed(0)} Hz, ${(longest * 1000).toFixed(0)} ms at most)`,
);

// 4. A line babbled as its bubble writes it, 24 ms a grapheme.
const line = LINES[voices[1]!.id][0]!,
  total = syllables(line).length,
  glyphs = [...new Intl.Segmenter("fr", { granularity: "grapheme" }).segment(line)].length;
const write = (volume: () => number, stop = glyphs) => {
  const cues: JellyCue[] = [],
    babble = babbler(voices[1]!.timbre, line, volume, (cue) => cues.push(cue));
  let played = 0;
  for (let shown = 0; shown < stop; shown++) played += babble(shown, shown + 1);
  return { cues, played };
};
const whole = write(() => 0.05);
assert(
  whole.played === total && whole.cues.length === total && total >= 3,
  `each syllable sounds once as the line is written (${total})`,
);
assert(write(() => 0).played === 0, "at zero ambience the line is written in silence");
const half = write(() => 0.05, Math.floor(glyphs / 2));
assert(half.played > 0 && half.played < total, "a line skipped half way stops babbling there");
let level = 0.05;
const hushed = (() => {
  const cues: JellyCue[] = [],
    babble = babbler(
      voices[1]!.timbre,
      line,
      () => level,
      (cue) => cues.push(cue),
    );
  for (let shown = 0; shown < glyphs; shown++) {
    if (shown === Math.floor(glyphs / 2)) level = 0;
    babble(shown, shown + 1);
  }
  return cues.length;
})();
assert(hushed === half.played, "muting in the middle of a sentence silences the rest");
// A slow frame writes several graphemes at once: their syllables all sound, none twice, none caught up on later.
{
  const cues: JellyCue[] = [],
    babble = babbler(
      voices[1]!.timbre,
      line,
      () => 0.05,
      (cue) => cues.push(cue),
    );
  let played = 0;
  for (let shown = 0; shown < glyphs; shown += 5) played += babble(shown, Math.min(glyphs, shown + 5));
  assert(played === total, "written in bursts, the line has the same syllables");
  const late = babbler(
    voices[1]!.timbre,
    line,
    () => 0.05,
    () => {},
  );
  assert(
    late(Math.floor(glyphs / 2), glyphs) === total - half.played && late(0, glyphs) === 0,
    "what was written unheard is not caught up on",
  );
}
// The synthesiser spaces its sounds 35 ms apart: syllables come slower than that.
const pace = (glyphs / total) * 24;
assert(pace >= 35, `syllables are ${pace.toFixed(0)} ms apart on average, more than the synthesiser's 35 ms`);

console.log(
  `verify-voice: ${assertions} assertions passed; ten timbres, the closest two ${closest.d.toFixed(2)} apart (${closest.pair}); ${lines} lines, ${heard} syllables, ${lowest.toFixed(0)}–${highest.toFixed(0)} Hz`,
);
