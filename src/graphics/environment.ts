import * as THREE from "three/webgpu";
import { float, uv } from "three/tsl";

/** Baked softboxes adapted from Softie (MIT); attribution in THIRD_PARTY.md. */
export function createEnvironment(renderer: THREE.WebGPURenderer, scene: THREE.Scene): { setSalon: (active: boolean) => void; setBasin: (active: boolean) => void; setCandy: (active: boolean) => void; dispose: () => void } {
  scene.background = new THREE.Color("#E9ECE7");
  scene.fog = new THREE.Fog("#E9ECE7", 1.55, 3.4);
  const studio = new THREE.Scene(); studio.background = new THREE.Color(0x8e98a4);
  const cards: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicNodeMaterial>[] = [];
  const card = (x: number, y: number, z: number, width: number, height: number, strength: number) => {
    const material = new THREE.MeshBasicNodeMaterial();
    const q = uv().sub(.5).mul(2).abs().pow(4);
    const feather = q.x.add(q.y).pow(.25).smoothstep(.7, 1).oneMinus();
    material.colorNode = float(.42).add(feather.mul(strength));
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    mesh.position.set(x, y, z); mesh.lookAt(0, 0, 0); studio.add(mesh); cards.push(mesh);
  };
  card(-3.6, 5.0, 3.1, 5.4, 6.6, 8.0);
  card(4.4, 3.6, 2.6, 3.6, 5.8, 6.0);
  card(0.2, 6.0, -0.6, 4.6, 1.8, 2.2);
  card(0.8, 1.6, -5.4, 2.6, 3.6, 1.35);
  card(-6.0, 0.5, -1.4, 1.4, 4.6, -.16);
  card(6.0, 0.6, -1.2, 1.4, 4.6, -.14);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(studio, .015, .1, 40, { size: 256 });
  cards.forEach(mesh => { mesh.geometry.dispose(); mesh.material.dispose(); });
  scene.environment = target.texture; scene.environmentIntensity = .82;
  const hemi = new THREE.HemisphereLight(0xf4f7fb, 0x6d6e74, .13); scene.add(hemi);
  return {
    setSalon(active) {
      scene.background = new THREE.Color(active ? "#e7dece" : "#E9ECE7");
      scene.fog = new THREE.Fog(active ? "#e7dece" : "#E9ECE7", 1.55, 3.4);
      hemi.color.set(active ? "#fff3de" : "#f4f7fb");
      hemi.groundColor.set(active ? "#9a8267" : "#6d6e74");
    },
    // The candy diorama sits in a warm sugared-cream studio.
    setCandy(active) {
      // Pastel sugar needs less grey studio light and deeper shadows to keep its colour.
      scene.environmentIntensity = active ? .45 : .82;
      hemi.intensity = active ? .32 : .13;
      if (!active) return;
      scene.background = new THREE.Color("#f3e6d3");
      scene.fog = new THREE.Fog("#f3e6d3", 3.4, 8);
      hemi.color.set("#fff4e6"); hemi.groundColor.set("#c9a98a");
    },
    setBasin(active) {
      if (scene.fog instanceof THREE.Fog) { scene.fog.near = active ? 3.2 : 1.55; scene.fog.far = active ? 7 : 3.4; }
    },
    dispose() { scene.remove(hemi); target.dispose(); pmrem.dispose(); }
  };
}
