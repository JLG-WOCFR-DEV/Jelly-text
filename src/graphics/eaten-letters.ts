import * as THREE from "three/webgpu";
import type { EatenLetter, SceneDocument } from "../app/types.ts";
import { LETTER } from "../constants.ts";
import { JELLY_FLAVORS } from "../flavors.ts";
import type { BodySample } from "../sdf/field.ts";
import { getGlyph } from "../sdf/glyphs.ts";
import { sdMascotUnit, type MascotShape } from "../sdf/mascot-shapes.ts";
import { mascotSurfacePoint } from "./mascot.ts";

/** Swallowed letters are drawn as small beads along their glyph capsules, sunk
 * just under the belly skin so only their caps break through, as the face is
 * drawn on the surface. Deeper, the thick gel's refraction offset scatters a
 * single small object out of the transmitted backdrop. */
export const EATEN_SCALE = 0.016;
const MAX_BEADS = 1024;
const MAX_BEADS_PER_CAPSULE = 8;

/** Rest slots in metres at size 1, same convention as the face and bubbles. */
const SLOTS: readonly (readonly [number, number])[] = [
  [0, -0.017],
  [-0.013, -0.013],
  [0.013, -0.013],
  [-0.007, -0.023],
  [0.007, -0.023],
  [0, -0.028],
];
/** How far a bead centre sits under the skin, in bead radii: its cap shows. */
const SINK = 0.7;

function hash01(text: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967295;
}

export type EatenBead = { x: number; y: number; radius: number };

/** Beads of one glyph in its local plane, centred, in metres. */
export function glyphBeads(char: string, scale = EATEN_SCALE): EatenBead[] {
  const glyph = getGlyph(char);
  if (glyph.kind !== "letter") return [];
  const ox = glyph.width / 2,
    beads: EatenBead[] = [];
  for (const capsule of glyph.capsules) {
    const length = Math.hypot(capsule.bx - capsule.ax, capsule.by - capsule.ay);
    const count = Math.max(2, Math.min(MAX_BEADS_PER_CAPSULE, Math.ceil(length / Math.max(1e-3, capsule.r * 0.9)) + 1));
    for (let k = 0; k < count; k++) {
      const t = k / (count - 1);
      beads.push({
        x: (capsule.ax + (capsule.bx - capsule.ax) * t - ox) * scale,
        y: (capsule.ay + (capsule.by - capsule.ay) * t - 0.5) * scale,
        radius: capsule.r * scale * 1.15,
      });
    }
  }
  for (const dot of glyph.dots)
    beads.push({ x: (dot.x - ox) * scale, y: (dot.y - 0.5) * scale, radius: dot.r * scale * 1.15 });
  return beads;
}

/** Belly position of the n-th swallowed letter, in the face's rest xy, kept inside the shape. */
export function eatenSlot(index: number, shape: MascotShape = "drop"): [number, number] {
  let [x, y] = SLOTS[index % SLOTS.length]!;
  for (let i = 0; i < 8 && sdMascotUnit(x / LETTER.height, y / LETTER.height, 0, shape) * LETTER.height > -0.008; i++) {
    x *= 0.8;
    y *= 0.8;
  }
  return [x, y];
}

export class EatenLetters {
  readonly group = new THREE.Group();
  private readonly geometry = new THREE.SphereGeometry(1, 10, 8);
  // Unlit and brighter than white, like the bubble rims: blue gel absorbs most of
  // the light on its way out, and a lit candy colour would sink into the tint.
  private readonly material = new THREE.MeshStandardNodeMaterial({ roughness: 0.3, metalness: 0 });
  private readonly scratch = new THREE.Matrix4();
  private readonly color = new THREE.Color();
  private readonly white = new THREE.Color(1, 1, 1);
  private readonly gel = new THREE.Color();
  private readonly beads = new Map<string, EatenBead[]>();
  private mesh: THREE.InstancedMesh | null = null;

  constructor() {
    this.group.name = "jelly-eaten-letters";
    this.material.name = "jelly-eaten";
  }

  liveCount(): number {
    return this.mesh?.visible ? this.mesh.count : 0;
  }

  private glyph(char: string): EatenBead[] {
    let beads = this.beads.get(char);
    if (!beads) {
      beads = glyphBeads(char);
      this.beads.set(char, beads);
    }
    return beads;
  }

  update(
    document: Readonly<SceneDocument>,
    bodies: readonly BodySample[],
    physicalId: (id: string) => number | null,
  ): void {
    let written = 0;
    if (document.engine === "hybrid") {
      for (const object of document.objects) {
        if (!object.mascot || !object.eaten?.length) continue;
        const body = bodies.find((item) => item.id === physicalId(object.id));
        if (!body || body.slurp > 0.98) continue;
        object.eaten.forEach((letter, index) => {
          written = this.place(letter, index, object.id, body, written);
        });
      }
    }
    if (this.mesh) {
      this.mesh.count = written;
      this.mesh.visible = written > 0;
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }

  private place(letter: EatenLetter, index: number, owner: string, body: BodySample, written: number): number {
    const beads = this.glyph(letter.char);
    if (!beads.length) return written;
    const mesh = this.ensureMesh();
    const [cx, cy] = eatenSlot(index, body.mascotShape);
    // Body scale at the letter: a bead keeps its size relative to the gel.
    const a = mascotSurfacePoint(body, cx, cy),
      b = mascotSurfacePoint(body, cx + 1e-3, cy);
    const scale = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 1e3;
    const tilt = (hash01(owner + letter.char, index) - 0.5) * 0.7,
      cos = Math.cos(tilt),
      sin = Math.sin(tilt);
    // Seen through the skin: tinted by the gel, yet lifted so a blue letter still reads on blue.
    this.gel.set(JELLY_FLAVORS[body.flavor].surface);
    this.color.set(JELLY_FLAVORS[letter.flavor].surface).lerp(this.white, 0.25).lerp(this.gel, 0.3);
    for (const bead of beads) {
      if (written >= MAX_BEADS) return written;
      const lx = bead.x * cos - bead.y * sin,
        ly = bead.x * sin + bead.y * cos,
        r = bead.radius;
      // Each bead follows the wrapped skin, so the letter bends with the body.
      const p = mascotSurfacePoint(body, cx + lx, cy + ly, -r * SINK);
      const size = r * scale;
      this.scratch.makeScale(size, size, size).setPosition(p[0], p[1], p[2]);
      mesh.setMatrixAt(written, this.scratch);
      mesh.setColorAt(written, this.color);
      written += 1;
    }
    return written;
  }

  private ensureMesh(): THREE.InstancedMesh {
    if (this.mesh) return this.mesh;
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, MAX_BEADS);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    mesh.name = "jelly-eaten";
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
