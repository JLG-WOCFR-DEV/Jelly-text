import * as THREE from "three/webgpu";
import { attribute, float, smoothstep, uv, vec3 } from "three/tsl";
import { BLOB_RADIUS, LETTER } from "../constants.ts";
import { bodyHalfHeight, type BodySample } from "../sdf/field.ts";
import { glyphAdvance } from "../sdf/glyphs.ts";
import { mascotShapeBounds } from "../sdf/mascot-shapes.ts";
import type { SolidBody } from "../physics/solids.ts";
import { STILL_GROUND_LIGHT, type GroundLightOf } from "./ground-light.ts";

// Contact points match the authored furniture in build-salon.py. All shadows
// share one draw and remain outside the jelly-only caustic pass.
const FURNITURE = [
  [-.209, -.345, .029, .034, .34], [.149, -.345, .029, .034, .34],
  [-.209, -.235, .029, .034, .34], [.149, -.235, .029, .034, .34],
  [-.343, -.282, .083, .083, .30], [.393, -.337, .062, .062, .28],
  [.266, -.285, .022, .022, .30], [.320, -.285, .022, .022, .30],
  [.293, -.239, .022, .022, .30],
] as const;
const CAPACITY = FURNITURE.length + 128;

export class SalonContactShadows {
  readonly mesh: THREE.InstancedMesh;
  private readonly geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly material = new THREE.MeshBasicNodeMaterial({
    color: "#635542", transparent: true, depthWrite: false,
  });
  private readonly strength = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY), 1);
  private readonly tint = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 3).fill(1), 3);
  private readonly matrix = new THREE.Matrix4();
  private disposed = false;

  constructor() {
    this.geometry.setAttribute("contactStrength", this.strength);
    this.geometry.setAttribute("contactTint", this.tint);
    const base = this.material.color;
    this.material.colorNode = vec3(base.r, base.g, base.b).mul(attribute<"vec3">("contactTint", "vec3"));
    const falloff = float(1).sub(smoothstep(.05, 1, uv().sub(.5).length().mul(2)));
    this.material.opacityNode = attribute<"float">("contactStrength", "float").mul(falloff);
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, CAPACITY);
    this.mesh.name = "salon-contact-shadows";
    this.mesh.count = 0; this.mesh.visible = false;
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.strength.setUsage(THREE.DynamicDrawUsage);
    this.tint.setUsage(THREE.DynamicDrawUsage);
  }

  update(bodies: readonly BodySample[], salonActive: boolean, solids: readonly SolidBody[] = [], lightOf: GroundLightOf = () => STILL_GROUND_LIGHT, salonShiftZ = 0): void {
    if (this.disposed) return;
    this.mesh.visible = salonActive || bodies.length > 0 || solids.length > 0;
    if (!this.mesh.visible) { this.mesh.count = 0; return; }
    let count = 0, matricesChanged = false, opacityChanged = false, tintChanged = false;
    const put = (x: number, z: number, width: number, depth: number, opacity: number, tint: readonly number[] = [1, 1, 1]): void => {
      const i = count++, offset = i * 16, array = this.mesh.instanceMatrix.array;
      if (array[offset] !== Math.fround(width) || array[offset + 10] !== Math.fround(depth) ||
          array[offset + 12] !== Math.fround(x) || array[offset + 14] !== Math.fround(z)) {
        this.matrix.makeScale(width, 1, depth).setPosition(x, .00025, z);
        this.mesh.setMatrixAt(i, this.matrix); matricesChanged = true;
      }
      if (this.strength.array[i] !== Math.fround(opacity)) {
        this.strength.setX(i, opacity); opacityChanged = true;
      }
      if (tint.some((value, k) => this.tint.array[i * 3 + k] !== Math.fround(value))) {
        this.tint.setXYZ(i, tint[0]!, tint[1]!, tint[2]!); tintChanged = true;
      }
    };
    if (salonActive) for (const [x, z, width, depth, opacity] of FURNITURE) put(x, z + salonShiftZ, width, depth, opacity);
    for (const solid of solids) {
      if (count === CAPACITY) break;
      const airborne = Math.max(0, solid.py - solid.hy);
      const spread = 1 + Math.min(.35, airborne * 2);
      put(solid.px, solid.pz, solid.hx * 2.5 * spread, solid.hz * 2.5 * spread, .44 * Math.exp(-airborne * 24));
    }
    for (const body of bodies) {
      if (count === CAPACITY) break;
      if (body.slurp >= .98) continue;
      const size = (body.geometry?.size ?? 1) * Math.max(.04, body.scale * (1 - body.slurp * .88));
      const stretch = 1 / Math.sqrt(Math.max(.42, body.squash));
      const airborne = Math.max(0, body.py - bodyHalfHeight(body) - .001);
      const spread = 1 + Math.min(.35, airborne * 2);
      const shape = body.mascot ? mascotShapeBounds(body.mascotShape) : null;
      const radius = shape ? Math.max(-shape.min[0],shape.max[0])*LETTER.height : BLOB_RADIUS;
      const width = body.char === "blob" ? radius * 2.3 : glyphAdvance(body.char) * LETTER.height * 1.12;
      const depth = body.char === "blob" ? (shape ? Math.max(-shape.min[2],shape.max[2])*LETTER.height : radius) * 2.3 : Math.max(.026, LETTER.thick * (body.geometry?.thickness ?? 1) * 1.6);
      const light = lightOf(body);
      put(body.px, body.pz, width * size * stretch * spread * light.scale, depth * size * stretch * spread * light.scale,
        .42 * Math.exp(-airborne * 24) * light.intensity, light.tint);
    }
    this.mesh.count = count;
    if (matricesChanged) this.mesh.instanceMatrix.needsUpdate = true;
    if (opacityChanged) this.strength.needsUpdate = true;
    if (tintChanged) this.tint.needsUpdate = true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mesh.removeFromParent(); this.mesh.dispose();
    this.geometry.dispose(); this.material.dispose();
  }
}
