import * as THREE from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";

/** Static Blender decor. It never enters the selectable jelly object collection. */
export class SalonDecor {
  readonly group: THREE.Group;
  readonly meshCount: number;
  private readonly geometries = new Set<THREE.BufferGeometry>();
  private readonly materials = new Set<THREE.Material>();
  private disposed = false;

  constructor(group: THREE.Group) {
    this.group = group;
    group.name = "jelly-salon";
    group.visible = false;
    group.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      this.geometries.add(node.geometry);
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of materials) {
        this.materials.add(material);
        if (material.name === "Cream linen") material.side = THREE.DoubleSide;
      }
      node.receiveShadow = true;
      node.castShadow = !materials.some(material => ["Warm plaster", "Ivory trim", "Window daylight"].includes(material.name));
      // Furniture is excluded from the jelly-only caustic camera (layer 1).
      node.layers.set(0);
      node.updateMatrix();
      node.matrixAutoUpdate = false;
    });
    this.meshCount = this.geometries.size;
    group.updateMatrixWorld(true);
  }

  setActive(active: boolean): void { this.group.visible = active && !this.disposed; }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.removeFromParent();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.geometries.clear(); this.materials.clear();
    this.group.clear();
  }
}

export async function loadSalon(url: string): Promise<SalonDecor> {
  const draco = new DRACOLoader().setDecoderPath("./draco/");
  try {
    const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync(url);
    return new SalonDecor(gltf.scene);
  } finally {
    draco.dispose();
  }
}
