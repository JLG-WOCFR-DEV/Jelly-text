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
    group.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      this.geometries.add(node.geometry);
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of materials) {
        this.materials.add(material);
        if (material.name === "Cream linen") material.side = THREE.DoubleSide;
      }
      node.receiveShadow = true;
      node.castShadow = !materials.some((material) =>
        ["Warm plaster", "Ivory trim", "Window daylight"].includes(material.name),
      );
      // Furniture is excluded from the jelly-only caustic camera (layer 1).
      node.layers.set(0);
      node.updateMatrix();
      node.matrixAutoUpdate = false;
    });
    this.meshCount = this.geometries.size;
    group.updateMatrixWorld(true);
  }

  setActive(active: boolean): void {
    this.group.visible = active && !this.disposed;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.removeFromParent();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.geometries.clear();
    this.materials.clear();
    this.group.clear();
  }
}

/**
 * public/draco is served at the site root in development and copied next to the pages in a build, where modules
 * live in assets/. Resolving from the module, not the page, serves both the editor and the game (apps/game/).
 */
const DRACO_PATH = import.meta.env?.DEV ? "/draco/" : new URL("../draco/", import.meta.url).href;

export async function loadSalon(url: string): Promise<SalonDecor> {
  const draco = new DRACOLoader().setDecoderPath(DRACO_PATH);
  try {
    const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync(url);
    return new SalonDecor(gltf.scene);
  } finally {
    draco.dispose();
  }
}

/** Same owner as the town: no model request before the living room is visited. */
export class DeferredSalon {
  readonly group = new THREE.Group();
  private decor: SalonDecor | null = null;
  private loading: Promise<void> | null = null;
  private disposed = false;
  get meshCount(): number {
    return this.decor?.meshCount ?? 0;
  }
  private readonly url: string;
  constructor(url: string) {
    this.url = url;
    this.group.visible = false;
  }
  async ensure(): Promise<void> {
    if (this.disposed || this.decor) return;
    this.loading ??= loadSalon(this.url)
      .then((decor) => {
        if (this.disposed) {
          decor.dispose();
          return;
        }
        this.decor = decor;
        decor.setActive(true);
        this.group.add(decor.group);
      })
      .catch((error) => {
        this.loading = null;
        throw error;
      });
    await this.loading;
  }
  setActive(active: boolean): void {
    this.group.visible = active && !this.disposed;
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.decor?.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }
}
