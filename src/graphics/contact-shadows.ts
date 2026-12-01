import * as THREE from "three/webgpu";
import { attribute, float, smoothstep, uniform, uv, vec3 } from "three/tsl";
import { BLOB_RADIUS, LETTER } from "../constants.ts";
import { bodyHalfHeight, type BodySample } from "../sdf/field.ts";
import { glyphAdvance } from "../sdf/glyphs.ts";
import { mascotShapeBounds } from "../sdf/mascot-shapes.ts";
import type { SolidBody } from "../physics/solids.ts";
import { STILL_GROUND_LIGHT, type GroundLightOf } from "./ground-light.ts";

// Contact points match the authored furniture in build-salon.py. All shadows
// share one draw and remain outside the jelly-only caustic pass.
const FURNITURE = [
  [-0.209, -0.345, 0.029, 0.034, 0.34],
  [0.149, -0.345, 0.029, 0.034, 0.34],
  [-0.209, -0.235, 0.029, 0.034, 0.34],
  [0.149, -0.235, 0.029, 0.034, 0.34],
  [-0.343, -0.282, 0.083, 0.083, 0.3],
  [0.393, -0.337, 0.062, 0.062, 0.28],
  [0.266, -0.285, 0.022, 0.022, 0.3],
  [0.32, -0.285, 0.022, 0.022, 0.3],
  [0.293, -0.239, 0.022, 0.022, 0.3],
] as const;
const CAPACITY = FURNITURE.length + 128;
/**
 * Where a shadow is drawn, in the village: the height of the ground under a point, or null over water (no shadow).
 * Elsewhere every shadow lies on the floor, at y = 0.
 */
export type GroundOf = (x: number, z: number) => number | null;
/**
 * Just above its ground, so the blob never fights the surface it lies on. The bend of the game's world (world-bend.ts)
 * is applied vertex by vertex: a disc of two triangles would sink below the curved ground at its middle and leave only
 * its edge showing, a dark line. The disc is cut into an 8 × 8 grid, which keeps it within 0.03 mm of the curve.
 */
export const CONTACT_LIFT = 0.0008;
/** The flat square every contact shadow is drawn on, lying on the ground, cut finely enough to follow the bend. */
export const contactShadowGeometry = (): THREE.BufferGeometry =>
  new THREE.PlaneGeometry(1, 1, 8, 8).rotateX(-Math.PI / 2);
/**
 * The island's ground is pale sugar and cream, where the salon's is wood: the same strength reads as nothing there.
 * Measured on the game page (plan 020, B4): at the salon's strength the shadows did not show on the meadow.
 */
export const VILLAGE_DEPTH = 2.2;
/**
 * The game tone-maps its light (AgX), which flattens a dark veil over bright ground: a disc of strength .6 darkened
 * the sunlit meadow by about a tenth. So in the village the shadows run darker, held full over more of their radius
 * (`VILLAGE_CORE`), and are capped below black.
 */
export const VILLAGE_CORE = 0.4,
  VILLAGE_CAP = 0.92;
/**
 * And wider there. Seen from the game's camera, a gel hides most of its own shadow, and the gel's refraction
 * shows the ground without it (it reads the opaque picture, drawn before any shadow): only the rim around the
 * body is seen, so the rim has to reach out.
 */
export const VILLAGE_SPREAD = 1.7;

/**
 * The soft dark disc every contact shadow is drawn with: `contactStrength` per instance, full up to `core` of its
 * radius and fading to nothing at its rim.
 */
export function contactShadowMaterial(core: number | THREE.Node<"float"> = 0.05): THREE.MeshBasicNodeMaterial {
  const material = new THREE.MeshBasicNodeMaterial({ color: "#635542", transparent: true, depthWrite: false });
  const edge = typeof core === "number" ? float(core) : core,
    falloff = float(1).sub(smoothstep(edge, 1, uv().sub(0.5).length().mul(2)));
  material.opacityNode = attribute<"float">("contactStrength", "float").mul(falloff);
  return material;
}

