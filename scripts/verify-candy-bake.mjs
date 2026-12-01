import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
const read = (name) => readFileSync(new URL(`../src/assets/${name}`, import.meta.url));
const glb = read("candy.glb"),
  gltf = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
assert(
  glb.length <= 1_200_000 && gltf.meshes.length === 8,
  "Candy keeps its existing download budget and eight material meshes",
);
assert(
  gltf.meshes.every((m) => m.primitives.every((p) => p.attributes.TEXCOORD_1 !== undefined)),
  "every Candy mesh has the common day/night UV set",
);
for (const suffix of ["", "-night"]) {
  const map = read(`candy-lightmap${suffix}.webp`);
  assert(map.length > 10_000 && map.length <= 1_000_000, `Candy ${suffix || "day"} atlas fits 1 MB`);
  assert(map.toString("ascii", 0, 4) === "RIFF" && map.toString("ascii", 8, 12) === "WEBP", "the atlas is a real WebP");
}
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex"),
  manifest = JSON.parse(read("candy-night-samples.json").toString());
assert(
  manifest.modelSha256 === sha(glb) && manifest.textureSha256 === sha(read("candy-lightmap-night.webp")),
  "the Candy night samples, atlas and model share one bake",
);
console.log(
  "candy night pixels: " +
    execFileSync("python3", ["scripts/verify-night-lightmap.py", "--decor", "candy"], { encoding: "utf8" }).trim(),
);
