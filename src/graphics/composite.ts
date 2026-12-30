import * as THREE from "three/webgpu";
import { pass } from "three/tsl";
import { bloom } from "three/addons/tsl/display/BloomNode.js";

export interface CompositeOptions {
  bloom?: boolean;
}

export function createComposite(
  renderer: THREE.WebGPURenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  options: CompositeOptions = {},
): {
  render: () => void;
  setBloom: (enabled: boolean) => void;
  isBloomEnabled: () => boolean;
  warm: () => Promise<void>;
  warmNextFrame: () => void;
  dispose: () => void;
} {
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  // Exports can render multiple different camera/size states between browser RAFs.
  // FRAME caching would reuse an old wide image and stretch it into a square PNG.
  scenePass.updateBeforeType = THREE.NodeUpdateType.RENDER;
  const color = scenePass.getTextureNode("output");
  let bloomPass: ReturnType<typeof bloom> | null = null;
  let bloomEnabled = options.bloom ?? true;

  const configureOutput = (enabled: boolean): void => {
    bloomEnabled = enabled;
    if (enabled) {
      if (!bloomPass) {
        bloomPass = bloom(color, 0.065, 0.6, 1.0);
        bloomPass.updateBeforeType = THREE.NodeUpdateType.RENDER;
      }
      pipeline.outputNode = color.add(bloomPass);
    } else {
      // Bypass bloom completely so BloomNode.updateBefore never runs in eco mode.
      pipeline.outputNode = color;
      if (bloomPass) {
        bloomPass.dispose();
        bloomPass = null;
      }
    }
    pipeline.needsUpdate = true;
  };
  configureOutput(bloomEnabled);

  /** Runs `draw` with frustum culling off, so objects out of view get their pipelines too. */
  const everything = <T>(draw: () => T): T => {
    const culled: THREE.Object3D[] = [];
    scene.traverseVisible((object) => {
      if (object.frustumCulled) {
        culled.push(object);
        object.frustumCulled = false;
      }
    });
    try {
      return draw();
    } finally {
      for (const object of culled) object.frustumCulled = true;
    }
  };
  const size = new THREE.Vector2();
  let wide = false;

  return {
    render: () => {
      if (!wide) {
        pipeline.render();
        return;
      }
      // One frame drawn without culling: what the walk will bring into view compiles now, through the real render path.
      wide = false;
      everything(() => pipeline.render());
    },
    setBloom: (enabled: boolean) => {
      if (enabled === bloomEnabled) return;
      configureOutput(enabled);
    },
    isBloomEnabled: () => bloomEnabled,
    /**
     * Before the loop starts: compiles every visible object of the scene in the pass's own target (format, MSAA),
     * off-screen ones included, so walking to the far end of the island never compiles a pipeline mid-frame.
     * The pass's target stays the render target until the compile is over. `PassNode.compileAsync` restores it
     * before awaiting, and transmissive materials then copy the canvas into a texture of another format
     * (three r188-dev, « copyFramebufferToTexture: Source and destination formats do not match »).
     * Nothing else may render meanwhile: use `warmNextFrame` once the loop runs.
     */
    warm: async () => {
      const target = scenePass.renderTarget,
        previous = renderer.getRenderTarget();
      target.samples = scenePass.options.samples === undefined ? renderer.samples : scenePass.options.samples;
      renderer.getDrawingBufferSize(size);
      scenePass.setSize(size.width, size.height);
      renderer.setRenderTarget(target);
      try {
        await everything(() => renderer.compileAsync(scene, camera));
      } finally {
        renderer.setRenderTarget(previous);
      }
    },
    /** While the loop runs: the next frame is drawn without culling, once. */
    warmNextFrame: () => {
      wide = true;
    },
    dispose: () => {
      pipeline.dispose();
      scenePass.dispose();
      bloomPass?.dispose();
      bloomPass = null;
    },
  };
}
