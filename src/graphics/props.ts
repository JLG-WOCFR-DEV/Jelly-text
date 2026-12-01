import * as THREE from "three/webgpu";
import type { SceneDocument } from "../app/types.ts";
import { solidFromPosition, solidExtents, type SolidBody } from "../physics/solids.ts";
import { loadSalon, type SalonDecor } from "./salon.ts";
import { decorBase, decorTurn, decorSpec, type DecorItemId } from "#sim/catalogue.ts";
import villageItemsUrl from "../assets/village-items.glb?url";
import { pralineLeafModel } from "./praline-leaf.ts";
import { frostLanternModel } from "./frost-walk.ts";

const PROP_COLOR: Record<string, string> = {
  blueberry: "#C5C9C0",
  lime: "#B7C4B4",
  strawberry: "#C4A090",
  lemon: "#D5D2C8",
};

/** Unit wedge. Scaling by (hx, hy, hz) matches heightOnSolid. */
function rampGeometry(): THREE.BufferGeometry {
  const position = new Float32Array([-1, -1, -1, -1, -1, 1, 1, -1, -1, 1, -1, 1, 1, 1, -1, 1, 1, 1]);
  const index = [0, 4, 5, 0, 5, 1, 0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4, 0, 2, 4, 1, 5, 3];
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
  private library: SalonDecor | null = null;
  private loading: Promise<void> | null = null;
  private disposed = false;
  private ghost: THREE.Mesh | null = null;
  private ghostId: DecorItemId | null = null;
  private ensure() {
    this.loading ??= loadSalon(villageItemsUrl)
      .then((library) => {
        if (this.disposed) library.dispose();
        else this.library = library;
      })
      .catch(() => {
        this.loading = null;
      });
  }
  private model(mesh: THREE.Mesh, id: DecorItemId, ghost = false) {
    if (decorBase(id) === "frostlantern") {
      if (mesh.children.some((c) => c.userData.villageModel)) return;
      const model = frostLanternModel();
      model.userData.villageModel = true;
      if (ghost) {
        const materials = new Set<THREE.Material>();
        model.traverse((n) => {
          if (n instanceof THREE.Mesh || n instanceof THREE.LineSegments) {
            materials.add(n.material as THREE.Material);
            n.material = (mesh.material as THREE.Material).clone();
          }
        });
        for (const m of materials) m.dispose();
      }
      (mesh.material as THREE.Material).visible = false;
      mesh.add(model);
      return;
    }
    if (decorBase(id) === "leafstamp") {
      if (mesh.children.some((c) => c.userData.villageModel)) return;
      const model = new THREE.Group();
      model.userData.villageModel = true;
      const material = new THREE.MeshStandardNodeMaterial({ color: "#c88a49", roughness: 0.75 });
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.49, 0.18, 20), material);
      foot.position.y = -0.38;
      model.add(foot);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.23, 0.7, 16), material);
      handle.position.y = 0.02;
      model.add(handle);
      const leaf = pralineLeafModel("tree");
      leaf.rotation.x = -Math.PI / 2;
      leaf.scale.setScalar(0.72);
      leaf.position.y = 0.39;
      model.add(leaf);
      if (ghost) {
        model.traverse((n) => {
          if (n instanceof THREE.Mesh) {
            const old = n.material as THREE.Material;
            if (old !== material) old.dispose();
            n.material = (mesh.material as THREE.Material).clone();
          }
        });
        material.dispose();
      }
      (mesh.material as THREE.Material).visible = false;
      mesh.add(model);
      return;
    }
    if (!this.library || mesh.children.some((c) => c.userData.villageModel)) return;
    const source = this.library.group.getObjectByName(`village_${decorBase(id)}`);
    if (!source) return;
    const model = source.clone(true);
    model.visible = true;
    model.matrixAutoUpdate = true;
    model.position.set(0, 0, 0);
    model.updateMatrix();
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model),
      size = box.getSize(new THREE.Vector3()),
      center = box.getCenter(new THREE.Vector3());
    model.scale.set(1 / size.x, 1 / size.y, 1 / size.z);
    model.position.set(-center.x / size.x, -0.5 - box.min.y / size.y, -center.z / size.z);
    model.updateMatrix();
    model.userData.villageModel = true;
    model.traverse((n) => {
      if (n instanceof THREE.Mesh) {
        n.userData.villageShared = true;
        if (ghost) {
          n.material = (mesh.material as THREE.Material).clone();
          n.userData.villageGhost = true;
        }
      }
    });
    (mesh.material as THREE.Material).visible = false;
    mesh.add(model);
  }
  private release(mesh: THREE.Mesh) {
    const materials = new Set<THREE.Material>();
    mesh.traverse((n) => {
      if (!(n instanceof THREE.Mesh || n instanceof THREE.LineSegments) || n === mesh) return;
      if (!n.userData.villageShared) n.geometry.dispose();
      if (!n.userData.villageShared || n.userData.villageGhost) materials.add(n.material as THREE.Material);
    });
    for (const material of materials) material.dispose();
    if (mesh.geometry !== this.rampShape) mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  }
  preview(id: DecorItemId | null, position?: readonly number[], valid = true) {
    if (!id) {
      if (this.ghost) {
        this.release(this.ghost);
        this.ghost.removeFromParent();
        this.ghost = null;
      }
      this.ghostId = null;
      return;
    }
    this.ensure();
    if (this.ghostId !== id) {
      this.preview(null);
      this.ghostId = id;
      this.ghost = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshBasicNodeMaterial({
          color: valid ? "#6e9868" : "#bb5863",
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        }),
      );
      this.group.add(this.ghost);
    }
    const mesh = this.ghost!,
      spec = decorSpec(id),
      extent = solidExtents(spec.prop, spec.size);
    this.model(mesh, id, true);
    mesh.position.fromArray(position!);
    mesh.rotation.y = (decorTurn(id) * Math.PI) / 2;
    mesh.scale.set(2 * extent.hx, 2 * extent.hy, 2 * extent.hz);
    mesh.traverse((n) => {
      if (n instanceof THREE.Mesh) {
        const mat = n.material as THREE.MeshBasicNodeMaterial;
        mat.color.set(valid ? "#6e9868" : "#bb5863");
      }
    });
  }
  constructor() {
    this.group.name = "jelly-props";
  }

  solids(document: Readonly<SceneDocument>): SolidBody[] {
    return document.objects
      .filter((object) => object.prop)
      .map((object) => solidFromPosition(object.id, object.prop!, object.position, object.geometry.size));
  }

  update(document: Readonly<SceneDocument>): SolidBody[] {
    const solids = this.solids(document);
    const live = new Set(solids.map((solid) => solid.id));
    for (const [id, mesh] of this.meshes)
      if (!live.has(id)) {
        this.group.remove(mesh);
        this.release(mesh);
        this.meshes.delete(id);
      }
    for (const solid of solids) {
      let mesh = this.meshes.get(solid.id);
      if (!mesh) {
        const source = document.objects.find((object) => object.id === solid.id);
        const geometry =
          solid.kind === "ramp"
            ? this.rampShape
            : solid.kind === "post"
              ? new THREE.CylinderGeometry(0.5, 0.5, 1, 32)
              : new THREE.BoxGeometry(1, 1, 1);
        const material = new THREE.MeshPhysicalNodeMaterial({
          color: solid.kind === "post" ? "#d8b073" : (PROP_COLOR[source?.flavor ?? ""] ?? PROP_COLOR.blueberry),
          roughness: 0.92,
          metalness: 0,
        });
        mesh = new THREE.Mesh(geometry, material);
        if (solid.id === "village-mailbox") {
          const box = new THREE.Mesh(
            new THREE.BoxGeometry(2.2, 0.38, 1.4),
            new THREE.MeshStandardNodeMaterial({ color: "#d68d95", roughness: 0.7 }),
          );
          box.position.y = 0.27;
          mesh.add(box);
          const slot = new THREE.Mesh(
            new THREE.BoxGeometry(1.3, 0.035, 0.025),
            new THREE.MeshStandardNodeMaterial({ color: "#49312f" }),
          );
          slot.position.set(0, 0.3, 0.71);
          mesh.add(slot);
        }
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.name = `prop-${solid.id}`;
        this.group.add(mesh);
        this.meshes.set(solid.id, mesh);
      }
      mesh.position.set(solid.px, solid.py, solid.pz);
      mesh.rotation.set(0, 0, 0);
      const decor = document.objects.find((o) => o.id === solid.id)?.decorItem;
      if (decor) {
        this.ensure();
        this.model(mesh, decor);
        mesh.rotation.y = (decorTurn(decor) * Math.PI) / 2;
      }
      mesh.scale.set(
        solid.kind === "ramp" ? solid.hx : solid.hx * 2,
        solid.kind === "ramp" ? solid.hy : solid.hy * 2,
        solid.kind === "ramp" ? solid.hz : solid.hz * 2,
      );
    }
    return solids;
  }

  dispose(): void {
    this.disposed = true;
    this.preview(null);
    for (const mesh of this.meshes.values()) {
      this.group.remove(mesh);
      this.release(mesh);
    }
    this.meshes.clear();
    this.rampShape.dispose();
    this.library?.dispose();
  }
}
