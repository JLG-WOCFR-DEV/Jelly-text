import * as THREE from "three/webgpu";
import type { SceneDocument } from "../app/types.ts";
import { solidFromPosition, type SolidBody } from "../physics/solids.ts";

export class PropMeshes {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<string, THREE.Mesh>();
  private readonly blockMat: THREE.MeshPhysicalNodeMaterial;
  private readonly rampMat: THREE.MeshPhysicalNodeMaterial;
  constructor() {
    this.group.name = "jelly-props";
    this.blockMat = new THREE.MeshPhysicalNodeMaterial({ color: "#c4a07a", roughness: .62, metalness: 0 });
    this.rampMat = new THREE.MeshPhysicalNodeMaterial({ color: "#9a7a58", roughness: .58, metalness: 0 });
  }

  solids(document: Readonly<SceneDocument>): SolidBody[] {
    return document.objects.filter(object => object.prop).map(object => solidFromPosition(object.id, object.prop!, object.position, object.geometry.size));
  }

  update(document: Readonly<SceneDocument>): SolidBody[] {
    const solids = this.solids(document);
    const live = new Set(solids.map(solid => solid.id));
    for (const [id, mesh] of this.meshes) if (!live.has(id)) { this.group.remove(mesh); mesh.geometry.dispose(); this.meshes.delete(id); }
    for (const solid of solids) {
      let mesh = this.meshes.get(solid.id);
      if (!mesh) {
        const geometry = solid.kind === "ramp" ? new THREE.BoxGeometry(1, 1, 1) : new THREE.BoxGeometry(1, 1, 1);
        mesh = new THREE.Mesh(geometry, solid.kind === "ramp" ? this.rampMat : this.blockMat);
        mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = `prop-${solid.id}`;
        this.group.add(mesh); this.meshes.set(solid.id, mesh);
      }
      mesh.position.set(solid.px, solid.py, solid.pz);
      mesh.scale.set(solid.hx * 2, solid.hy * 2, solid.hz * 2);
      if (solid.kind === "ramp") mesh.rotation.z = -0.48;
    }
    return solids;
  }

  dispose(): void {
    for (const mesh of this.meshes.values()) { this.group.remove(mesh); mesh.geometry.dispose(); }
    this.meshes.clear();
    this.blockMat.dispose(); this.rampMat.dispose();
  }
}
