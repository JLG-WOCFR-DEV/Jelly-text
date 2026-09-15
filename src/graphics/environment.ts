import * as THREE from "three/webgpu";
import { float, uv } from "three/tsl";

/** Baked softboxes adapted from Softie (MIT); attribution in THIRD_PARTY.md. */
export function createEnvironment(renderer: THREE.WebGPURenderer, scene: THREE.Scene): { dispose: () => void } {
  scene.background = new THREE.Color(0xd9d2c6);
  scene.fog = new THREE.Fog(0xd9d2c6, 1.55, 3.4);
  const studio = new THREE.Scene(); studio.background = new THREE.Color(0x9aa3ad);
  const cards: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicNodeMaterial>[] = [];
  const card = (x: number, y: number, z: number, width: number, height: number, strength: number) => {
    const material = new THREE.MeshBasicNodeMaterial();
    const q = uv().sub(.5).mul(2).abs().pow(4);
    const feather = q.x.add(q.y).pow(.25).smoothstep(.7, 1).oneMinus();
    material.colorNode = float(.42).add(feather.mul(strength));
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    mesh.position.set(x, y, z); mesh.lookAt(0, 0, 0); studio.add(mesh); cards.push(mesh);
  };
  card(-4.2, 5.2, 2.6, 3.6, 5.8, 7.4);
  card(4.6, 3.4, 2.2, 1.8, 5.2, 5.4);
  card(-1.2, 1.2, -5.2, 3.2, 3.2, 1.1);
  card(-6.2, 0.4, -1.6, 1.4, 4.6, -.22);
  card(6.2, 0.6, -1.4, 1.4, 4.6, -.18);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(studio, .015, .1, 40, { size: 256 });
  cards.forEach(mesh => { mesh.geometry.dispose(); mesh.material.dispose(); });
  scene.environment = target.texture; scene.environmentIntensity = .78;
  const hemi = new THREE.HemisphereLight(0xf3f6fb, 0x7a5a3a, .16); scene.add(hemi);
  return { dispose() { scene.remove(hemi); target.dispose(); pmrem.dispose(); } };
}
