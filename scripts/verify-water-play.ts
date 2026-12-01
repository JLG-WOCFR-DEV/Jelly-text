import { PHYS } from "../src/constants.ts";
import { JellyWorld, PADDLE, type BodyEvent } from "../src/physics/world.ts";
import { applyWalk, EXPLORE_SPEED, SWIM } from "../src/explore.ts";
import { inBasin } from "../src/physics/water.ts";
import { stepMood, CALM_MOOD, BATH_FIZZ } from "../src/graphics/mascot-mood.ts";
import { BASIN, submergedFraction } from "../src/physics/water.ts";
import { bodyHalfHeight } from "../src/sdf/field.ts";
import { MoodTracker } from "../src/graphics/mascot-mood.ts";
import { jellyCue, jellyPitch } from "../src/jelly-sound.ts";
import { waterReaction, WaterSoundCadence } from "../src/water-reactions.ts";
import { sceneForUI } from "../src/ui/fixtures.ts";

let assertions = 0;
function assert(value: unknown, message: string): void {
  assertions++;
  if (!value) throw new Error(message);
}
const demo = sceneForUI("waves")!;
assert(demo.waveMachine?.mode === "swell" && demo.floor === "pool", "demo starts with Houle");
assert(
  new Set(demo.objects.filter((o) => o.mascot).map((o) => o.mascotShape)).size === 3 &&
    demo.objects.filter((o) => !o.mascot).length === 1,
  "three shapes and one letter",
);
const moods = new MoodTracker();
moods.step([1], 0, null);
const before = { ...moods.mood(1)! };
moods.stimulate(1, waterReaction({ type: "waveLift", id: 1, intensity: 0.2 }, false)!.stimulus!);
assert(
  moods.mood(1)!.joy > before.joy && moods.mood(1)!.energy > before.energy,
  "real mood API responds joyfully to lift",
);
moods.stimulate(1, waterReaction({ type: "waveHit", id: 1, intensity: 0.8 }, false)!.stimulus!);
assert(moods.mood(1)!.fright > 0.35 && moods.look(1)!.tremble > 0, "strong crest startles via existing impact API");
assert(
  waterReaction({ type: "waveHit", id: 1, intensity: 1 }, true)!.stimulus!.type === "launch",
  "reduced never requests fright",
);
assert(waterReaction({ type: "waterEnter", id: 1 }, false)!.cue === "splash", "water entry selects splash");
const voice = { softness: 0.6, size: 1, mascot: true };
const wave = jellyCue("wave", voice)!,
  splash = jellyCue("splash", voice)!;
assert(wave.from < jellyPitch(voice) && wave.gain < 0.04 && wave.seconds < 0.4, "wave is low, soft and short");
assert(splash.from > splash.to && splash.seconds < 0.2, "splash is a short descending glide");
const cadence = new WaterSoundCadence();
assert(
  cadence.allow(1) && !cadence.allow(1) && !cadence.allow(1.1) && cadence.allow(1.2),
  "simultaneous bodies cannot stack water sounds",
);
assert(cadence.allow(0), "restarted simulation can sound immediately");

