import { smin, sminBlend, sdCapsule2, sdCapsule3, sdSphere } from "../src/sdf/ops.ts";
import { getGlyph } from "../src/sdf/glyphs.ts";
import { glyphSdfUnit, raycastField, type BodySample } from "../src/sdf/field.ts";
import { DEFAULT_FLAVOR } from "../src/flavors.ts";
import { BLOB_RADIUS } from "../src/constants.ts";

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

console.log("verify-sdf: ok");
