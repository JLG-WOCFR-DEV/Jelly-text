import * as THREE from "three/webgpu";
import { freeBubbleScale, MAX_FREE_BUBBLES, type FreeBubble } from "../physics/free-bubbles.ts";

/** Reuses the exact interior-bubble material and geometry; owns only its twelve instance slots. */
export class FreeBubbles {
  readonly mesh: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private disposed = false;
  constructor(resources: { geometry: THREE.BufferGeometry; material: THREE.Material }) {
    this.mesh = new THREE.InstancedMesh(resources.geometry, resources.material, MAX_FREE_BUBBLES);
    this.mesh.name = "free-water-bubbles";
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.renderOrder = 1;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  update(bubbles: readonly FreeBubble[], reduced: boolean, eco: boolean): void {
    if (this.disposed) return;
    const count = reduced || eco ? 0 : Math.min(MAX_FREE_BUBBLES, bubbles.length);
    for (let i = 0; i < count; i++) {
      const b = bubbles[i]!,
        radius = b.radius * freeBubbleScale(b);
      this.matrix.makeScale(radius, radius, radius).setPosition(b.x, b.y, b.z);
      this.mesh.setMatrixAt(i, this.matrix);
    }
    this.mesh.count = count;
    this.mesh.visible = count > 0;
    if (count) this.mesh.instanceMatrix.needsUpdate = true;
  }
  liveCount(): number {
    return this.mesh.visible ? this.mesh.count : 0;
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mesh.removeFromParent();
    this.mesh.dispose();
  }
}
