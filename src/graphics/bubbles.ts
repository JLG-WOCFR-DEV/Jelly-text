import * as THREE from "three/webgpu";
import { BLOB_RADIUS } from "../constants.ts";
import type { SceneDocument, QualityMode } from "../app/types.ts";
import type { BodySample } from "../sdf/field.ts";
import { mascotRestFront } from "../sdf/mascot-profile.ts";
import { mascotBodyPoint } from "./mascot.ts";

function hash01(id: string, salt: number): number {
  let h = 2166136261;
  for (const char of id) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (salt + 1), 16777619);
  return (h >>> 0) / 4294967295;
}

export function bubbleCount(reduced: boolean, quality: QualityMode): number {
  if (reduced) return 0;
  return quality === "eco" ? 3 : 6;
}

/** Stable interior rest, in the same metre convention as the face. */
export function bubbleRest(id: string, index: number): [number, number, number] {
  const x = (hash01(id, index) - 0.5) * BLOB_RADIUS * 0.88;
  const y = (hash01(id, index + 19) - 0.4) * BLOB_RADIUS * 1.28;
  const depth = 0.22 + hash01(id, index + 37) * 0.42;
  const front = mascotRestFront(x, y, 0);
  return [x, y, front[2] * depth];
}

type Cloud = { mesh: THREE.InstancedMesh; count: number };

export class MascotBubbles {
  readonly group = new THREE.Group();
  private readonly clouds = new Map<string, Cloud>();
  private readonly geometry = new THREE.SphereGeometry(BLOB_RADIUS * 0.078, 8, 6);
  private readonly material = new THREE.MeshPhysicalNodeMaterial({
    color: "#f7fbff",
    roughness: 0.12,
    transmission: 1,
    ior: 1.02,
    thickness: 0.006,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  private readonly scratch = new THREE.Object3D();

  constructor() {
    this.group.name = "jelly-mascot-bubbles";
    this.material.name = "jelly-bubble";
  }

  update(
    document: Readonly<SceneDocument>,
    bodies: readonly BodySample[],
    physicalId: (id: string) => number | null,
    reduced: boolean,
  ): void {
    const count = bubbleCount(reduced, document.quality);
    const objects = document.engine === "hybrid" && count > 0 ? document.objects.filter(object => object.mascot) : [];
    const live = new Set(objects.map(object => object.id));
    for (const [id, cloud] of this.clouds) {
      if (!live.has(id)) { this.remove(cloud); this.clouds.delete(id); }
    }
    for (const object of objects) {
      const body = bodies.find(item => item.id === physicalId(object.id));
      if (!body || body.slurp > 0.98) {
        const hidden = this.clouds.get(object.id);
        if (hidden) hidden.mesh.visible = false;
        continue;
      }
      let cloud = this.clouds.get(object.id);
      if (!cloud || cloud.count !== count) {
        if (cloud) this.remove(cloud);
        const mesh = new THREE.InstancedMesh(this.geometry.clone(), this.material, count);
        mesh.frustumCulled = false;
        mesh.renderOrder = 1;
        mesh.name = `bubbles-${object.id}`;
        this.group.add(mesh);
        cloud = { mesh, count };
        this.clouds.set(object.id, cloud);
      }
      cloud.mesh.visible = true;
      cloud.mesh.count = count;
      const squash = Math.max(0.42, body.squash);
      const radius = BLOB_RADIUS * (0.72 + squash * 0.18) * Math.max(0.45, body.scale);
      for (let i = 0; i < count; i++) {
        const rest = bubbleRest(object.id, i);
        const point = mascotBodyPoint(body, rest[0], rest[1], rest[2]);
        this.scratch.position.set(point[0], point[1], point[2]);
        this.scratch.scale.setScalar(radius);
        this.scratch.updateMatrix();
        cloud.mesh.setMatrixAt(i, this.scratch.matrix);
      }
      cloud.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private remove(cloud: Cloud): void {
    cloud.mesh.removeFromParent();
    cloud.mesh.geometry.dispose();
  }

  dispose(): void {
    for (const cloud of this.clouds.values()) this.remove(cloud);
    this.clouds.clear();
    this.geometry.dispose();
    this.material.dispose();
    this.group.removeFromParent();
  }
}
