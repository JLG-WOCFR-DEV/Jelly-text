import * as THREE from "three/webgpu";
import { BLOB_RADIUS } from "../constants.ts";
import type { SceneDocument, QualityMode } from "../app/types.ts";
import type { RenderQuality } from "../services/quality.ts";
import { resolvedQuality } from "../services/quality.ts";
import type { BodySample } from "../sdf/field.ts";
import { mascotRestFront } from "../sdf/mascot-profile.ts";
import { mascotBodyPoint } from "./mascot.ts";

/** One cloud covers hybrid's object cap at the densest per-mascot count. */
export const MAX_BUBBLE_INSTANCES = 64;

function hash01(id: string, salt: number): number {
  let h = 2166136261;
  for (const char of id) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (salt + 1), 16777619);
  return (h >>> 0) / 4294967295;
}

/** Interior instances taper with quality and mascot count. Reduced motion drops them. */
export function bubbleCount(
  reduced: boolean,
  quality: QualityMode,
  mascotCount = 1,
  settings?: Pick<RenderQuality, "pixelBudget" | "causticSize">,
): number {
  if (reduced || mascotCount <= 0) return 0;
  const resolved = resolvedQuality(quality, settings);
  if (mascotCount >= 8) return resolved === "eco" ? 0 : 2;
  if (mascotCount >= 4) return resolved === "eco" ? 2 : 4;
  return resolved === "eco" ? 3 : 6;
}

/** Slow interior drift, a fraction of the radius. Reduced motion stays put. Letters never call this. */
export function bubbleDrift(id: string, index: number, time: number, reduced: boolean): [number, number, number] {
  if (reduced || !Number.isFinite(time)) return [0, 0, 0];
  const amp = BLOB_RADIUS * 0.11;
  const phase = hash01(id, index + 3) * Math.PI * 2;
  const slow = time * 0.42;
  return [
    Math.sin(slow + phase) * amp,
    Math.cos(slow * 0.73 + phase) * amp * 0.55,
    Math.sin(slow * 0.51 + phase * 1.2) * amp * 0.35,
  ];
}

/** Stable interior rest, in the same metre convention as the face. */
export function bubbleRest(id: string, index: number): [number, number, number] {
  const x = (hash01(id, index) - 0.5) * BLOB_RADIUS * 0.88;
  const y = (hash01(id, index + 19) - 0.4) * BLOB_RADIUS * 1.28;
  const depth = 0.18 + hash01(id, index + 37) * 0.32;
  const front = mascotRestFront(x, y, 0);
  return [x, y, front[2] * depth];
}

export class MascotBubbles {
  readonly group = new THREE.Group();
  private readonly geometry = new THREE.SphereGeometry(BLOB_RADIUS * 0.078, 8, 6);
  private readonly material = new THREE.MeshPhysicalNodeMaterial({
    color: "#f7fbff",
    roughness: 0.18,
    transmission: 1,
    ior: 1.02,
    thickness: 0.006,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  private readonly scratch = new THREE.Object3D();
  private mesh: THREE.InstancedMesh | null = null;

  constructor() {
    this.group.name = "jelly-mascot-bubbles";
    this.material.name = "jelly-bubble";
  }

  liveCount(): number {
    if (!this.mesh || !this.mesh.visible) return 0;
    return this.mesh.count;
  }

  update(
    document: Readonly<SceneDocument>,
    bodies: readonly BodySample[],
    physicalId: (id: string) => number | null,
    reduced: boolean,
    settings?: Pick<RenderQuality, "pixelBudget" | "causticSize">,
    time = 0,
  ): void {
    const carriers = document.engine === "hybrid"
      ? document.objects.filter(object => object.char === "blob" && !object.prop)
      : [];
    const per = bubbleCount(reduced, document.quality, carriers.length, settings);
    let written = 0;
    if (per > 0) {
      const mesh = this.ensureMesh();
      for (const object of carriers) {
        const body = bodies.find(item => item.id === physicalId(object.id));
        if (!body || body.slurp > 0.98) continue;
        const squash = Math.max(0.42, body.squash);
        const radius = BLOB_RADIUS * (0.55 + squash * 0.16) * Math.max(0.45, body.scale);
        for (let i = 0; i < per && written < MAX_BUBBLE_INSTANCES; i++) {
          const rest = bubbleRest(object.id, i);
          const drift = bubbleDrift(object.id, i, time, reduced);
          const point = mascotBodyPoint(body, rest[0] + drift[0], rest[1] + drift[1], rest[2] + drift[2]);
          this.scratch.position.set(point[0], point[1], point[2]);
          this.scratch.scale.setScalar(radius);
          this.scratch.updateMatrix();
          mesh.setMatrixAt(written, this.scratch.matrix);
          written += 1;
        }
      }
      mesh.count = written;
      mesh.visible = written > 0;
      mesh.instanceMatrix.needsUpdate = true;
    } else if (this.mesh) {
      this.mesh.count = 0;
      this.mesh.visible = false;
    }
  }

  private ensureMesh(): THREE.InstancedMesh {
    if (this.mesh) return this.mesh;
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, MAX_BUBBLE_INSTANCES);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    mesh.name = "jelly-bubbles";
    mesh.count = 0;
    mesh.visible = false;
    this.group.add(mesh);
    this.mesh = mesh;
    return mesh;
  }

  dispose(): void {
    if (this.mesh) {
      this.mesh.removeFromParent();
      this.mesh.dispose();
      this.mesh = null;
    }
    this.geometry.dispose();
    this.material.dispose();
    this.group.removeFromParent();
  }
}
