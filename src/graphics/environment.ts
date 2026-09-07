import * as THREE from "three/webgpu";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export function createEnvironment(
  renderer: THREE.WebGPURenderer,
  scene: THREE.Scene,
): { dispose: () => void } {
  scene.background = new THREE.Color(0xe8d9c4);
  scene.fog = new THREE.Fog(0xe8d9c4, 0.55, 2.4);

  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(room, 0, 0.1, 20);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 1.05;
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
