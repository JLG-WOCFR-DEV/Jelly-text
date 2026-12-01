import * as THREE from "three/webgpu";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { WaveMachineSnapshot } from "../physics/wave-machine.ts";
import { BASIN } from "../physics/water.ts";

/** A ceramic appliance, drawn in code. The blade is a source, never a collider. */
export class WaveMachineMesh {
  readonly group = new THREE.Group();
  readonly casing: THREE.Mesh;
  readonly paddle = new THREE.Group();
  private readonly meshes: THREE.Mesh[] = [];
  private readonly ceramic = new THREE.MeshPhysicalNodeMaterial({ color: "#faf7f0", roughness: 0.26, clearcoat: 0.35 });
  private readonly trim = new THREE.MeshPhysicalNodeMaterial({ color: "#33452c", roughness: 0.48 });
  private readonly blade = new THREE.MeshPhysicalNodeMaterial({ color: "#d5ded5", roughness: 0.22, metalness: 0.25 });
  private readonly lamp = new THREE.MeshStandardNodeMaterial({
    color: "#33452c",
    emissive: "#33452c",
    emissiveIntensity: 0,
    roughness: 0.35,
  });
  private disposed = false;
  constructor() {
    this.group.name = "wave-machine";
    const box = (
      w: number,
      h: number,
      d: number,
      r: number,
      material: THREE.Material,
      parent: THREE.Group = this.group,
    ) => {
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.layers.set(0);
      parent.add(mesh);
      this.meshes.push(mesh);
      return mesh;
    };
    this.casing = box(0.052, 0.043, 0.083, 0.009, this.ceramic);
    this.casing.name = "wave-machine-casing";
    this.casing.position.set(-0.315, BASIN.rim + 0.021, 0);
    const foot = box(0.048, 0.005, 0.077, 0.002, this.trim);
    foot.position.set(-0.315, BASIN.rim + 0.0015, 0);
    const arm = box(0.05, 0.009, 0.013, 0.003, this.blade);
    arm.position.set(-0.28, 0.127, 0);
    const hub = box(0.014, 0.018, 0.023, 0.005, this.ceramic);
    hub.position.set(-0.255, 0.127, 0);
    const lamp = box(0.005, 0.002, 0.016, 0.001, this.lamp);
    lamp.position.set(-0.313, 0.139, 0.018);
    // The visible handle above the water makes the phase readable even through refraction.
    this.paddle.position.set(-0.255, 0.127, 0);
    this.group.add(this.paddle);
    const stem = box(0.007, 0.045, 0.012, 0.002, this.blade, this.paddle);
    stem.position.y = -0.025;
    const plate = box(0.006, 0.037, 0.154, 0.003, this.blade, this.paddle);
    plate.position.y = -0.059;
    const cap = box(0.009, 0.005, 0.156, 0.002, this.trim, this.paddle);
    cap.position.y = -0.039;
  }
  update(state?: Readonly<WaveMachineSnapshot>): boolean {
    const old = this.paddle.rotation.z;
    this.paddle.rotation.z = state ? Math.sin(state.phase) * state.amplitude * 30 : 0;
    this.lamp.emissiveIntensity = state && state.amplitude > 0.00001 ? 0.7 : 0;
    return old !== this.paddle.rotation.z;
  }
  hit(raycaster: THREE.Raycaster): boolean {
    if (!this.group.parent?.visible || this.disposed) return false;
    this.group.updateWorldMatrix(true, true);
    return raycaster.intersectObject(this.casing, false).length > 0;
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.removeFromParent();
    this.meshes.forEach((mesh) => mesh.geometry.dispose());
    for (const material of [this.ceramic, this.trim, this.blade, this.lamp]) material.dispose();
  }
}
