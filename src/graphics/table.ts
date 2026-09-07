import * as THREE from "three/webgpu";
import { Fn, float, floor, fract, min, mix, positionWorld, sin, smoothstep, texture, vec2, vec3 } from "three/tsl";

export function createTable(causticMap: THREE.Texture): {
  mesh: THREE.Mesh;
  dispose: () => void;
} {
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

  const causticUv = Fn(() => {
    const p = positionWorld;
    const u = p.x.div(1.0).add(0.5);
    const v = p.z.div(1.0).add(0.5);
    return vec2(u, v);
  })();

  const caustic = texture(causticMap, causticUv);
  material.colorNode = wood.add(caustic.rgb.mul(1.45)).mul(vec3(1.0).sub(caustic.r.add(caustic.g).add(caustic.b).mul(0.05)));
  material.emissiveNode = caustic.rgb.mul(0.32);

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = -0.0004;
  mesh.receiveShadow = true;
  mesh.name = "table";
  mesh.layers.set(0);
  mesh.frustumCulled = false;

  return {
    mesh,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
