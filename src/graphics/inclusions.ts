import * as THREE from "three/webgpu";
import { vec3 } from "three/tsl";
import type { SceneDocument } from "../app/types.ts";
import { LETTER } from "../constants.ts";
import type { FlavorName } from "../flavors.ts";
import type { BodySample } from "../sdf/field.ts";
import { getGlyph } from "../sdf/glyphs.ts";
import { mascotBodyPoint } from "./mascot.ts";

export type InclusionKind = "segment" | "berries" | "cube" | "block";

type InclusionSpec = {
  kind: InclusionKind;
  color: readonly [number, number, number];
};

function srgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  const channel = (value: number) => {
    const s = value / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return [channel((n >> 16) & 255), channel((n >> 8) & 255), channel(n & 255)];
}

/** Named gels only. Lime, strawberry, blueberry and lemon stay clear of this field. */
const NAMED: Partial<Record<FlavorName, InclusionSpec>> = {
  yuzu: { kind: "segment", color: srgb("#ff5c00") },
  cassis: { kind: "berries", color: srgb("#2a081c") },
  cola: { kind: "cube", color: srgb("#3a1608") },
  tofu: { kind: "block", color: srgb("#f0d7a4") },
};

export function flavorInclusion(name: FlavorName): InclusionKind | null {
  return NAMED[name]?.kind ?? null;
}

/** Longest stroke centre, in glyph unit space. A drop sits just above its middle. */
export function inclusionAnchor(char: string): [number, number, number] {
  const glyph = getGlyph(char);
  if (glyph.kind === "blob") return [0, 0.01, 0];
  let best = glyph.capsules[0]!;
  let bestLen = -1;
  for (const capsule of glyph.capsules) {
    const len = Math.hypot(capsule.bx - capsule.ax, capsule.by - capsule.ay);
    if (len > bestLen) {
      best = capsule;
      bestLen = len;
    }
  }
  const ox = glyph.width / 2;
  return [(best.ax + best.bx) / 2 - ox, (best.ay + best.by) / 2 - 0.5, 0];
}

const BERRIES: readonly [number, number, number][] = [
  [0.01, 0.008, 0],
  [-0.009, 0.006, 0],
  [0, -0.01, 0],
];

export type InclusionPiece = {
  kind: InclusionKind;
  unit: readonly [number, number, number];
  /** Half-extent along x, y, z, in metres, before the body deformation. */
  half: readonly [number, number, number];
};

export function inclusionPieces(char: string, kind: InclusionKind): readonly InclusionPiece[] {
  const anchor = inclusionAnchor(char);
  const at = (dx: number, dy: number, dz: number, half: readonly [number, number, number]): InclusionPiece => ({
    kind,
    unit: [anchor[0] + dx, anchor[1] + dy, anchor[2] + dz],
    half,
  });
  if (kind === "berries") return BERRIES.map((offset) => at(offset[0], offset[1], offset[2], [0.0021, 0.0021, 0.0015]));
  if (kind === "segment") return [at(0, 0, 0, [0.0024, 0.0034, 0.00135])];
  if (kind === "cube") return [at(0, 0, 0, [0.0026, 0.0026, 0.0017])];
  return [at(0, 0, 0, [0.0032, 0.0022, 0.0016])];
}

/** Unit glyph point into the same world frame as the gel. */
export function inclusionPoint(
  body: BodySample,
  unitX: number,
  unitY: number,
  unitZ: number,
): [number, number, number] {
  return mascotBodyPoint(body, unitX * LETTER.height, unitY * LETTER.height, unitZ * LETTER.height);
}

const MAX_INCLUSIONS = 128;
const KINDS: readonly InclusionKind[] = ["segment", "berries", "cube", "block"];

export class InclusionField {
  readonly group = new THREE.Group();
  private readonly scratch = new THREE.Matrix4();
  private readonly meshes = new Map<InclusionKind, THREE.InstancedMesh>();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor() {
    this.group.name = "jelly-inclusions";
    this.mesh("segment", new THREE.SphereGeometry(1, 18, 12), NAMED.yuzu!.color);
    this.mesh("berries", new THREE.SphereGeometry(1, 12, 10), NAMED.cassis!.color);
    this.mesh("cube", new THREE.BoxGeometry(2, 2, 2), NAMED.cola!.color);
    this.mesh("block", new THREE.BoxGeometry(2, 2, 2), NAMED.tofu!.color);
  }

  liveCount(): number {
    let count = 0;
    for (const mesh of this.meshes.values()) if (mesh.visible) count += mesh.count;
    return count;
  }

  update(
    document: Readonly<SceneDocument>,
    bodies: readonly BodySample[],
    physicalId: (id: string) => number | null,
  ): void {
    const written: Record<InclusionKind, number> = { segment: 0, berries: 0, cube: 0, block: 0 };
    if (document.engine === "hybrid") {
      for (const object of document.objects) {
        if (object.prop) continue;
        const kind = flavorInclusion(object.flavor);
        if (!kind) continue;
        const body = bodies.find((item) => item.id === physicalId(object.id));
        if (!body || body.slurp > 0.98) continue;
        const mesh = this.meshes.get(kind)!;
        for (const piece of inclusionPieces(object.char, kind)) {
          if (written[kind] >= MAX_INCLUSIONS) break;
          const [ux, uy, uz] = piece.unit;
          const [hx, hy, hz] = piece.half;
          const point = inclusionPoint(body, ux, uy, uz);
          const x = inclusionPoint(body, ux + hx / LETTER.height, uy, uz);
          const y = inclusionPoint(body, ux, uy + hy / LETTER.height, uz);
          const z = inclusionPoint(body, ux, uy, uz + hz / LETTER.height);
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
          mesh.setMatrixAt(written[kind], this.scratch);
          written[kind] += 1;
        }
      }
    }
    for (const kind of KINDS) {
      const mesh = this.meshes.get(kind)!;
      mesh.count = written[kind];
      mesh.visible = written[kind] > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mesh of this.meshes.values()) {
      mesh.removeFromParent();
      mesh.dispose();
    }
    this.meshes.clear();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.group.removeFromParent();
  }

  private mesh(kind: InclusionKind, geometry: THREE.BufferGeometry, color: readonly [number, number, number]): void {
    const material = new THREE.MeshBasicNodeMaterial();
    material.name = `jelly-inclusion-${kind}`;
    material.colorNode = vec3(color[0], color[1], color[2]);
    material.toneMapped = false;
    material.depthWrite = true;
    const mesh = new THREE.InstancedMesh(geometry, material, MAX_INCLUSIONS);
    mesh.name = `jelly-inclusion-${kind}`;
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    mesh.count = 0;
    mesh.visible = false;
    this.group.add(mesh);
    this.meshes.set(kind, mesh);
    this.geometries.push(geometry);
    this.materials.push(material);
  }
}