export class SalonContactShadows {
  readonly mesh: THREE.InstancedMesh;
  private readonly geometry = contactShadowGeometry();
  /** Where the disc starts to fade: late in the village (see `VILLAGE_CORE`), early on the salon's floor. */
  private readonly core = uniform(0.05);
  private readonly material = contactShadowMaterial(this.core);
  private readonly strength = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY), 1);
  private readonly tint = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 3).fill(1), 3);
  private readonly matrix = new THREE.Matrix4();
  private disposed = false;

  constructor() {
    this.geometry.setAttribute("contactStrength", this.strength);
    this.geometry.setAttribute("contactTint", this.tint);
    const base = this.material.color;
    this.material.colorNode = vec3(base.r, base.g, base.b).mul(attribute<"vec3">("contactTint", "vec3"));
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, CAPACITY);
    this.mesh.name = "salon-contact-shadows";
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.strength.setUsage(THREE.DynamicDrawUsage);
    this.tint.setUsage(THREE.DynamicDrawUsage);
  }

  /**
   * `groundOf`, in the village: each shadow lies on the ground under its body (the town's base, a meadow, a plateau)
   * rather than on the salon's floor at y = 0, where the island's ground hid it (plan 020, B4). A body lower than that
   * ground (swimming, in a hole) casts none.
   */
  update(
    bodies: readonly BodySample[],
    salonActive: boolean,
    solids: readonly SolidBody[] = [],
    lightOf: GroundLightOf = () => STILL_GROUND_LIGHT,
    salonShiftZ = 0,
    groundOf: GroundOf | null = null,
  ): void {
    if (this.disposed) return;
    this.mesh.visible = salonActive || bodies.length > 0 || solids.length > 0;
    if (!this.mesh.visible) {
      this.mesh.count = 0;
      return;
    }
    let count = 0,
      matricesChanged = false,
      opacityChanged = false,
      tintChanged = false;
    const put = (
      x: number,
      z: number,
      width: number,
      depth: number,
      opacity: number,
      tint: readonly number[] = [1, 1, 1],
      y = 0.00025,
    ): void => {
      const i = count++,
        offset = i * 16,
        array = this.mesh.instanceMatrix.array;
      if (
        array[offset] !== Math.fround(width) ||
        array[offset + 10] !== Math.fround(depth) ||
        array[offset + 12] !== Math.fround(x) ||
        array[offset + 13] !== Math.fround(y) ||
        array[offset + 14] !== Math.fround(z)
      ) {
        this.matrix.makeScale(width, 1, depth).setPosition(x, y, z);
        this.mesh.setMatrixAt(i, this.matrix);
        matricesChanged = true;
      }
      if (this.strength.array[i] !== Math.fround(opacity)) {
        this.strength.setX(i, opacity);
        opacityChanged = true;
      }
      if (tint.some((value, k) => this.tint.array[i * 3 + k] !== Math.fround(value))) {
        this.tint.setXYZ(i, tint[0]!, tint[1]!, tint[2]!);
        tintChanged = true;
      }
    };
    if (salonActive)
      for (const [x, z, width, depth, opacity] of FURNITURE) put(x, z + salonShiftZ, width, depth, opacity);
    const darkness = groundOf ? VILLAGE_DEPTH : 1,
      wide = groundOf ? VILLAGE_SPREAD : 1,
      cap = groundOf ? VILLAGE_CAP : 0.9;
    this.core.value = groundOf ? VILLAGE_CORE : 0.05;
    /** The ground a shadow lies on, and how high its body stands above it; null: no shadow. */
    const under = (x: number, z: number, bottom: number): { y: number; airborne: number } | null => {
      if (!groundOf) return { y: 0.00025, airborne: Math.max(0, bottom) };
      const ground = groundOf(x, z);
      if (ground === null || bottom < ground - 0.005) return null;
      return { y: ground + CONTACT_LIFT, airborne: Math.max(0, bottom - ground) };
    };
    for (const solid of solids) {
      if (count === CAPACITY) break;
      const at = under(solid.px, solid.pz, solid.py - solid.hy);
      if (!at) continue;
      const spread = 1 + Math.min(0.35, at.airborne * 2);
      put(
        solid.px,
        solid.pz,
        solid.hx * 2.5 * spread * wide,
        solid.hz * 2.5 * spread * wide,
        Math.min(cap, 0.44 * darkness * Math.exp(-at.airborne * 24)),
        undefined,
        at.y,
      );
    }
    for (const body of bodies) {
      if (count === CAPACITY) break;
      if (body.slurp >= 0.98) continue;
      const size = (body.geometry?.size ?? 1) * Math.max(0.04, body.scale * (1 - body.slurp * 0.88));
      const stretch = 1 / Math.sqrt(Math.max(0.42, body.squash));
      const at = under(body.px, body.pz, body.py - bodyHalfHeight(body) - 0.001);
      if (!at) continue;
      const airborne = at.airborne,
        spread = 1 + Math.min(0.35, airborne * 2);
      const shape = body.mascot ? mascotShapeBounds(body.mascotShape) : null;
      const radius = shape ? Math.max(-shape.min[0], shape.max[0]) * LETTER.height : BLOB_RADIUS;
      const width = body.char === "blob" ? radius * 2.3 : glyphAdvance(body.char) * LETTER.height * 1.12;
      const depth =
        body.char === "blob"
          ? (shape ? Math.max(-shape.min[2], shape.max[2]) * LETTER.height : radius) * 2.3
          : Math.max(0.026, LETTER.thick * (body.geometry?.thickness ?? 1) * 1.6);
      const light = lightOf(body);
      put(
        body.px,
        body.pz,
        width * size * stretch * spread * light.scale * wide,
        depth * size * stretch * spread * light.scale * wide,
        Math.min(cap, 0.42 * darkness * Math.exp(-airborne * 24) * light.intensity),
        light.tint,
        at.y,
      );
    }
    this.mesh.count = count;
    if (matricesChanged) this.mesh.instanceMatrix.needsUpdate = true;
    if (opacityChanged) this.strength.needsUpdate = true;
    if (tintChanged) this.tint.needsUpdate = true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
