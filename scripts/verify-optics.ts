import { OPTICAL } from "../src/constants.ts";
import { coreAttenuation, coreGain, jellyDispersion } from "../src/graphics/optics.ts";
import { QUALITY_PROFILES } from "../src/services/quality.ts";

function assert(value: unknown, message: string): void {
  if (!value) throw new Error(message);
}

assert(jellyDispersion("eco") === 0, "eco has no dispersion");
assert(jellyDispersion("balanced") === OPTICAL.dispersion * 0.1, "balanced uses a tenth of the reference dispersion");
assert(jellyDispersion("high") === OPTICAL.dispersion * 0.1, "high stays on the same weak fringe");
assert(jellyDispersion("auto", QUALITY_PROFILES.eco) === 0, "auto at the eco budget drops the fringe");
assert(jellyDispersion("auto", QUALITY_PROFILES.balanced) > 0, "auto at balanced keeps the fringe");
assert(coreGain(0.008) === 1, "the S depth floor does not darken");
assert(coreGain(0.012) === 1, "the darkening curve starts after the thin shell");
const source: [number, number, number] = [0.2, 0.45, 0.86];
const thin = coreAttenuation(source, 0.008);
const thick = coreAttenuation(source, 0.05);
assert(thin[0] === source[0] && thin[2] === source[2], "a thin shell keeps the flavor tint");
assert(thick[2] < thin[2] && thick[0] < thin[0], "a thicker path saturates the core");
console.log("verify-optics: eco achromatic, weak fringe, thickness core");
