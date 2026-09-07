import * as THREE from "three/webgpu";
import { attribute, mul } from "three/tsl";
import { OPTICAL } from "../constants.ts";

export class CausticField {
  readonly texture: THREE.Texture;
  private readonly target: THREE.RenderTarget;
  private readonly camera: THREE.OrthographicCamera;
  private readonly causticMaterial: THREE.MeshBasicNodeMaterial;

  constructor() {
    this.target = new THREE.RenderTarget(OPTICAL.causticSize, OPTICAL.causticSize, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.texture = this.target.texture;
    this.texture.generateMipmaps = false;

    const half = 0.5;
    this.camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.02, 0.8);
    this.camera.position.set(0.08, 0.42, 0.05);
    this.camera.up.set(0, 0, -1);
    this.camera.lookAt(0, 0, 0);
    this.camera.layers.set(1);

    this.causticMaterial = new THREE.MeshBasicNodeMaterial();
    this.causticMaterial.colorNode = mul(attribute("jellyAtten", "vec3"), 1.9);
    this.causticMaterial.transparent = true;
    this.causticMaterial.depthWrite = false;
    this.causticMaterial.blending = THREE.AdditiveBlending;
    this.causticMaterial.side = THREE.DoubleSide;
    this.causticMaterial.toneMapped = false;
  }

  render(renderer: THREE.WebGPURenderer, scene: THREE.Scene, jelly: THREE.Mesh): void {
    const previous = jelly.material;
    const background = scene.background;
    const fog = scene.fog;
    jelly.material = this.causticMaterial;
    jelly.layers.enable(1);
    scene.background = null;
    scene.fog = null;
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(new THREE.Color(0, 0, 0), 0);
    renderer.clear();
    renderer.render(scene, this.camera);
    renderer.setRenderTarget(null);
    scene.background = background;
    scene.fog = fog;
    jelly.material = previous;
  }

  dispose(): void {
    this.target.dispose();
    this.causticMaterial.dispose();
  }
}
