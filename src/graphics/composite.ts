import * as THREE from "three/webgpu";
import { pass } from "three/tsl";
import { bloom } from "three/addons/tsl/display/BloomNode.js";

export function createComposite(
  renderer: THREE.WebGPURenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
): {
  render: () => void;
  warm: () => Promise<void>;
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
    /**
     * Compiles every visible object of the scene in the pass's own target (format, MSAA), off-screen ones included,
     * so walking to the mailbox or the far end of the island never compiles a pipeline mid-frame.
     * Three projects the scene synchronously when the compile starts: culling is off for that moment only.
     */
    warm: async () => {
      const culled: THREE.Object3D[] = [];
      scene.traverseVisible(object => { if (object.frustumCulled) { culled.push(object); object.frustumCulled = false; } });
      let compiling: Promise<void>;
      try { compiling = scenePass.compileAsync(renderer); }
      finally { for (const object of culled) object.frustumCulled = true; }
      await compiling;
    },
    dispose: () => {
      pipeline.dispose();scenePass.dispose();bloomPass.dispose();
    },
  };
}
