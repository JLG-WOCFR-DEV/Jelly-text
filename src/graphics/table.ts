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
  material.roughness = 0.52;
  material.clearcoat = 0.08;
  material.clearcoatRoughness = 0.7;

  const wood = Fn(() => {
    const p = positionWorld;
    const boards = float(5.2);
    const plank = fract(p.z.mul(boards));
    const edge = min(plank, float(1.0).sub(plank));
    const seam = float(1.0).sub(smoothstep(float(0.01), float(0.038), edge));
    const plankId = floor(p.z.mul(boards));
    const along = p.x
      .mul(13.5)
      .add(sin(p.x.mul(1.7)).mul(0.7))
      .add(sin(p.z.mul(0.9)).mul(0.35))
      .add(plankId.mul(2.4));
    const grain = sin(along)
      .mul(0.28)
      .add(sin(along.mul(3.6)).mul(0.1))
      .add(sin(along.mul(11.0).add(plankId)).mul(0.04));
    const knot = smoothstep(float(0.82), float(0.96), sin(p.x.mul(3.1).add(plankId.mul(1.7))).mul(sin(p.z.mul(8.4))));
    const light = vec3(0.58, 0.38, 0.21);
    const dark = vec3(0.26, 0.15, 0.08);
    const board = mix(dark, light, grain.add(0.52));
    const seamCol = vec3(0.2, 0.11, 0.06);
    const knotted = mix(board, vec3(0.28, 0.16, 0.08), knot.mul(0.55));
    return mix(knotted, seamCol, seam);
  })();

  const bounds = caustics.bounds;
  const causticUv = vec2(positionWorld.x.sub(bounds.x).div(bounds.z), float(1).sub(positionWorld.z.sub(bounds.y).div(bounds.w)));
  const inBounds = causticUv.x.greaterThanEqual(0).and(causticUv.x.lessThanEqual(1)).and(causticUv.y.greaterThanEqual(0)).and(causticUv.y.lessThanEqual(1));
  const caustic = texture(caustics.texture, causticUv).rgb.mul(inBounds.select(1,0));
  const ceramic = vec3(.72,.69,.63).mul(sin(positionWorld.x.mul(1200)).mul(sin(positionWorld.z.mul(1100))).mul(.008).add(1));
  material.colorNode = floorKind.equal(2).select(wood, floorKind.equal(1).select(ceramic,vec3(.76,.74,.70)));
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
