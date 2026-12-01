import * as THREE from "three/webgpu";
import { ITEMS, type Pickup } from "#sim/items.ts";
import { critter, unassessedFossil } from "#sim/critters.ts";
import { TOWN, TOWN_SCALE } from "../physics/town-layout.ts";
const kindOf = (item: string) =>
  ITEMS.slice(0, 4).some((i) => i.id === item) || item === "candied-cherry" || item === "marshmallow-peach"
    ? item
    : critter(item)?.kind === "shell"
      ? "shell"
      : critter(item)?.kind === "fossil" || unassessedFossil(item)
        ? "fossil"
        : "other";
export class VillagePickups {
  readonly group = new THREE.Group();
  private shapes = new Map<string, THREE.InstancedMesh>();
  private matrix = new THREE.Matrix4();
  constructor() {
    // Shells are fanned cones lying flat; fossils are rough nougat stones; fruits are round, as on their trees.
    for (const row of [
      ...ITEMS.slice(0, 4),
      { id: "shell", color: "#f7e1d6" },
      { id: "fossil", color: "#d9b98a" },
      { id: "candied-cherry", color: "#d8263f" },
      { id: "marshmallow-peach", color: "#f28a6c" },
      { id: "other", color: undefined },
    ]) {
      const id = row.id,
        color = row.color;
      const geo =
        id === "sugar"
          ? new THREE.OctahedronGeometry(0.009)
          : id === "berlingot"
            ? new THREE.ConeGeometry(0.011, 0.019, 4)
            : id === "shell"
              ? new THREE.ConeGeometry(0.011, 0.006, 9)
              : id === "fossil"
                ? new THREE.DodecahedronGeometry(0.008)
                : id === "candied-cherry" || id === "marshmallow-peach"
                  ? new THREE.SphereGeometry(0.013, 12, 9)
                  : new THREE.SphereGeometry(0.009, 8, 6);
      const mesh = new THREE.InstancedMesh(
        geo,
        new THREE.MeshStandardNodeMaterial({ color: color ?? "#f5bdce", roughness: 0.32, metalness: 0.05 }),
        128,
      );
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.shapes.set(id, mesh);
    }
  }
  update(items: readonly Pickup[], time: number, reduced: boolean): void {
    for (const [kind, mesh] of this.shapes) {
      const selected = items.filter((p) => kindOf(p.item) === kind);
      mesh.count = Math.min(128, selected.length);
      selected.slice(0, 128).forEach((p, i) => {
        this.matrix.makeTranslation(
          p.x,
          (p.y ?? TOWN.base.top * TOWN_SCALE) + 0.015 + (reduced ? 0 : Math.sin(time * 2 + i) * 0.003),
          p.z,
        );
        mesh.setMatrixAt(i, this.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  dispose(): void {
    for (const mesh of this.shapes.values()) {
      mesh.dispose();
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.group.clear();
  }
}
