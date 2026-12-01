import * as THREE from "three/webgpu";
/** A fruit hanging on a canopy, as the village draws it. */
export type FruitMark = { x: number; y: number; z: number; fruit: string };
const FRUITS = 256;
const TINTS: Readonly<Record<string, THREE.Color>> = {
  "candied-cherry": new THREE.Color("#d8263f"),
  "marshmallow-peach": new THREE.Color("#f28a6c"),
};

/** Plan 019, phase 3, lot 7: the fruits on the island's bearing trees, one instanced draw, redrawn only when a tree is shaken. */
export class VillageOrchard {
  readonly group = new THREE.Group();
  private fruits = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.017, 14, 10),
    new THREE.MeshStandardNodeMaterial({ roughness: 0.28, metalness: 0.02 }),
    FRUITS,
  );
  private matrix = new THREE.Matrix4();
  private stamp = "";
  constructor() {
    this.fruits.frustumCulled = false;
    this.fruits.count = 0;
    this.fruits.castShadow = true;
    this.group.add(this.fruits);
    this.group.name = "village-orchard";
  }
  update(stamp: string, marks: () => readonly FruitMark[]) {
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    const list = marks(),
      count = Math.min(FRUITS, list.length);
    for (let n = 0; n < count; n++) {
      const m = list[n]!;
      this.fruits.setMatrixAt(n, this.matrix.makeTranslation(m.x, m.y, m.z));
      this.fruits.setColorAt(n, TINTS[m.fruit] ?? TINTS["candied-cherry"]!);
    }
    this.fruits.count = count;
    this.fruits.instanceMatrix.needsUpdate = true;
    if (this.fruits.instanceColor) this.fruits.instanceColor.needsUpdate = true;
  }
  dispose() {
    this.fruits.dispose();
    this.fruits.geometry.dispose();
    (this.fruits.material as THREE.Material).dispose();
    this.group.clear();
  }
}
