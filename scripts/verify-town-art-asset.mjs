import { readFileSync } from "node:fs";
const bytes = readFileSync(new URL("../src/assets/town-details.glb", import.meta.url));
const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
function assert(ok, message) {
  if (!ok) throw new Error(message);
}
assert(bytes.length < 500_000 && gltf.meshes.length <= 12, "The supplemental GLB fits its download and draw budgets");
assert(
  gltf.materials.some((m) => (m.extras?.da_role ?? m.name) === "DA gummy bear"),
  "The exported model contains the gummy bear material",
);
assert(
  gltf.extensionsRequired.includes("KHR_draco_mesh_compression"),
  "The new model uses the existing local Draco decoder",
);
const triangles = gltf.meshes.flatMap((m) => m.primitives).reduce((n, p) => n + gltf.accessors[p.indices].count / 3, 0);
assert(triangles <= 40000, "The supplemental surface fits 40,000 triangles");
console.log(`Town DA asset: ${bytes.length} bytes, ${gltf.meshes.length} meshes, ${triangles} triangles`);
