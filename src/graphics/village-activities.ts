import * as THREE from "three/webgpu";
import { float, smoothstep, uv } from "three/tsl";
import { HeldTool } from "./held-tool.ts";
/** A fish shadow as the village draws it: where it swims, its heading and its length; `hooked` closes in on the bobber. */
export type ShadowMark = { x: number; y: number; z: number; heading: number; length: number; hooked: boolean };
const SHADOWS = 64;
/** Fossil cracks a day can show: four, with room to spare. */
const DIGS = 8;
/** A dark oval with a soft rim, as a fish seen through syrup. */
function shadowMaterial() {
  const material = new THREE.MeshBasicNodeMaterial({ color: "#4e2142", transparent: true, depthWrite: false });
  material.opacityNode = float(0.62).mul(smoothstep(0.5, 0.2, uv().sub(0.5).length()));
  return material;
}
export class VillageActivities {
  readonly group = new THREE.Group();
  private bobber = new THREE.Mesh(
    new THREE.SphereGeometry(0.009, 12, 8),
    new THREE.MeshStandardNodeMaterial({ color: "#f05e89", roughness: 0.3 }),
  );
  private shadows = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.5, 24).rotateX(-Math.PI / 2),
    shadowMaterial(),
    SHADOWS,
  );
  private treasure = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.009),
    new THREE.MeshBasicNodeMaterial({ color: "#f2cb73" }),
  );
  /** Each crack is three dark slivers fanned out on the grass. */
  private cracks = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicNodeMaterial({ color: "#5a3a2a", transparent: true, opacity: 0.85, depthWrite: false }),
    DIGS * 3,
  );
  /** The tool in the player's hand (plan 020, C3). */
  readonly held = new HeldTool();
  private mark = new THREE.Object3D();
  // Shadows draw after the syrup (order 2), which would otherwise hide what swims under it.
  constructor() {
    this.shadows.frustumCulled = false;
    this.shadows.renderOrder = 3;
    this.cracks.frustumCulled = false;
    this.cracks.count = 0;
    this.group.add(this.bobber, this.shadows, this.treasure, this.cracks, this.held.group);
  }
  update(
    fish: { x: number; y: number; z: number; bite: boolean; age: number; wait: number; fx: number; fz: number } | null,
    shadows: readonly ShadowMark[],
    treasure: { x: number; y: number; z: number } | null,
    time: number,
    reduced: boolean,
  ) {
    this.bobber.visible = !!fish;
    this.treasure.visible = !!treasure;
    let bx = 0,
      bz = 0;
    if (fish) {
      const drift = Math.min(0.025, fish.age * 0.004);
      bx = fish.x + fish.fx * drift;
      bz = fish.z + fish.fz * drift;
      this.bobber.position.set(bx, fish.y + (fish.bite ? -0.004 : 0) + (reduced ? 0 : Math.sin(time * 3) * 0.002), bz);
    }
    const count = Math.min(SHADOWS, shadows.length);
    for (let n = 0; n < count; n++) {
      const s = shadows[n]!;
      let { x, z, heading } = s;
      // The hooked shadow closes in on the bobber over the wait, nose first.
      if (fish && s.hooked) {
        const k = Math.min(1, fish.age / Math.max(0.1, fish.wait)),
          ease = k * k * (3 - 2 * k);
        heading = Math.atan2(bx - x, bz - z);
        x += (bx - x) * ease;
        z += (bz - z) * ease;
      }
      this.mark.position.set(x, s.y + 0.0015, z);
      this.mark.rotation.set(0, heading, 0);
      this.mark.scale.set(s.length * 0.55, 1, s.length);
      this.mark.updateMatrix();
      this.shadows.setMatrixAt(n, this.mark.matrix);
    }
    this.shadows.count = count;
    this.shadows.instanceMatrix.needsUpdate = true;
    if (treasure) {
      this.treasure.position.set(treasure.x, treasure.y, treasure.z);
      this.treasure.rotation.y = reduced ? 0 : time * 0.7;
    }
  }
  /** The day's fossil cracks still to dig, drawn flat on their ground. */
  setDigs(digs: readonly { x: number; y: number; z: number }[]) {
    const count = Math.min(DIGS, digs.length);
    for (let n = 0; n < count; n++) {
      const d = digs[n]!;
      for (let k = 0; k < 3; k++) {
        this.mark.position.set(d.x, d.y + 0.0012, d.z);
        this.mark.rotation.set(0, (k * Math.PI) / 3 + n, 0);
        this.mark.scale.set(0.0032, 1, 0.028 - k * 0.004);
        this.mark.updateMatrix();
        this.cracks.setMatrixAt(n * 3 + k, this.mark.matrix);
      }
    }
    this.cracks.count = count * 3;
    this.cracks.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.group.traverse((n) => {
      if (n instanceof THREE.Mesh) {
        n.geometry.dispose();
        (n.material as THREE.Material).dispose();
      }
    });
    this.group.removeFromParent();
  }
}
