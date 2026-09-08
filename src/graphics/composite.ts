import * as THREE from "three/webgpu";
import { pass } from "three/tsl";
import { bloom } from "three/addons/tsl/display/BloomNode.js";

export function createComposite(
  renderer: THREE.WebGPURenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
): {
  render: () => void;
  dispose: () => void;
} {
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  // Exports can render multiple different camera/size states between browser RAFs.
  // FRAME caching would reuse an old wide image and stretch it into a square PNG.
  scenePass.updateBeforeType=THREE.NodeUpdateType.RENDER;
  const color = scenePass.getTextureNode("output");
  const bloomPass = bloom(color, 0.065, 0.6, 1.0);
  bloomPass.updateBeforeType=THREE.NodeUpdateType.RENDER;
  pipeline.outputNode = color.add(bloomPass);

  return {
    render: () => {
      pipeline.render();
    },
    dispose: () => {
      pipeline.dispose();scenePass.dispose();bloomPass.dispose();
    },
  };
}
