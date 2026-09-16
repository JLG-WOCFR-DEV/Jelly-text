import * as THREE from "three/webgpu";
import { Fn, float, floor, fract, min, mix, positionWorld, sin, smoothstep, texture, uniform, vec2, vec3 } from "three/tsl";

import type { CausticField } from "./caustics.ts";

export function createTable(caustics: CausticField): {
  mesh: THREE.Mesh;
  dispose: () => void;
  setKind: (kind: "plain" | "ceramic" | "wood") => void;
} {
  const floorKind = uniform(1);
  const geometry = new THREE.PlaneGeometry(4, 4, 1, 1);
  geometry.rotateX(-Math.PI / 2);

  const material = new THREE.MeshPhysicalNodeMaterial();
  material.metalness = 0;
  material.roughness = 0.78;
  material.clearcoat = 0.02;
  material.clearcoatRoughness = 0.9;

  const wood = Fn(() => {
    const p = positionWorld;
    const boards = float(7.0);
    const plank = fract(p.z.mul(boards).add(sin(p.x.mul(0.22)).mul(0.14)).add(sin(p.z.mul(0.9)).mul(0.03)));
    const edge = min(plank, float(1.0).sub(plank));
    const seam = float(1.0).sub(smoothstep(float(0.018), float(0.07), edge));
    const plankId = floor(p.z.mul(boards));
    const along = p.x
      .mul(4.6)
      .add(sin(p.x.mul(0.62)).mul(1.35))
      .add(sin(p.z.mul(0.28)).mul(0.55))
      .add(plankId.mul(2.4));
    const grain = sin(along)
      .mul(0.12)
      .add(sin(along.mul(2.15)).mul(0.05))
      .add(sin(along.mul(6.4).add(plankId.mul(0.9))).mul(0.02));
    const knot = smoothstep(float(0.92), float(0.992), sin(p.x.mul(1.15).add(plankId.mul(1.7))).mul(sin(p.z.mul(3.4))));
    const light = vec3(0.78, 0.66, 0.5);
    const dark = vec3(0.55, 0.44, 0.32);
    const board = mix(dark, light, grain.add(0.58));
    const seamCol = vec3(0.42, 0.32, 0.22);
    const knotted = mix(board, vec3(0.48, 0.36, 0.24), knot.mul(0.2));
    return mix(knotted, seamCol, seam.mul(0.42));
  })();

  const bounds = caustics.bounds;
  const causticUv = vec2(positionWorld.x.sub(bounds.x).div(bounds.z), float(1).sub(positionWorld.z.sub(bounds.y).div(bounds.w)));
  const inBounds = causticUv.x.greaterThanEqual(0).and(causticUv.x.lessThanEqual(1)).and(causticUv.y.greaterThanEqual(0)).and(causticUv.y.lessThanEqual(1));
  const caustic = texture(caustics.texture, causticUv).rgb.mul(inBounds.select(2.2,0));
  const ceramic = vec3(.74,.62,.48).mul(sin(positionWorld.x.mul(1200)).mul(sin(positionWorld.z.mul(1100))).mul(.012).add(1));
  material.colorNode = floorKind.equal(2).select(wood, floorKind.equal(1).select(ceramic,vec3(.7,.64,.56)));
  material.emissiveNode = caustic;

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = -0.0004;
  mesh.receiveShadow = true;
  mesh.name = "table";
  mesh.layers.set(0);
  mesh.frustumCulled = false;

  return {
    mesh,
    setKind: (kind) => {floorKind.value = kind === "wood" ? 2 : kind === "ceramic" ? 1 : 0;},
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
