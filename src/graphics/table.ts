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
  material.roughness = 0.68;
  material.clearcoat = 0.03;
  material.clearcoatRoughness = 0.82;

  const wood = Fn(() => {
    const p = positionWorld;
    const boards = float(22.0);
    const plank = fract(p.z.mul(boards));
    const edge = min(plank, float(1.0).sub(plank));
    const seam = float(1.0).sub(smoothstep(float(0.012), float(0.055), edge));
    const plankId = floor(p.z.mul(boards));
    const along = p.x
      .mul(9.4)
      .add(sin(p.x.mul(1.15)).mul(0.85))
      .add(sin(p.z.mul(0.55)).mul(0.4))
      .add(plankId.mul(1.7));
    const grain = sin(along)
      .mul(0.18)
      .add(sin(along.mul(2.8)).mul(0.07))
      .add(sin(along.mul(8.2).add(plankId.mul(0.6))).mul(0.03));
    const knot = smoothstep(float(0.9), float(0.985), sin(p.x.mul(1.9).add(plankId.mul(2.1))).mul(sin(p.z.mul(5.6))));
    const light = vec3(0.72, 0.52, 0.34);
    const dark = vec3(0.46, 0.3, 0.18);
    const board = mix(dark, light, grain.add(0.55));
    const seamCol = vec3(0.34, 0.2, 0.12);
    const knotted = mix(board, vec3(0.4, 0.24, 0.14), knot.mul(0.28));
    return mix(knotted, seamCol, seam.mul(0.55));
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
