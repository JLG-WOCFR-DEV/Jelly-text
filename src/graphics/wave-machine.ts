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
  private readonly ceramic = new THREE.MeshPhysicalNodeMaterial({ color: "#faf7f0", roughness: .26, clearcoat: .35 });
  private readonly trim = new THREE.MeshPhysicalNodeMaterial({ color: "#33452c", roughness: .48 });
  private readonly blade = new THREE.MeshPhysicalNodeMaterial({ color: "#d5ded5", roughness: .22, metalness: .25 });
  private readonly lamp = new THREE.MeshStandardNodeMaterial({ color: "#33452c", emissive: "#33452c", emissiveIntensity: 0, roughness: .35 });
  private disposed = false;
  constructor() {
    this.group.name = "wave-machine";
    const box = (w: number, h: number, d: number, r: number, material: THREE.Material, parent: THREE.Group = this.group) => {
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), material);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.layers.set(0);
      parent.add(mesh); this.meshes.push(mesh); return mesh;
    };
    this.casing = box(.052, .043, .083, .009, this.ceramic);
    this.casing.name = "wave-machine-casing"; this.casing.position.set(-.315, BASIN.rim + .021, 0);
    const foot = box(.048, .005, .077, .002, this.trim); foot.position.set(-.315, BASIN.rim + .0015, 0);
    const arm = box(.050, .009, .013, .003, this.blade); arm.position.set(-.280, .127, 0);
    const hub = box(.014, .018, .023, .005, this.ceramic); hub.position.set(-.255, .127, 0);
    const lamp = box(.005, .002, .016, .001, this.lamp); lamp.position.set(-.313, .139, .018);
    // The visible handle above the water makes the phase readable even through refraction.
    this.paddle.position.set(-.255, .127, 0); this.group.add(this.paddle);
    const stem = box(.007, .045, .012, .002, this.blade, this.paddle); stem.position.y = -.025;
    const plate = box(.006, .037, .154, .003, this.blade, this.paddle); plate.position.y = -.059;
    const cap = box(.009, .005, .156, .002, this.trim, this.paddle); cap.position.y = -.039;
  }
  update(state?: Readonly<WaveMachineSnapshot>): boolean {
    const old = this.paddle.rotation.z;
    this.paddle.rotation.z = state ? Math.sin(state.phase) * state.amplitude * 30 : 0;
    this.lamp.emissiveIntensity = state && state.amplitude > .00001 ? .7 : 0;
    return old !== this.paddle.rotation.z;
  }
  hit(raycaster: THREE.Raycaster): boolean {
    if (!this.group.parent?.visible || this.disposed) return false;
    this.group.updateWorldMatrix(true, true);
    return raycaster.intersectObject(this.casing, false).length > 0;
  }
  dispose(): void {
    if (this.disposed) return; this.disposed = true;
    this.group.removeFromParent(); this.meshes.forEach(mesh => mesh.geometry.dispose());
    for (const material of [this.ceramic, this.trim, this.blade, this.lamp]) material.dispose();
  }
}
