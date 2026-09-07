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
  material.roughness = 0.46;
  material.clearcoat = 0.12;
  material.clearcoatRoughness = 0.62;

  const wood = Fn(() => {
    const p = positionWorld;
    const boards = float(6.0);
    const plank = fract(p.z.mul(boards));
    const edge = min(plank, float(1.0).sub(plank));
    const seam = float(1.0).sub(smoothstep(float(0.014), float(0.045), edge));
    const plankId = floor(p.z.mul(boards));
    const along = p.x.mul(16.0).add(sin(p.x.mul(2.1)).mul(0.55)).add(plankId.mul(1.8));
    const grain = sin(along).mul(0.2).add(sin(along.mul(4.8)).mul(0.07));
    const light = vec3(0.78, 0.6, 0.4);
    const dark = vec3(0.5, 0.32, 0.18);
    const board = mix(dark, light, grain.add(0.56));
    const seamCol = vec3(0.3, 0.18, 0.1);
    return mix(board, seamCol, seam);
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
