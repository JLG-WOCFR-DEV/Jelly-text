import { glassMode } from "../src/services/glass-mode.ts";
import { AdaptiveQualityController, QUALITY_PROFILES, resolvedQuality } from "../src/services/quality.ts";
let assertions = 0;
function assert(ok: unknown, message: string) {
  assertions++;
  if (!ok) throw new Error(message);
}
assert(glassMode("eco") === "lite", "Eco enables opaque glass");
assert(glassMode("balanced") === undefined && glassMode("high") === undefined, "other resolved profiles retain glass");
assert(
  glassMode(resolvedQuality("auto", QUALITY_PROFILES.eco)) === "lite",
  "Auto resolving to Eco also lightens chrome",
);
const adaptive = new AdaptiveQualityController("auto");
assert(glassMode(resolvedQuality("auto", adaptive.getSettings())) === undefined, "initial Auto retains normal glass");
let now = 0;
for (let i = 0; i < 1000; i++) {
  now += 40;
  adaptive.observe(40, now);
}
assert(
  glassMode(resolvedQuality("auto", adaptive.getSettings())) === "lite",
  "actual slow-frame adaptation enables lite glass",
);
adaptive.setMode("auto");
assert(
  glassMode(resolvedQuality("auto", adaptive.getSettings())) === undefined,
  "returning to Auto resets the glass profile",
);
console.log(`verify-glass-lite: ${assertions} assertions passed`);
