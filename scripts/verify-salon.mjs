import { readFile } from "node:fs/promises";
import * as THREE from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { SalonDecor } from "../src/graphics/salon.ts";

let assertions = 0;
function assert(value, message) {
  assertions++;
  if (!value) throw new Error(message);
}
const bytes = await readFile(new URL("../src/assets/salon.glb", import.meta.url));
assert(bytes.byteLength < 600_000, "the authored decor fits a bounded, texture-free download");
const gltf = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, "");
const salon = new SalonDecor(gltf.scene);
const meshes = [];
salon.group.traverse((node) => {
  if (node instanceof THREE.Mesh) meshes.push(node);
});
assert(meshes.length > 5 && meshes.length <= 16, "decor is merged by material instead of one draw per prop");
assert(
  meshes.every((mesh) => mesh.layers.mask === 1),
  "decor stays outside the jelly-only caustic layer",
);
assert(
  meshes.every((mesh) => !mesh.matrixAutoUpdate),
  "static furniture avoids per-frame local transform work",
);
const triangleCount = meshes.reduce(
  (sum, mesh) => sum + (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3,
  0,
);
assert(triangleCount < 20_000, "rounded furniture stays within its triangle budget");
const bounds = new THREE.Box3().setFromObject(salon.group, true);
assert(
  bounds.min.y >= -0.001 && bounds.max.y > 0.4 && bounds.min.z < -0.4,
  `Blender export preserves Y-up room placement behind the play area: ${JSON.stringify({ min: bounds.min.toArray(), max: bounds.max.toArray() })}`,
);
assert(
  meshes.some((mesh) => mesh.material.name === "Sage upholstery"),
  "the authored sofa is present",
);
assert(
  meshes.some((mesh) => mesh.material.name === "Window daylight"),
  "the window is part of the room",
);
assert(
  meshes.every((mesh) => !mesh.material.map),
  "the room needs no external image requests or alpha cards",
);
const geometries = new Set(meshes.map((mesh) => mesh.geometry));
const materials = new Set(meshes.flatMap((mesh) => (Array.isArray(mesh.material) ? mesh.material : [mesh.material])));
let geometryDisposals = 0,
  materialDisposals = 0;
geometries.forEach((geometry) => geometry.addEventListener("dispose", () => geometryDisposals++));
materials.forEach((material) => material.addEventListener("dispose", () => materialDisposals++));
const scene = new THREE.Scene();
scene.add(salon.group);
for (let i = 0; i < 20; i++) {
  salon.setActive(true);
  assert(salon.group.visible, "salon shows on activation");
  salon.setActive(false);
}
assert(geometryDisposals === 0 && materialDisposals === 0, "switching decor reuses resources");
salon.setActive(true);
salon.dispose();
salon.dispose();
salon.setActive(true);
assert(!scene.children.includes(salon.group) && salon.group.children.length === 0, "disposal removes the entire room");
assert(
  geometryDisposals === geometries.size && materialDisposals === materials.size,
  "every shared geometry and material is released once",
);
console.log(
  `verify-salon: ${assertions} assertions passed (${meshes.length} meshes, ${triangleCount} triangles, ${bytes.byteLength} bytes)`,
);