const world = new JellyWorld();
world.setBasin(true);
world.setWaveMachine("swell");
const mascot = world.spawnBlob("blueberry", true)!;
mascot.mascot = true;
mascot.cage = mascot.makeCage();
mascot.config.fusionMode = "off";
mascot.px = 0.08;
mascot.pz = 0;
mascot.py = BASIN.level + 0.04;
const letter = world.spawn("A", "yuzu", true)!;
letter.config.size = 0.65;
letter.cage = letter.makeCage();
letter.config.fusionMode = "off";
letter.px = -0.12;
letter.pz = 0.08;
letter.py = 0.17;
const events: BodyEvent[] = [];
world.onBodyEvent = (event) => events.push(event);
const step = (seconds: number) => {
  for (let i = 0; i < Math.round(seconds / PHYS.step); i++) world.step(null, false);
};
step(8);
assert(
  events.some((e) => e.type === "waterEnter" && e.id === letter.id),
  "a falling letter enters the water",
);
assert(
  submergedFraction(letter.toSample()) > 0.1 && submergedFraction(letter.toSample()) < 0.9 && !letter.swallowedBy,
  "letter floats independently before top contact",
);
assert(
  events.some((e) => e.type === "waveLift" || e.type === "waveHit"),
  "live crests emit reactions",
);
// Move the already floating letter over the head, as a user dropping it there.
letter.px = mascot.px;
letter.pz = mascot.pz;
letter.py = mascot.py + bodyHalfHeight(mascot.toSample()) + bodyHalfHeight(letter.toSample()) + 0.005;
letter.vx = letter.vy = letter.vz = 0;
letter.asleep = false;
step(3);
assert(
  events.some((e) => e.type === "gulp" && e.letter === letter.id),
  "existing trySwallow catches the letter at the top in water",
);
assert(
  events.filter((e) => e.type === "swallow" && e.letter === letter.id).length === 1 && letter.slurp >= 0.98,
  "existing swallow completes exactly once",
);
// R3 — playing in the water.
function floatingWorld(machine: "off" | "swell" | "storm" = "off") {
  const world = new JellyWorld();
  world.setBasin(true);
  const mascot = world.spawnBlob("blueberry", true)!;
  mascot.mascot = true;
  mascot.cage = mascot.makeCage();
  mascot.px = 0;
  mascot.pz = 0;
  mascot.py = BASIN.level + 0.018;
  mascot.vx = mascot.vy = mascot.vz = 0;
  if (machine !== "off") world.setWaveMachine(machine);
  return { world, mascot };
}
{
  // Paddling: a calm mascot alone in still water stirs it, deterministically.
  const a = floatingWorld();
  for (let i = 0; i < Math.round(3 * 240); i++) a.world.step(null, false);
  const checkpoint = a.world.snapshot();
  for (let i = 0; i < Math.round(3 * 240); i++) a.world.step(null, false);
  const first = a.world.water!.energy();
  a.world.restore(checkpoint);
  for (let i = 0; i < Math.round(3 * 240); i++) a.world.step(null, false);
  assert(first > 0, "a floating mascot paddles rings into still water");
  assert(a.world.water!.energy() === first, "paddling replays identically from a checkpoint");
  assert(PADDLE.period > 1 && PADDLE.amount < 0.05, "paddling stays a gentle ring");
  const still = floatingWorld();
  for (let i = 0; i < Math.round(6 * 240); i++) still.world.step(null, true);
  assert(still.world.water!.energy() < a.world.water!.energy() * 0.5, "reduced motion does not paddle");
}
{
  // Swimming: slower than walking, and Space is a small hop instead of nothing.
  const walk = { vx: 0, vy: 0, vz: 0, yaw: 0, squashV: 0, asleep: false };
  const swim = { ...walk };
  for (let i = 0; i < 240; i++) {
    applyWalk(walk, { x: 1, z: 0 }, false, true, 1 / 240);
    applyWalk(swim, { x: 1, z: 0 }, false, false, 1 / 240, true);
  }
  assert(
    Math.abs(walk.vx - EXPLORE_SPEED) < 0.02 &&
      swim.vx < EXPLORE_SPEED * SWIM.speed + 0.01 &&
      swim.vx > EXPLORE_SPEED * SWIM.speed * 0.8,
    "swimming is slower than walking",
  );
  const hop = { vx: 0, vy: 0, vz: 0, yaw: 0, squashV: 0, asleep: false };
  applyWalk(hop, { x: 0, z: 0 }, true, false, 1 / 240, true);
  assert(hop.vy > 0.3 && hop.vy < 0.92, "Space hops from the water");
  const { world, mascot } = floatingWorld();
  for (let i = 0; i < 480; i++) world.step(null, false);
  assert(world.swimming(mascot), "a floating mascot is swimming");
}
{
  // Afloat, a letter drifting against her front or side is eaten; one behind her is not.
  const eat = (dx: number, dz: number) => {
    const { world, mascot } = floatingWorld();
    for (let i = 0; i < 240; i++) world.step(null, false);
    const letter = world.spawn("O", "lemon", true)!;
    letter.px = mascot.px + dx;
    letter.pz = mascot.pz + dz;
    letter.py = BASIN.level + 0.02;
    letter.vx = -dx * 1.5;
    letter.vz = -dz * 1.5;
    letter.vy = 0;
    const seen: BodyEvent[] = [];
    world.onBodyEvent = (e) => seen.push(e);
    for (let i = 0; i < 720; i++) world.step(null, false);
    return seen.some((e) => e.type === "gulp");
  };
  assert(eat(0, 0.085), "a letter drifting into her face is eaten");
  assert(eat(0.09, 0), "a letter drifting against her side is eaten");
  assert(!eat(0, -0.09), "a letter bumping her back is not eaten");
}
{
  // The letter bath: she eats at least one letter within 30 s of swell, nothing escapes.
  const doc = sceneForUI("bath")!;
  assert(
    doc.floor === "pool" && doc.waveMachine?.mode === "swell" && doc.text === "JELLY",
    "the bath floats JELLY on a swell",
  );
  const world = new JellyWorld();
  world.setBasin(true);
  world.configureDefaults({ ...doc.defaults.parameters, ...doc.defaults.geometry, fusionMode: doc.fusionMode });
  for (const o of doc.objects) {
    const body = o.char === "blob" ? world.spawnBlob(o.flavor, true)! : world.spawn(o.char, o.flavor, true)!;
    body.mascot = o.mascot === true;
    if (body.mascot) body.cage = body.makeCage();
    world.configure({ ...o.parameters, ...o.geometry, fusionMode: doc.fusionMode }, [body.id]);
    [body.px, body.py, body.pz] = o.position;
    body.scale = 1;
  }
  world.setWaveMachine("swell");
  const seen: BodyEvent[] = [];
  world.onBodyEvent = (e) => seen.push(e);
  for (let i = 0; i < 30 * 240; i++) world.step(null, false);
  assert(
    seen.some((e) => e.type === "swallow"),
    "the bath feeds her within 30 s",
  );
  assert(
    world.bodies.every((body) => inBasin(body.px, body.pz)),
    "no letter leaves the basin",
  );
}
{
  // Bathing moods: calm water pleases, a long storm wears her out; bubbles rise faster.
  let calm = CALM_MOOD,
    storm = CALM_MOOD;
  for (let i = 0; i < 600; i++) {
    calm = stepMood(calm, 0.1, false, "calm");
    storm = stepMood(storm, 0.1, false, "storm");
  }
  assert(
    calm.joy > CALM_MOOD.joy + 0.1 && storm.energy < 0.2 && storm.joy < calm.joy,
    "calm water pleases, a storm tires",
  );
  const tracker = new MoodTracker();
  tracker.step([4], 1, null, () => "calm");
  const dry = new MoodTracker();
  dry.step([4], 1, null);
  assert(tracker.rise(4) - dry.rise(4) > BATH_FIZZ * 0.9, "bubbles rise faster while bathing");
}
console.log(
  JSON.stringify({
    kind: "water-play-verification",
    assertions,
    waveEvents: events
      .filter((e) => ["waveLift", "waveHit", "waterEnter", "gulp", "swallow"].includes(e.type))
      .map((e) => e.type),
  }),
);
