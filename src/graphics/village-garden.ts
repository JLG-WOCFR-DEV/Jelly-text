import * as THREE from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
/** A plant as the village draws it: its tile, what it is, how far it has grown and whether it was watered today. */
export type PlantMark = {
  x: number;
  y: number;
  z: number;
  species: string;
  tint: string;
  stage: "sprout" | "bud" | "bloom";
  watered: boolean;
};
const PLANTS = 300;
const STEM = new THREE.Color("#8ccf9a"),
  DAMP = new THREE.Color("#6fb8a6");
/** Heads and stems are modelled small and drawn at this size: a bloom reaches the mascot's cheek. */
const SIZE = 1.8;

/** Mint is a sprig of three beads, the strawberry hangs as a berry, the sugar flower opens five petals round a heart. */
function head(species: string): THREE.BufferGeometry {
  if (species === "mint")
    return mergeGeometries(
      [0, 1, 2].map((n) =>
        new THREE.SphereGeometry(0.0085 - n * 0.0015, 10, 8).translate(n % 2 ? 0.004 : -0.003, n * 0.011, 0),
      ),
    )!;
  if (species === "strawberry") return new THREE.ConeGeometry(0.011, 0.02, 12).rotateX(Math.PI).translate(0, 0.004, 0);
  return mergeGeometries([
    ...Array.from({ length: 5 }, (_, n) =>
      new THREE.SphereGeometry(0.0075, 10, 8)
        .scale(1, 0.55, 1)
        .translate(Math.sin((n * Math.PI * 2) / 5) * 0.0095, 0, Math.cos((n * Math.PI * 2) / 5) * 0.0095),
    ),
    new THREE.SphereGeometry(0.005, 10, 8).translate(0, 0.002, 0),
  ])!;
}

/**
 * Plan 019, phase 3, lot 8: the garden's plants, one instanced draw for the stems and one per species for the heads.
 * A sprout is a short stem, a bud a small closed head, a bloom the full head in its colour. Redrawn only when the
 * garden or the day changes.
 */
export class VillageGarden {
  readonly group = new THREE.Group();
  private stems = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.0022, 0.003, 1, 6).translate(0, 0.5, 0),
    new THREE.MeshStandardNodeMaterial({ roughness: 0.5 }),
    PLANTS,
  );
  private heads = new Map<string, THREE.InstancedMesh>();
  private mark = new THREE.Object3D();
  private tint = new THREE.Color();
  private stamp = "";
  constructor(species: readonly string[]) {
    this.group.name = "village-garden";
    for (const id of species)
      this.heads.set(
        id,
        new THREE.InstancedMesh(
          head(id),
          new THREE.MeshStandardNodeMaterial({ roughness: 0.3, metalness: 0.02 }),
          PLANTS,
        ),
      );
    for (const mesh of [this.stems, ...this.heads.values()]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.castShadow = true;
      this.group.add(mesh);
    }
  }
  update(stamp: string, marks: () => readonly PlantMark[]) {
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    const list = marks().slice(0, PLANTS),
      counts = new Map([...this.heads.keys()].map((id) => [id, 0]));
    list.forEach((m, n) => {
      const height = m.stage === "sprout" ? 0.02 : m.stage === "bud" ? 0.038 : 0.052;
      this.mark.position.set(m.x, m.y, m.z);
      this.mark.rotation.set(0, (n * 2.4) % (Math.PI * 2), 0);
      this.mark.scale.set(SIZE, height, SIZE);
      this.mark.updateMatrix();
      this.stems.setMatrixAt(n, this.mark.matrix);
      this.stems.setColorAt(n, m.watered ? DAMP : STEM);
      if (m.stage === "sprout") return;
      const mesh = this.heads.get(m.species);
      if (!mesh) return;
      const k = counts.get(m.species)!,
        size = (m.stage === "bud" ? 0.5 : 1) * SIZE;
      counts.set(m.species, k + 1);
      this.mark.position.y = m.y + height;
      this.mark.scale.setScalar(size);
      this.mark.updateMatrix();
      // A bud keeps most of its colour for the day it opens.
      mesh.setMatrixAt(k, this.mark.matrix);
      mesh.setColorAt(k, m.stage === "bud" ? this.tint.set(m.tint).lerp(STEM, 0.55) : this.tint.set(m.tint));
    });
    this.stems.count = list.length;
    this.stems.instanceMatrix.needsUpdate = true;
    if (this.stems.instanceColor) this.stems.instanceColor.needsUpdate = true;
    for (const [id, mesh] of this.heads) {
      mesh.count = counts.get(id)!;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  dispose() {
    for (const mesh of [this.stems, ...this.heads.values()]) {
      mesh.dispose();
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.group.clear();
  }
}
