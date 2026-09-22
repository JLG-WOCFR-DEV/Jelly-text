import { PHYS } from "../src/constants.ts";
import { DEFAULT_FLAVOR } from "../src/flavors.ts";
import { FaceController, faceCuesFromBody } from "../src/graphics/expression.ts";
import { JellyWorld, resetPhysicsIds } from "../src/physics/world.ts";
import { bodyHalfHeight } from "../src/sdf/field.ts";
import { ReplayClock } from "../src/services/recording.ts";
import { MUTE_EXTRACT_NOTE, MUTE_EXTRACT_SCENE, createWoodWitnessClip, exportWoodWitness } from "../src/services/mute-extract.ts";

function assert(value: unknown, message: string): void {
  if (!value) throw new Error(message);
}

const clip = createWoodWitnessClip();
const mascot = clip.scene.objects[0];
assert(clip.scene.floor === "wood", "the witness stands on wood");
assert(clip.scene.fusionMode === "off", "the witness does not fuse");
assert(clip.scene.quality === "high", "the witness uses the high look");
assert(mascot?.char === "blob" && mascot.mascot === true && mascot.flavor === DEFAULT_FLAVOR, "one blueberry mascot");
assert(clip.scene.objects.length === 1, "the witness is a single object");
assert(clip.events.length === 1 && clip.events[0]?.intent.type === "bounce" && clip.events[0].atMs === 180, "one bounce at 180 ms");
assert(clip.durationMs === 1600 && clip.events[0]!.atMs < clip.durationMs && clip.loop === false, "the bounce stays inside the mute clip");
assert(!/vidéo pour/i.test(MUTE_EXTRACT_NOTE) && !/video for/i.test(MUTE_EXTRACT_NOTE), "the note does not claim a video");

resetPhysicsIds();
const world = new JellyWorld();
world.configure({ fusionMode: "off" });
const body = world.spawnBlob(DEFAULT_FLAVOR, true)!;
body.mascot = true;
body.cage = body.makeCage();
body.py = bodyHalfHeight(body.toSample()) + 0.002;
body.px = 0;
body.pz = 0;
for (let i = 0; i < 80; i++) world.step(null, false);
body.impactAge = 1;
body.vx = 0;
body.vy = 0;
body.vz = 0;

const face = new FaceController(mascot!.id);
const seen: string[] = [];
let sim = 0;
let accumulator = 0;
const clock = new ReplayClock(clip, {
  apply(intent) {
    if (intent.type === "bounce") world.bounce([body.id]);
  },
  step(seconds) {
    accumulator += seconds;
    while (accumulator >= PHYS.step - 1e-10) {
      world.step(null, false);
      accumulator -= PHYS.step;
      sim += PHYS.step;
      face.step(faceCuesFromBody(body.toSample(), sim, false), PHYS.step);
      if (seen.at(-1) !== face.situation) seen.push(face.situation);
    }
  },
});
await clock.advanceTo(clip.durationMs);
const lift = seen.indexOf("lift");
const impact = seen.indexOf("impact");
const joy = seen.indexOf("joy");
assert(lift >= 0 && impact > lift && joy > impact, `the face follows lift, impact, then joy (${seen.join(" → ")})`);

const png = new Blob([Uint8Array.from([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137,
  0, 0, 0, 10, 73, 68, 65, 84, 120, 156, 99, 0, 1, 0, 0, 5, 0, 1, 13, 10, 45, 180, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
])], { type: "image/png" });
const exported = await exportWoodWitness({
  capture: async () => png,
});
const frameCount = Math.ceil(clip.durationMs * 30 / 1000) + 1;
assert(exported.blob.type === "application/zip" && exported.blob.size > 0 && exported.blob.size < 256 * 1024 * 1024, "the PNG archive stays under 256 MiB");
assert(exported.manifest.format === "jelly-png-sequence" && exported.manifest.version === 1 && exported.manifest.loop === false, "the manifest stays a still sequence");
assert(exported.manifest.medium === "png-sequence" && exported.manifest.sceneId === MUTE_EXTRACT_SCENE, "the wood witness is named on the manifest");
assert(exported.manifest.note === MUTE_EXTRACT_NOTE && exported.manifest.frameCount === frameCount, "frame count matches the clip clock");
assert(!/vidéo pour/i.test(exported.manifest.note ?? "") && !/video for/i.test(exported.manifest.note ?? ""), "the archive does not claim a video");
console.log("verify-mute: wood witness, face order, png archive");
