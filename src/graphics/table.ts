import * as THREE from "three/webgpu";
import { float, mix, normalMap, positionWorld, sin, texture, uniform, vec2, vec3 } from "three/tsl";

import type { CausticField } from "./caustics.ts";
import type { FloorKind } from "../app/types.ts";
import type { FloorTextures } from "./floor-textures.ts";

export function createTable(
  caustics: CausticField,
  textures: FloorTextures,
): {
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
  const surfaceUv = vec2(positionWorld.x, positionWorld.z.negate()).div(0.32);
  const plankUv = vec2(positionWorld.x, positionWorld.z.negate()).div(0.62);
  const stone = textures.maps.travertine;
  const oak = textures.maps.parquet;
  const mineral = texture(stone.color, surfaceUv).rgb;
  const parquet = texture(oak.color, plankUv).rgb;
  const stoneRoughness = texture(stone.roughness, surfaceUv).g.clamp(0.55, 0.95);
  const woodRoughness = texture(oak.roughness, plankUv).g.mul(0.38).add(0.48).clamp(0.48, 0.9);
  const stoneNormal = texture(stone.normal, surfaceUv).rgb;
  const woodNormal = texture(oak.normal, plankUv).rgb;
  const stoneAo = mix(float(1), texture(stone.ao, surfaceUv).r, 0.65);
  const woodAo = mix(float(1), texture(oak.ao, plankUv).r, 0.65);

  const caustic = caustics.sampleGround().mul(2.2);
  const ceramic = vec3(0.74, 0.62, 0.48).mul(
    sin(positionWorld.x.mul(1200))
      .mul(sin(positionWorld.z.mul(1100)))
      .mul(0.012)
      .add(1),
  );
  // Wood is the default ground: the salon, the basin deck and the wood floor
  // share the same planks. The salon no longer lays a rug over them.
  const wood = floorKind.equal(2);
  material.colorNode = wood.select(parquet, floorKind.equal(1).select(ceramic, mineral));
  material.roughnessNode = wood.select(woodRoughness, floorKind.equal(0).select(stoneRoughness, float(0.78)));
  const flatNormal = vec3(0.5, 0.5, 1);
  const surfaceNormal = wood.select(woodNormal, floorKind.equal(0).select(stoneNormal, flatNormal));
  material.normalNode = normalMap(surfaceNormal, vec2(0.6));
  material.aoNode = wood.select(woodAo, floorKind.equal(0).select(stoneAo, float(1)));
  material.clearcoatNode = wood.select(float(0.04), float(0));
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
    setKind: (kind) => {
      floorKind.value =
        kind === "salon" || kind === "salon-pool" || kind === "wood" || kind === "pool"
          ? 2
          : kind === "ceramic"
            ? 1
            : 0;
    },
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
