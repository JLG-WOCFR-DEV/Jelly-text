import * as THREE from "three/webgpu";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export function createEnvironment(
  renderer: THREE.WebGPURenderer,
  scene: THREE.Scene,
): { dispose: () => void } {
  scene.background = new THREE.Color(0xe4d6c2);
  scene.fog = new THREE.Fog(0xe4d6c2, 0.62, 2.2);

  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(room, 0, 0.1, 20);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.92;
  room.dispose();

  const hemi = new THREE.HemisphereLight(0xfff4e5, 0x8a6a4a, 0.28);
  scene.add(hemi);

  return {
    dispose: () => {
      envTarget.dispose();
      pmrem.dispose();
    },
  };
}
