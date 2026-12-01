import * as THREE from "three/webgpu";
import { PRALINE_LEAVES, type PralineLeafId } from "#sim/herbarium.ts";
import type { HerbariumLeaf } from "#world/herbarium-placement.ts";
import { TOWN, TOWN_SCALE as K } from "../physics/town-layout.ts";
import { hash } from "#sim/clock.ts";

/** A biscuit leaf, modelled in code so its outline and engraved cup fragments stay reproducible. */
export function pralineLeafModel(id: PralineLeafId): THREE.Group {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.48);
  shape.bezierCurveTo(-0.55, -0.3, -0.52, 0.18, 0, 0.5);
  shape.bezierCurveTo(0.52, 0.18, 0.55, -0.3, 0, -0.48);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.065,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 1,
    steps: 1,
    curveSegments: 12,
  });
  const group = new THREE.Group(),
    biscuit = new THREE.Mesh(geometry, new THREE.MeshStandardNodeMaterial({ color: "#d49a52", roughness: 0.85 }));
  group.add(biscuit);
  const points: number[] = [];
  for (const line of PRALINE_LEAVES.find((l) => l.id === id)!.ink)
    for (let n = 1; n < line.length; n++) {
      const a = line[n - 1]!,
        b = line[n]!;
      points.push((a[0] - 50) / 100, (50 - a[1]) / 100, 0.095, (b[0] - 50) / 100, (50 - b[1]) / 100, 0.095);
    }
  const ink = new THREE.BufferGeometry();
  ink.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  group.add(new THREE.LineSegments(ink, new THREE.LineBasicNodeMaterial({ color: "#69401e" })));
  return group;
}
export class PralineLeaves {
  readonly group = new THREE.Group();
  private leaves = new Map<PralineLeafId, THREE.Group>();
  private stamp = "";
  constructor() {
    for (const leaf of PRALINE_LEAVES) {
      const model = pralineLeafModel(leaf.id);
      model.scale.setScalar(0.085);
      model.rotation.x = -Math.PI / 2;
      model.visible = false;
      this.group.add(model);
      this.leaves.set(leaf.id, model);
    }
    this.group.name = "praline-herbarium";
  }
  update(points: readonly HerbariumLeaf[], day: string): void {
    const stamp = day + JSON.stringify(points);
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    for (const [id, model] of this.leaves) {
      const p = points.find((p) => p.id === id);
      model.visible = !!p;
      if (p) {
        model.position.set(p.x, TOWN.base.top * K + 0.006, p.z);
        model.rotation.z = (((hash(`${day}:leaf:${id}`) % 41) - 20) * Math.PI) / 180;
        const material = (model.children[0] as THREE.Mesh).material as THREE.MeshStandardNodeMaterial;
        material.color.set(["#d49a52", "#dca86b", "#c98c4f"][hash(day + id) % 3]!);
      }
    }
  }
  dispose(): void {
    this.group.traverse((n) => {
      if (n instanceof THREE.Mesh || n instanceof THREE.LineSegments) {
        n.geometry.dispose();
        (n.material as THREE.Material).dispose();
      }
    });
    this.group.clear();
  }
}
