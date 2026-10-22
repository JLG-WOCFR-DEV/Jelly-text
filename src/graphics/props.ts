import * as THREE from "three/webgpu";
import type { SceneDocument } from "../app/types.ts";
import { solidFromPosition, type SolidBody } from "../physics/solids.ts";

const PROP_COLOR: Record<string, string> = {
  blueberry: "#C5C9C0",
  lime: "#B7C4B4",
  strawberry: "#C4A090",
  lemon: "#D5D2C8",
};

/** Unit wedge. Scaling by (hx, hy, hz) matches heightOnSolid. */
function rampGeometry(): THREE.BufferGeometry {
  const position = new Float32Array([
    -1, -1, -1, -1, -1, 1, 1, -1, -1, 1, -1, 1, 1, 1, -1, 1, 1, 1,
  ]);
  const index = [
    0, 4, 5, 0, 5, 1,
    0, 1, 3, 0, 3, 2,
    2, 3, 5, 2, 5, 4,
    0, 2, 4,
    1, 5, 3,
  ];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export class PropMeshes {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<string, THREE.Mesh>();
  private readonly rampShape = rampGeometry();
  constructor() {
    this.group.name = "jelly-props";
  }

  solids(document: Readonly<SceneDocument>): SolidBody[] {
    return document.objects.filter(object => object.prop).map(object => solidFromPosition(object.id, object.prop!, object.position, object.geometry.size));
  }

  update(document: Readonly<SceneDocument>): SolidBody[] {
    const solids = this.solids(document);
    const live = new Set(solids.map(solid => solid.id));
    for (const [id, mesh] of this.meshes) if (!live.has(id)) {
      this.group.remove(mesh);
      if (mesh.geometry !== this.rampShape) mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      this.meshes.delete(id);
    }
    for (const solid of solids) {
      let mesh = this.meshes.get(solid.id);
      if (!mesh) {
        const source = document.objects.find(object => object.id === solid.id);
        const geometry = solid.kind === "ramp" ? this.rampShape : solid.kind === "post" ? new THREE.CylinderGeometry(.5,.5,1,32) : new THREE.BoxGeometry(1, 1, 1);
        const material = new THREE.MeshPhysicalNodeMaterial({
          color: solid.kind === "post" ? "#d8b073" : PROP_COLOR[source?.flavor ?? ""] ?? PROP_COLOR.blueberry,
          roughness: 0.92,
          metalness: 0,
        });
        mesh = new THREE.Mesh(geometry, material);
        if(solid.id==="village-mailbox"){
          const box=new THREE.Mesh(new THREE.BoxGeometry(2.2,.38,1.4),new THREE.MeshStandardNodeMaterial({color:"#d68d95",roughness:.7}));box.position.y=.27;mesh.add(box);
          const slot=new THREE.Mesh(new THREE.BoxGeometry(1.3,.035,.025),new THREE.MeshStandardNodeMaterial({color:"#49312f"}));slot.position.set(0,.3,.71);mesh.add(slot);
        }
        mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = `prop-${solid.id}`;
        this.group.add(mesh); this.meshes.set(solid.id, mesh);
      }
      mesh.position.set(solid.px, solid.py, solid.pz);
      mesh.rotation.set(0, 0, 0);
      mesh.scale.set(
        solid.kind === "ramp" ? solid.hx : solid.hx * 2,
        solid.kind === "ramp" ? solid.hy : solid.hy * 2,
        solid.kind === "ramp" ? solid.hz : solid.hz * 2,
      );
    }
    return solids;
  }

  dispose(): void {
    for (const mesh of this.meshes.values()) {
      this.group.remove(mesh);
      if (mesh.geometry !== this.rampShape) mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.children.forEach(child=>{if(child instanceof THREE.Mesh){child.geometry.dispose();(child.material as THREE.Material).dispose();}});
    }
    this.meshes.clear();
    this.rampShape.dispose();
  }
}
