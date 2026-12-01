import * as THREE from "three/webgpu";
import {
  abs,
  cameraPosition,
  dot,
  float,
  max,
  mix,
  normalWorld,
  normalize,
  positionWorld,
  smoothstep,
  vec3,
} from "three/tsl";
import { BLOB_RADIUS, LETTER } from "../constants.ts";
import type { SceneDocument, QualityMode } from "../app/types.ts";
import type { RenderQuality } from "../services/quality.ts";
import { resolvedQuality } from "../services/quality.ts";
import type { BodySample } from "../sdf/field.ts";
import { mascotShapeFront, sdMascotUnit, type MascotShape } from "../sdf/mascot-shapes.ts";
import { mascotBodyPoint } from "./mascot.ts";

/** One cloud covers hybrid's object cap at the densest per-mascot count. */
export const MAX_BUBBLE_INSTANCES = 256;

function hash01(id: string, salt: number): number {
  let h = 2166136261;
  for (const char of id) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (salt + 1), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

/** Interior instances taper with quality and mascot count. Static inclusions remain in reduced motion. */
export function bubbleCount(
  _reduced: boolean,
  quality: QualityMode,
  mascotCount = 1,
  settings?: Pick<RenderQuality, "pixelBudget" | "causticSize">,
): number {
  if (mascotCount <= 0) return 0;
  const resolved = resolvedQuality(quality, settings);
  if (mascotCount >= 8) return resolved === "eco" ? 6 : 12;
  if (mascotCount >= 4) return resolved === "eco" ? 8 : 16;
  return resolved === "eco" ? 12 : 32;
}

/** -0.65 sits toward the back of the drop, 0.70 toward the front surface. */
function bubbleDepth(id: string, index: number): number {
  return -0.65 + hash01(id, index + 37) * 1.35;
}

const RISE_LOW = -0.4 * BLOB_RADIUS * 1.28;
const RISE_SPAN = BLOB_RADIUS * 1.28;

/** Height within the rise span after `rise` rest radii of fizz, and a 0–1 size
 * that shrinks a bubble near the top before it reappears at the bottom. */
export function risenHeight(base: number, rise: number): { y: number; size: number } {
  if (rise <= 0) return { y: base, size: 1 };
  const t = ((((base - RISE_LOW + rise * BLOB_RADIUS) % RISE_SPAN) + RISE_SPAN) % RISE_SPAN) / RISE_SPAN;
  const edge = Math.min(t, 1 - t) / 0.12;
  return { y: RISE_LOW + t * RISE_SPAN, size: edge >= 1 ? 1 : Math.max(0, edge * edge * (3 - 2 * edge)) };
}

/** Stable interior rest, in the same metre convention as the face. `rise` lifts it for a happy fizz. */
export function bubbleRest(id: string, index: number, shape: MascotShape = "drop", rise = 0): [number, number, number] {
  let x = (hash01(id, index) - 0.5) * BLOB_RADIUS * 0.88;
  let y = risenHeight((hash01(id, index + 19) - 0.4) * BLOB_RADIUS * 1.28, rise).y;
  if (shape !== "drop")
    for (
      let i = 0;
      i < 8 && sdMascotUnit(x / LETTER.height, y / LETTER.height, 0, shape) * LETTER.height > -0.006;
      i++
    ) {
      x *= 0.8;
      y *= 0.8;
    }
  const front = mascotShapeFront(x, y, 0, shape);
  return [x, y, front[2] * bubbleDepth(id, index)];
}

/** Rest radius in metres, before the shared body deformation.
 * Shallow inclusions are larger; deep ones stay fine. Count is unchanged. */
export function bubbleRadius(id: string, index: number): number {
  const shallow = (bubbleDepth(id, index) + 0.65) / 1.35;
  return (0.00078 + hash01(id, index + 71) ** 2 * 0.00125) * (0.8 + 0.5 * shallow);
}

export class MascotBubbles {
  readonly group = new THREE.Group();
  private readonly geometry = new THREE.SphereGeometry(1, 16, 12);
  // Opaque cutout rims enter Three's transmission capture. Transparent spheres
  // are composited later and cannot be refracted through their enclosing gel.
  // This is a bounded air-inclusion approximation, not a second nested IOR pass.
  private readonly material = new THREE.MeshBasicNodeMaterial({ alphaTest: 0.18, depthWrite: true });
  private readonly scratch = new THREE.Matrix4();
  private mesh: THREE.InstancedMesh | null = null;

  constructor() {
    this.group.name = "jelly-mascot-bubbles";
    this.material.name = "jelly-bubble";
    const facing = abs(dot(normalWorld, normalize(cameraPosition.sub(positionWorld))));
    const rim = float(1).sub(facing);
    // Whole disc, so the gel refracts an air pocket rather than a hollow ring:
    // a pale core, a darker edge, a bright upper rim and one catchlight.
    this.material.opacityNode = float(1);
    const lift = smoothstep(float(-0.25), float(0.55), normalWorld.y);
    // The dark ring is what reads an air pocket against a bright rug or wall;
    // the pale core reads it against a dark room.
    const edge = smoothstep(float(0.22), float(0.7), rim);
    const body = mix(vec3(0.62, 0.74, 0.86), vec3(0.02, 0.05, 0.11), edge);
    const upperRim = lift.mul(smoothstep(float(0.5), float(0.95), rim));
    const catchlight = smoothstep(float(0.9), float(0.97), dot(normalWorld, normalize(vec3(-0.35, 0.75, 0.55))));
    this.material.colorNode = mix(body, vec3(2.5, 2.65, 2.8), max(upperRim, catchlight));
  }

  liveCount(): number {
    if (!this.mesh || !this.mesh.visible) return 0;
    return this.mesh.count;
  }

  get renderResources(): { geometry: THREE.BufferGeometry; material: THREE.Material } {
    return { geometry: this.geometry, material: this.material };
  }

  update(
    document: Readonly<SceneDocument>,
    bodies: readonly BodySample[],
    physicalId: (id: string) => number | null,
    reduced: boolean,
    settings?: Pick<RenderQuality, "pixelBudget" | "causticSize">,
    reviewCount?: number,
    riseOf?: (physicalId: number) => number,
  ): void {
    const mascots = document.engine === "hybrid" ? document.objects.filter((object) => object.mascot) : [];
    const per =
      reviewCount === undefined
        ? bubbleCount(reduced, document.quality, mascots.length, settings)
        : Math.max(0, Math.min(64, Math.floor(reviewCount)));
    let written = 0;
    if (per > 0) {
      const mesh = this.ensureMesh();
      for (const object of mascots) {
        const body = bodies.find((item) => item.id === physicalId(object.id));
        if (!body || body.slurp > 0.98) continue;
        for (let i = 0; i < per && written < MAX_BUBBLE_INSTANCES; i++) {
          // Reduced motion keeps the inclusions where they rest.
          const rise = reduced ? 0 : (riseOf?.(body.id) ?? 0);
          const rest = bubbleRest(object.id, i, body.mascotShape, rise);
          const radius =
            bubbleRadius(object.id, i) * risenHeight((hash01(object.id, i + 19) - 0.4) * BLOB_RADIUS * 1.28, rise).size;
          if (radius < 1e-5) continue;
          const point = mascotBodyPoint(body, rest[0], rest[1], rest[2]);
          // Local affine approximation of the same deformation as the body:
          // preserves size, squash, yaw and cage shear without a second scale.
          const x = mascotBodyPoint(body, rest[0] + radius, rest[1], rest[2]);
          const y = mascotBodyPoint(body, rest[0], rest[1] + radius, rest[2]);
          const z = mascotBodyPoint(body, rest[0], rest[1], rest[2] + radius);
          this.scratch.set(
            x[0] - point[0],
            y[0] - point[0],
            z[0] - point[0],
            point[0],
            x[1] - point[1],
            y[1] - point[1],
            z[1] - point[1],
            point[1],
            x[2] - point[2],
            y[2] - point[2],
            z[2] - point[2],
            point[2],
            0,
            0,
            0,
            1,
          );
          mesh.setMatrixAt(written, this.scratch);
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
