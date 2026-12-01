import { smin, sminBlend, sdCapsule2, sdCapsule3, sdSphere } from "../src/sdf/ops.ts";
import { getGlyph } from "../src/sdf/glyphs.ts";
import { bodySdf, glyphSdfUnit, raycastField, type BodySample } from "../src/sdf/field.ts";
import {
  sdMascotDrop,
  mascotDropBounds,
  mascotDropRadius,
  MASCOT_DROP,
  yawWorldXZ,
  unyawWorldXZ,
} from "../src/sdf/mascot-profile.ts";
import { FIELD_WGSL } from "../src/sdf/gpu-field.ts";
import { DEFAULT_FLAVOR } from "../src/flavors.ts";
import { BLOB_RADIUS, LETTER } from "../src/constants.ts";

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

assert(Math.abs(smin(0.2, 0.2, 0.1) - (0.2 - 0.025)) < 1e-6, "smin equal values pull inward");
assert(smin(0.12, 0.1, 0.08) < Math.min(0.12, 0.1) - 1e-6, "smin is below min when blending");
assert(smin(1, 2, 0) === 1, "k=0 is hard min");

const mid = sminBlend(0.3, 0.3, 0.1);
assert(Math.abs(mid.t - 0.5) < 1e-6, "equal distances blend 50/50");
assert(sminBlend(0.01, 0.4, 0.05).t < 0.2, "closer field dominates blend");

assert(Math.abs(sdCapsule2(0, 0, 0, 0, 1, 0, 0.1) + 0.1) < 1e-6, "point on capsule axis");
assert(sdSphere(0, 0, 0, 0.2) < 0, "sphere origin is inside");
assert(Math.abs(sdCapsule3(0, 0, 0, -1, 0, 0, 1, 0, 0, 0.1) + 0.1) < 1e-6, "point on 3d capsule axis");

const glyph = getGlyph("J");
assert(glyph.kind === "letter", "J is a letter");
assert(glyphSdfUnit(0.18, 0.25, 0, glyph) < 0, "J stem is solid");
assert(glyphSdfUnit(-0.24, 0.2, 0, glyph) > 0, "J left of the stem stays open");
assert(glyphSdfUnit(-0.12, -0.28, 0, glyph) < 0, "J hook is solid");
assert(glyphSdfUnit(1.5, 0, 0, glyph) > 0, "far from J is empty");

const blob = getGlyph("blob");
assert(blob.kind === "blob", "blob glyph");
assert(glyphSdfUnit(0, 0, 0, blob) < 0, "blob center is inside");

const sample: BodySample = {
  id: 1,
  char: "blob",
  flavor: DEFAULT_FLAVOR,
  px: 0,
  py: BLOB_RADIUS,
  pz: 0,
  squash: 1,
  scale: 1,
  slurp: 0,
  grabbing: false,
  grabLocalX: 0,
  grabLocalY: 0,
  grabLocalZ: 0,
  grabDispX: 0,
  grabDispY: 0,
  grabDispZ: 0,
  fusion: 0,
  radius: BLOB_RADIUS * 1.15,
};
const ox = 0.14;
const oy = 0.17;
const oz = 0.3;
const len = Math.hypot(ox, oy - sample.py, oz);
const pick = raycastField(ox, oy, oz, -ox / len, -(oy - sample.py) / len, -oz / len, [sample]);
assert(pick !== null && pick.nearest === 1, "camera ray hits the blob");

const r = BLOB_RADIUS / LETTER.height;
assert(sdMascotDrop(0, 0, 0) < 0, "mascot drop centre is inside");
assert(sdMascotDrop(0, mascotDropBounds()[1] + 0.05, 0) > 0, "above the tip is empty");
assert(sdMascotDrop(0, mascotDropBounds()[0] - 0.05, 0) > 0, "below the flattened base is empty");
assert(sdMascotDrop(0, mascotDropBounds()[0] + 0.02, 0) < 0, "the flattened base still has volume");
assert(sdMascotDrop(0, mascotDropBounds()[1] - 0.02, 0) < 0, "the soft tip is solid");
for (let i = 1; i < 40; i++) {
  const y = mascotDropBounds()[0] + ((mascotDropBounds()[1] - mascotDropBounds()[0]) * i) / 40;
  assert(sdMascotDrop(0, y, 0) < 0, "the drop stays one volume along its axis");
}
const belly = sdMascotDrop(0.55 * r, 0, 0);
const tip = sdMascotDrop(0.55 * r, 0.55 * r, 0);
assert(belly < tip, "the tip is narrower than the belly");
const baseY = mascotDropBounds()[0] + 0.12 * r;
const tipY = mascotDropBounds()[1] - 0.08 * r;
const wide = 0.5 * r;
assert(sdMascotDrop(wide, baseY, 0) < 0, "the flattened base stays wide");
assert(sdMascotDrop(wide, tipY, 0) > 0, "the same radius misses the tip");
assert(sdMascotDrop(-wide, baseY, 0) < 0, "the drop is one volume, not two lobes");
assert(
  FIELD_WGSL.includes(String(MASCOT_DROP.taperMin)) && FIELD_WGSL.includes(String(MASCOT_DROP.rx)),
  "GPU drop interpolates the shared profile",
);
const [yx, yz] = yawWorldXZ(0, 0.02, Math.PI / 2);
assert(Math.abs(yx - 0.02) < 1e-9 && Math.abs(yz) < 1e-9, "yaw +π/2 turns local +Z toward +X");
const [ix, iz] = unyawWorldXZ(yx, yz, Math.PI / 2);
assert(Math.abs(ix) < 1e-9 && Math.abs(iz - 0.02) < 1e-9, "unyaw inverts yawWorldXZ");
const mascotBody: BodySample = {
  ...sample,
  mascot: true,
  py: -mascotDropBounds()[0] * LETTER.height,
  radius: Math.max(mascotDropRadius(), Math.max(-mascotDropBounds()[0], mascotDropBounds()[1])) * LETTER.height * 1.15,
};
const mascotLen = Math.hypot(ox, oy - mascotBody.py, oz);
const mascotPick = raycastField(ox, oy, oz, -ox / mascotLen, -(oy - mascotBody.py) / mascotLen, -oz / mascotLen, [
  mascotBody,
]);
assert(mascotPick !== null && mascotPick.nearest === 1, "camera ray hits the mascot drop");
assert(bodySdf(mascotBody.px, mascotBody.py, mascotBody.pz, mascotBody) < 0, "mascot body SDF matches the drop");

console.log("verify-sdf: ok");
