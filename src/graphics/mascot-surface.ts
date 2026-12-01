import * as THREE from "three/webgpu";
import { FLAVOR_OPTICS, type BodySample } from "../sdf/field.ts";
import { mascotRestPoint, type MascotShape } from "../sdf/mascot-shapes.ts";
import { mascotGelColor, mascotOpticalDiameter } from "../sdf/mascot-optics.ts";
import { mascotBodyPoint } from "./mascot.ts";
import { createJellyMaterial, syncJellyEnvironment } from "./jelly-material.ts";

const SEGMENTS = 64,
  RINGS = 48;
type Skin = {
  mesh: THREE.Mesh;
  rest: Float32Array;
  local: Float32Array;
  localNormals: Float32Array;
  shapeSignature: string;
  poseSignature: string;
  opticsSignature: string;
  shape: MascotShape;
  thickness: number;
};

/** An isolated mascot gets a bounded parametric skin following its shared SDF/cage.
 * Letters retain the resident marching-cubes surface and its original resolution. */
export class MascotSurfaces {
  private readonly skins = new Map<number, Skin>();
  private readonly material = createJellyMaterial(true);
  private readonly parent: THREE.Mesh;
  constructor(parent: THREE.Mesh) {
    this.parent = parent;
  }

  get vertices(): number {
    return this.skins.size * SEGMENTS * (RINGS - 1) * 6;
  }
  get allocatedBufferBytes(): number {
    let bytes = 0;
    for (const { mesh } of this.skins.values()) {
      for (const attribute of Object.values(mesh.geometry.attributes)) bytes += attribute.array.byteLength;
      bytes += mesh.geometry.index?.array.byteLength ?? 0;
    }
    return bytes;
  }

