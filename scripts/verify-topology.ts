import { MESH, SMOOTH } from "../src/constants.ts";
import { srgbChannelToLinear, FLAVOR_OPTICS, type BodySample } from "../src/sdf/field.ts";
import {
  shouldBreak,
  shouldMerge,
  pairDistance,
  neckSdf,
  taffyRadius,
  canFuseIdentities,
} from "../src/sdf/topology.ts";
import { DEFAULT_FLAVOR } from "../src/flavors.ts";

function body(id: number, x: number, extras: Partial<BodySample> = {}): BodySample {
  return {
    id,
    char: "blob",
    flavor: DEFAULT_FLAVOR,
    px: x,
    py: 0.034,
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
    fusion: 1,
    radius: 0.034,
    ...extras,
  };
}

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

const closeA = body(1, 0);
const closeB = body(2, 0.03);
assert(shouldMerge(closeA, closeB), "overlapping blobs merge");
assert(canFuseIdentities({ mascot: true }, { mascot: undefined }), "a mascot can fuse with a drop");
assert(canFuseIdentities({ mascot: true }, { mascot: true }), "two mascots may join; each keeps its own face");

const farA = body(1, 0);
const farB = body(2, 0.22, { fusion: 0 });
assert(!shouldMerge(farA, farB), "distant blobs do not merge");
assert(pairDistance(farA, farB) > farA.radius + farB.radius, "far pair distance");

const neckBodies = [farA, farB];
const neck = neckSdf(farA, farB, neckBodies);
assert(neck > SMOOTH.neckBreak, "thin or absent neck is breakable");
assert(shouldBreak(farA, farB, neckBodies), "pulled pair with thin neck splits");

const melted = [closeA, closeB];
assert(!shouldBreak(closeA, closeB, melted), "still-overlapping pair does not split");

const tethered = taffyRadius(farA, farB, 0.04);
const realTether = {
  a: farA.id,
  b: farB.id,
  ax: farA.px,
  ay: farA.py,
  az: farA.pz,
  bx: farB.px,
  by: farB.py,
  bz: farB.pz,
  radius: tethered,
  flavorA: farA.flavor,
  flavorB: farB.flavor,
};
assert(
  shouldBreak(farA, farB, neckBodies, [realTether]),
  "stretched pair breaks with its actual visible tether present",
);
assert(
  tethered >= MESH.cell && tethered < Math.min(farA.radius, farB.radius),
  "taffy stays thicker than one mesh cell",
);
const midPull = taffyRadius(body(1, 0), body(2, 0.09), 0.05);
assert(midPull > MESH.cell * 1.4, "a moderate stretch still has a tessellatable neck");

assert(srgbChannelToLinear(0) === 0 && srgbChannelToLinear(1) === 1, "sRGB black and white endpoints");
assert(
  Math.abs(srgbChannelToLinear(0.5) - 0.21404114048223255) < 1e-12,
  "sRGB middle gray linearizes to known reference",
);
assert(Math.abs(srgbChannelToLinear(0.04045) - 0.0031308049535603713) < 1e-12, "sRGB linear toe boundary");
assert(
  FLAVOR_OPTICS.lime.color[0] < 234 / 255 && FLAVOR_OPTICS.lime.color[1] === 1,
  "cached material colour uses linear RGB",
);
console.log("verify-topology: ok");
