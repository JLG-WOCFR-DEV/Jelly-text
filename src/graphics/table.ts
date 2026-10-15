import * as THREE from "three/webgpu";
import { float, mix, normalMap, positionWorld, sin, texture, uniform, vec2, vec3 } from "three/tsl";

import type { CausticField } from "./caustics.ts";
import type { FloorKind } from "../app/types.ts";
import type { FloorTextures } from "./floor-textures.ts";

export function createTable(caustics: CausticField, textures: FloorTextures): {
  mesh: THREE.Mesh;
  dispose: () => void;
  setKind: (kind: FloorKind) => void;
} {
  const floorKind = uniform(2);
  const geometry = new THREE.PlaneGeometry(4, 4, 1, 1);
  geometry.rotateX(-Math.PI / 2);
  geometry.computeTangents();

  const material = new THREE.MeshPhysicalNodeMaterial();
  material.metalness = 0;
  material.roughness = 0.78;
  material.clearcoat = 0.02;
  material.clearcoatRoughness = 0.9;

  // Match the rotated plane's tangent frame: +U is +X, +V is -Z.
  // A 32 cm patch keeps travertine veins readable in the miniature scene. The
  // wood is spread over 62 cm, so its boards read as wide floor planks
  // (about 5 cm, the scale of a real plancher beside a 7 cm character).
  const surfaceUv = vec2(positionWorld.x, positionWorld.z.negate()).div(.32);
  const plankUv = vec2(positionWorld.x, positionWorld.z.negate()).div(.62);
  const stone = textures.maps.travertine;
  const oak = textures.maps.parquet;
  const mineral = texture(stone.color, surfaceUv).rgb;
  const parquet = texture(oak.color, plankUv).rgb;
  const stoneRoughness = texture(stone.roughness, surfaceUv).g.clamp(.55, .95);
  const woodRoughness = texture(oak.roughness, plankUv).g.mul(.38).add(.48).clamp(.48, .9);
  const stoneNormal = texture(stone.normal, surfaceUv).rgb;
  const woodNormal = texture(oak.normal, plankUv).rgb;
  const stoneAo = mix(float(1), texture(stone.ao, surfaceUv).r, .65);
  const woodAo = mix(float(1), texture(oak.ao, plankUv).r, .65);

  const bounds = caustics.bounds;
  const causticUv = vec2(positionWorld.x.sub(bounds.x).div(bounds.z), float(1).sub(positionWorld.z.sub(bounds.y).div(bounds.w)));
  const inBounds = causticUv.x.greaterThanEqual(0).and(causticUv.x.lessThanEqual(1)).and(causticUv.y.greaterThanEqual(0)).and(causticUv.y.lessThanEqual(1));
  const caustic = texture(caustics.texture, causticUv).rgb.mul(inBounds.select(2.2,0));
  const ceramic = vec3(.74,.62,.48).mul(sin(positionWorld.x.mul(1200)).mul(sin(positionWorld.z.mul(1100))).mul(.012).add(1));
  // Wood is the default ground: the salon, the basin deck and the wood floor
  // share the same planks. The salon no longer lays a rug over them.
  const wood = floorKind.equal(2);
  material.colorNode = wood.select(parquet, floorKind.equal(1).select(ceramic, mineral));
  material.roughnessNode = wood.select(woodRoughness, floorKind.equal(0).select(stoneRoughness, float(.78)));
  const flatNormal = vec3(.5, .5, 1);
  const surfaceNormal = wood.select(woodNormal, floorKind.equal(0).select(stoneNormal, flatNormal));
  material.normalNode = normalMap(surfaceNormal, vec2(.6));
  material.aoNode = wood.select(woodAo, floorKind.equal(0).select(stoneAo, float(1)));
  material.clearcoatNode = wood.select(float(.04), float(0));
  material.emissiveNode = caustic;

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = -0.0004;
  mesh.receiveShadow = true;
  mesh.name = "table";
  mesh.layers.set(0);
  mesh.frustumCulled = false;
  let disposed = false;

  return {
    mesh,
    setKind: (kind) => {floorKind.value = kind === "salon" || kind === "wood" || kind === "pool" ? 2 : kind === "ceramic" ? 1 : 0;},
    dispose: () => {
      if (disposed) return;
      disposed = true;
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
      textures.dispose();
    },
  };
}
