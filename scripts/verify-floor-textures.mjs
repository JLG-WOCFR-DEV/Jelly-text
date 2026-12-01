import { readFile } from "node:fs/promises";
import * as THREE from "three/webgpu";
import { FLOOR_MAPS, FLOOR_MATERIALS, loadFloorTextures } from "../src/graphics/floor-textures.ts";
import { createTable } from "../src/graphics/table.ts";
import { CausticField } from "../src/graphics/caustics.ts";

let assertions = 0;
function assert(value, message) {
  assertions++;
  if (!value) throw new Error(message);
}
const urls = Object.fromEntries(
  FLOOR_MATERIALS.map((material) => [
    material,
    Object.fromEntries(FLOOR_MAPS.map((map) => [map, `${material}-${map}`])),
  ]),
);
const loaded = [];
const disposals = new Map();
const make = () => {
  const value = new THREE.Texture();
  disposals.set(value, 0);
  value.addEventListener("dispose", () => disposals.set(value, disposals.get(value) + 1));
  loaded.push(value);
  return value;
};
const textures = await loadFloorTextures(urls, async () => make());
assert(loaded.length === 8, "each material loads a complete PBR map set");
for (const material of FLOOR_MATERIALS)
  for (const map of FLOOR_MAPS) {
    const value = textures.maps[material][map];
    assert(
      value.colorSpace === (map === "color" ? THREE.SRGBColorSpace : THREE.NoColorSpace),
      `${material}/${map}: only color is decoded from sRGB`,
    );
    assert(
      value.wrapS === THREE.RepeatWrapping && value.wrapT === THREE.RepeatWrapping,
      `${material}/${map}: seamless repeats in both directions`,
    );
    assert(
      value.generateMipmaps && value.minFilter === THREE.LinearMipmapLinearFilter && value.anisotropy === 4,
      `${material}/${map}: grazing angles use filtered mipmaps`,
    );
  }
const caustics = new CausticField();
const table = createTable(caustics, textures);
const scene = new THREE.Scene();
scene.add(table.mesh);
const geometry = table.mesh.geometry,
  material = table.mesh.material;
let geometryDisposals = 0,
  materialDisposals = 0;
geometry.addEventListener("dispose", () => geometryDisposals++);
material.addEventListener("dispose", () => materialDisposals++);
assert(
  material.isMeshPhysicalNodeMaterial &&
    material.colorNode &&
    material.normalNode &&
    material.roughnessNode &&
    material.aoNode,
  "the physical material uses all four PBR channels",
);
assert(
  material.emissiveNode && table.mesh.receiveShadow && table.mesh.layers.mask === 1,
  "caustics and lighting survive the new surface",
);
assert(table.mesh.position.y === -0.0004, "the physical floor stays aligned with existing contacts and grabs");
for (let i = 0; i < 10; i++) for (const kind of ["plain", "salon", "wood", "ceramic"]) table.setKind(kind);
assert(
  loaded.every((value) => disposals.get(value) === 0),
  "switching floors reuses loaded maps",
);
table.dispose();
table.dispose();
textures.dispose();
caustics.dispose();
assert(
  loaded.every((value) => disposals.get(value) === 1),
  "all eight maps are released exactly once",
);
assert(
  geometryDisposals === 1 && materialDisposals === 1 && !scene.children.includes(table.mesh),
  "the table releases geometry, material and scene membership exactly once",
);

// Failed startup must clean up even maps which arrive after another map fails.
const partial = [];
let rejectObserved = false;
try {
  await loadFloorTextures(urls, async (url) => {
    if (url === "travertine-normal") {
      rejectObserved = true;
      throw new Error("injected missing asset");
    }
    await Promise.resolve();
    const value = make();
    partial.push(value);
    return value;
  });
  assert(false, "injected failure should reject");
} catch (error) {
  assert(rejectObserved && error.cause?.message === "injected missing asset", "startup reports the real loading error");
}
assert(
  partial.length === 7 && partial.every((value) => disposals.get(value) === 1),
  "late successful loads after failure leave no orphan textures",
);

function webpSize(bytes) {
  assert(
    bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP",
    "asset is a valid WebP container",
  );
  const format = bytes.toString("ascii", 12, 16);
  if (format === "VP8L") {
    const bits = bytes.readUInt32LE(21);
    return [1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff)];
  }
  if (format === "VP8 ") return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
  if (format === "VP8X") return [1 + bytes.readUIntLE(24, 3), 1 + bytes.readUIntLE(27, 3)];
  throw new Error(`Unknown WebP format: ${format}`);
}
let downloadBytes = 0;
for (const material of FLOOR_MATERIALS)
  for (const map of FLOOR_MAPS) {
    const bytes = await readFile(new URL(`../src/assets/floors/${material}-${map}.webp`, import.meta.url));
    const [width, height] = webpSize(bytes);
    assert(width === 1024 && height === 1024, `${material}/${map}: the complete map set shares a 1K resolution`);
    downloadBytes += bytes.byteLength;
  }
assert(downloadBytes < 1_600_000, "the complete floor library stays below a 1.6 MB download budget");
console.log(`verify-floor-textures: ${assertions} assertions passed (${downloadBytes} bytes, 8 × 1024² maps)`);
