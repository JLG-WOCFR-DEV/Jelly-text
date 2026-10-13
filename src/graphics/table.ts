import * as THREE from "three/webgpu";
import { color, float, mix, normalMap, positionWorld, sin, smoothstep, texture, uniform, vec2, vec3 } from "three/tsl";

import type { CausticField } from "./caustics.ts";
import type { FloorKind } from "../app/types.ts";
import type { FloorTextures } from "./floor-textures.ts";

export function createTable(caustics: CausticField, textures: FloorTextures): {
  mesh: THREE.Mesh;
  dispose: () => void;
  setKind: (kind: FloorKind) => void;
} {
  const floorKind = uniform(3);
  const geometry = new THREE.PlaneGeometry(4, 4, 1, 1);
  geometry.rotateX(-Math.PI / 2);
  geometry.computeTangents();

  const material = new THREE.MeshPhysicalNodeMaterial();
  material.metalness = 0;
  material.roughness = 0.78;
  material.clearcoat = 0.02;
  material.clearcoatRoughness = 0.9;

  // Match the rotated plane's tangent frame: +U is +X, +V is -Z.
  // A 32 cm patch keeps veins and plank grain readable in the miniature scene.
  const surfaceUv = vec2(positionWorld.x, positionWorld.z.negate()).div(.32);
  const stone = textures.maps.travertine;
  const oak = textures.maps.parquet;
  const mineral = texture(stone.color, surfaceUv).rgb;
  const parquet = texture(oak.color, surfaceUv).rgb;
  const stoneRoughness = texture(stone.roughness, surfaceUv).g.clamp(.55, .95);
  const woodRoughness = texture(oak.roughness, surfaceUv).g.mul(.38).add(.48).clamp(.48, .9);
  const stoneNormal = texture(stone.normal, surfaceUv).rgb;
  const woodNormal = texture(oak.normal, surfaceUv).rgb;
  const stoneAo = mix(float(1), texture(stone.ao, surfaceUv).r, .65);
  const woodAo = mix(float(1), texture(oak.ao, surfaceUv).r, .65);

  const bounds = caustics.bounds;
  const causticUv = vec2(positionWorld.x.sub(bounds.x).div(bounds.z), float(1).sub(positionWorld.z.sub(bounds.y).div(bounds.w)));
  const inBounds = causticUv.x.greaterThanEqual(0).and(causticUv.x.lessThanEqual(1)).and(causticUv.y.greaterThanEqual(0)).and(causticUv.y.lessThanEqual(1));
  const caustic = texture(caustics.texture, causticUv).rgb.mul(inBounds.select(2.2,0));
  const ceramic = vec3(.74,.62,.48).mul(sin(positionWorld.x.mul(1200)).mul(sin(positionWorld.z.mul(1100))).mul(.012).add(1));
  const p = positionWorld;
  // The rug shares the exact y=0 contact plane: there is no floating overlay to catch a grab.
  const rugDistance = vec2(p.x.sub(.12).div(.43), p.z.sub(.012).div(.245)).length();
  const rugMask = float(1).sub(smoothstep(.992, 1.008, rugDistance));
  const border = smoothstep(.88, .90, rugDistance).mul(float(1).sub(smoothstep(.935, .95, rugDistance)));
  const weave = sin(p.x.mul(3400)).mul(sin(p.z.mul(2900))).mul(.018).add(1);
  const linen = mix(color(new THREE.Color("#e4d9c4")), color(new THREE.Color("#c7b89b")), border.mul(.65)).mul(weave);
  const salon = mix(parquet, linen, rugMask);
  material.colorNode = floorKind.equal(3).select(salon, floorKind.equal(2).select(parquet, floorKind.equal(1).select(ceramic, mineral)));
  material.roughnessNode = floorKind.equal(3).select(mix(woodRoughness, float(.98), rugMask), floorKind.equal(2).select(woodRoughness, floorKind.equal(0).select(stoneRoughness, float(.78))));
  const flatNormal = vec3(.5, .5, 1);
  const salonNormal = mix(woodNormal, flatNormal, rugMask);
  const surfaceNormal = floorKind.equal(3).select(salonNormal, floorKind.equal(2).select(woodNormal, floorKind.equal(0).select(stoneNormal, flatNormal)));
  material.normalNode = normalMap(surfaceNormal, vec2(.6));
  material.aoNode = floorKind.equal(3).select(mix(woodAo, float(1), rugMask), floorKind.equal(2).select(woodAo, floorKind.equal(0).select(stoneAo, float(1))));
  material.clearcoatNode = floorKind.equal(2).select(float(.04), float(0));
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
    setKind: (kind) => {floorKind.value = kind === "salon" ? 3 : kind === "wood" ? 2 : kind === "ceramic" ? 1 : 0;},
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
