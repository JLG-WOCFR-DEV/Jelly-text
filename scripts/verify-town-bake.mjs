// The mini-town's baked light (scripts/bake-town.py) is complete and consistent with the model.
import { readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { shIrradiance } from "../src/graphics/irradiance-probes.ts";

const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
const glb = readFileSync(new URL("../src/assets/town.glb", import.meta.url));
const gltf = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
const unbaked = gltf.meshes
  .filter((mesh) => mesh.primitives.some((p) => p.attributes.TEXCOORD_1 === undefined))
  .map((mesh) => mesh.name);
assert(!unbaked.length, `every town mesh carries the lightmap UVs (TEXCOORD_1), missing: ${unbaked.join(", ")}`);

const lightmap = statSync(new URL("../src/assets/town-lightmap.webp", import.meta.url)).size;
assert(lightmap > 100_000 && lightmap <= 1_500_000, `the lightmap atlas fits its budget (${lightmap} bytes)`);
const webp = readFileSync(new URL("../src/assets/town-lightmap.webp", import.meta.url));
assert(webp.toString("ascii", 0, 4) === "RIFF" && webp.toString("ascii", 8, 12) === "WEBP", "the lightmap is a WebP");

const probes = JSON.parse(readFileSync(new URL("../src/assets/town-probes.json", import.meta.url), "utf8"));
const layout = JSON.parse(readFileSync(new URL("../assets/town/layout.json", import.meta.url), "utf8"));
assert(probes.grid.nx === 8 && probes.grid.nz === 6 && probes.probes.length === 48, "an 8 x 6 probe grid");
assert(
  probes.grid.x1 === layout.base.hx && probes.grid.z1 === layout.base.hz,
  "the probe grid covers the current town base",
);
const up = [0, 1, 0],
  open = shIrradiance(probes.reference, up);
assert(
  open.every((value) => value > 0.5),
  "the open-sky reference is lit",
);
let darkest = Infinity,
  pinkest = 0;
for (const probe of probes.probes) {
  assert(probe.sh.length === 9 && probe.sh.flat().every(Number.isFinite), "nine finite RGB coefficients per probe");
  assert(probe.y > layout.base.top, "each probe floats above the sugar");
  const e = shIrradiance(probe.sh, up),
    down = shIrradiance(probe.sh, [0, -1, 0]);
  darkest = Math.min(darkest, (e[0] + e[1] + e[2]) / (open[0] + open[1] + open[2]));
  pinkest = Math.max(pinkest, down[0] / Math.max(1e-4, down[1]));
}
assert(darkest > 0.15, `no probe is walled in (darkest ${darkest.toFixed(2)} of open sky)`);
assert(pinkest > 1.25, `the rose river tints the light bounced up from below (red/green ${pinkest.toFixed(2)})`);
console.log(
  `town bake: ${gltf.meshes.length} meshes with lightmap UVs, atlas ${(lightmap / 1e6).toFixed(2)} MB, 48 probes (darkest ${darkest.toFixed(2)}, pinkest ${pinkest.toFixed(2)})`,
);
const night = readFileSync(new URL("../src/assets/town-lightmap-night.webp", import.meta.url));
assert(night.byteLength > 10000 && night.byteLength <= 1_000_000, `night atlas fits 1 MB (${night.byteLength} bytes)`);
const samples = JSON.parse(readFileSync(new URL("../src/assets/town-night-samples.json", import.meta.url), "utf8"));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
assert(
  samples.textureSha256 === sha(night) && samples.modelSha256 === sha(glb),
  "night wall samples, atlas and exported UVs belong to the same bake",
);
console.log(
  "town night pixels: " + execFileSync("python3", ["scripts/verify-night-lightmap.py"], { encoding: "utf8" }).trim(),
);