  private create(id: number, shape: MascotShape): Skin {
    const geometry = new THREE.SphereGeometry(1, SEGMENTS, RINGS);
    const position = geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < position.count; i++) {
      position.setXYZ(i, ...mascotRestPoint(position.getX(i), position.getY(i), position.getZ(i), shape));
    }
    geometry.setAttribute("jellyColor", new THREE.Float32BufferAttribute(new Float32Array(position.count * 3), 3));
    geometry.setAttribute("jellyAtten", new THREE.Float32BufferAttribute(new Float32Array(position.count * 4), 4));
    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.name = `mascot-surface-${id}`;
    mesh.onBeforeRender = (_renderer, scene) => syncJellyEnvironment(this.material, scene);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.layers.enable(1);
    mesh.renderOrder = 1;
    this.parent.add(mesh);
    const skin: Skin = {
      mesh,
      rest: Float32Array.from(position.array),
      local: new Float32Array(position.array.length),
      localNormals: new Float32Array(position.array.length),
      shapeSignature: "",
      poseSignature: "",
      opticsSignature: "",
      shape,
      thickness: Number.NaN,
    };
    this.skins.set(id, skin);
    return skin;
  }

  /** `tintOf` multiplies the gel pigment per body: the mood worn by the material.
   * A skin `inView` rejects is hidden and left as it was; it catches up when it comes back. */
  update(
    bodies: readonly BodySample[],
    tintOf?: (id: number) => readonly [number, number, number] | undefined,
    inView?: (body: BodySample) => boolean,
  ): boolean {
    let changed = false;
    const live = new Set(bodies.filter((b) => b.mascot && b.slurp < 0.98).map((b) => b.id));
    for (const [id, skin] of this.skins)
      if (!live.has(id)) {
        skin.mesh.removeFromParent();
        skin.mesh.geometry.dispose();
        this.skins.delete(id);
        changed = true;
      }
    for (const body of bodies) {
      if (!live.has(body.id)) continue;
      const shape = body.mascotShape ?? "drop";
      let skin = this.skins.get(body.id);
      if (skin && skin.shape !== shape) {
        skin.mesh.removeFromParent();
        skin.mesh.geometry.dispose();
        this.skins.delete(body.id);
        skin = undefined;
      }
      skin ??= this.create(body.id, shape);
      const shown = inView?.(body) ?? true;
      if (skin.mesh.visible !== shown) {
        skin.mesh.visible = shown;
        changed = true;
      }
      if (!shown) continue;
      // The cage is non-affine; translation, yaw and squash are affine. Cache
      // the costly cage evaluation and local normals across ordinary rebounds.
      // Compare values: physics mutates cage displacements in place.
      const shapeSignature = JSON.stringify([
        body.geometry?.size,
        body.scale,
        body.slurp,
        body.cage && [body.cage.halfX, body.cage.halfY, body.cage.halfZ, body.cage.displacements],
        body.dents,
      ]);
      const shapeChanged = shapeSignature !== skin.shapeSignature;
      const poseSignature = JSON.stringify([body.px, body.py, body.pz, body.squash, body.yaw]);
      const poseChanged = shapeChanged || poseSignature !== skin.poseSignature;
      // Breathing nudges thickness every frame; below 0.5% the gel reads the same.
      const measured = mascotOpticalDiameter(body);
      const thickness = Math.abs(measured - skin.thickness) <= skin.thickness * 0.005 ? skin.thickness : measured;
      // Quantised so a slowly drifting mood rewrites the colours in visible steps only.
      const mood = tintOf?.(body.id);
      const tintKey = mood ? mood.map((channel) => Math.round(channel * 50)) : null;
      const opticsSignature = JSON.stringify([body.flavor, thickness, tintKey]);
      const opticsChanged = opticsSignature !== skin.opticsSignature;
      if (!poseChanged && !opticsChanged) continue;
      changed = true;
      const geometry = skin.mesh.geometry;
      const position = geometry.attributes.position as THREE.BufferAttribute;
      const color = geometry.attributes.jellyColor as THREE.BufferAttribute;
      const atten = geometry.attributes.jellyAtten as THREE.BufferAttribute;
      const normals = geometry.attributes.normal as THREE.BufferAttribute;
      if (shapeChanged) {
        const localBody = { ...body, px: 0, py: 0, pz: 0, squash: 1, yaw: 0 };
        for (let i = 0; i < position.count; i++) {
          position.setXYZ(
            i,
            ...mascotBodyPoint(localBody, skin.rest[i * 3]!, skin.rest[i * 3 + 1]!, skin.rest[i * 3 + 2]!),
          );
        }
        skin.local.set(position.array);
        geometry.computeVertexNormals();
        skin.localNormals.set(normals.array);
        skin.shapeSignature = shapeSignature;
      }
      if (opticsChanged) {
        const flavorOptics = FLAVOR_OPTICS[body.flavor];
        const gel = mascotGelColor(flavorOptics.color);
        const tint = tintKey ? gel.map((channel, i) => Math.min(1, (channel * tintKey[i]!) / 50)) : gel;
        const [ar, ag, ab] = flavorOptics.absorption;
        const colors = color.array as Float32Array,
          optics = atten.array as Float32Array;
        for (let i = 0; i < position.count; i++) {
          colors[i * 3] = tint[0];
          colors[i * 3 + 1] = tint[1];
          colors[i * 3 + 2] = tint[2];
          optics[i * 4] = ar;
          optics[i * 4 + 1] = ag;
          optics[i * 4 + 2] = ab;
          optics[i * 4 + 3] = thickness;
        }
        color.needsUpdate = atten.needsUpdate = true;
        skin.opticsSignature = opticsSignature;
        skin.thickness = thickness;
      }
      if (!poseChanged) continue;
      const sy = Math.max(0.42, body.squash),
        sxz = Math.sqrt(sy);
      const yaw = body.yaw && Math.abs(body.yaw) > 1e-4 ? body.yaw : 0;
      const cos = Math.cos(yaw),
        sin = Math.sin(yaw);
      const written = position.array as Float32Array,
        normalArray = normals.array as Float32Array;
      const local = skin.local,
        localNormals = skin.localNormals;
      for (let j = 0; j < written.length; j += 3) {
        const x = local[j]! / sxz,
          y = local[j + 1]! * sy,
          z = local[j + 2]! / sxz;
        written[j] = body.px + cos * x + sin * z;
        written[j + 1] = body.py + y;
        written[j + 2] = body.pz - sin * x + cos * z;
        // Inverse transpose of the squash, then the same yaw as positions.
        const nx = localNormals[j]! * sxz,
          ny = localNormals[j + 1]! / sy,
          nz = localNormals[j + 2]! * sxz;
        const inverse = 1 / (Math.hypot(nx, ny, nz) || 1);
        normalArray[j] = (cos * nx + sin * nz) * inverse;
        normalArray[j + 1] = ny * inverse;
        normalArray[j + 2] = (-sin * nx + cos * nz) * inverse;
      }
      // Keep world-space vertices and an identity mesh transform: Three's
      // transmission path must not apply a model scale to optical thickness.
      position.needsUpdate = true;
      skin.poseSignature = poseSignature;
      // SphereGeometry duplicates its longitude seam and poles for UVs. Share the
      // normals there too, otherwise a glossy gel exposes that invisible seam.
      for (let row = 0; row <= RINGS; row++) {
        const first = row * (SEGMENTS + 1),
          last = first + SEGMENTS;
        const pole = row === 0 || row === RINGS;
        let ax = 0,
          ay = 0,
          az = 0;
        for (let i = first; i <= last; i += pole ? 1 : SEGMENTS) {
          ax += normalArray[i * 3]!;
          ay += normalArray[i * 3 + 1]!;
          az += normalArray[i * 3 + 2]!;
        }
        const inverse = 1 / (Math.hypot(ax, ay, az) || 1);
        for (let i = first; i <= last; i += pole ? 1 : SEGMENTS) {
          normalArray[i * 3] = ax * inverse;
          normalArray[i * 3 + 1] = ay * inverse;
          normalArray[i * 3 + 2] = az * inverse;
        }
      }
      normals.needsUpdate = true;
    }
    return changed;
  }

  dispose(): void {
    for (const { mesh } of this.skins.values()) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    this.skins.clear();
    this.material.dispose();
  }
}
