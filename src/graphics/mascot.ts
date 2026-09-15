import * as THREE from "three/webgpu";
import { MESH } from "../constants.ts";
import { cageDisplacement } from "../physics/cage.ts";
import type { BodySample } from "../sdf/field.ts";
import { mascotRestFront, yawWorldXZ } from "../sdf/mascot-profile.ts";
import type { SceneDocument } from "../app/types.ts";
import {
  FaceController,
  mouthCurveY,
  pickSituation,
  situationPose,
  type FaceCues,
  type FacePose,
} from "./expression.ts";

/** Local rest point after cage and squash, same convention as the SDF inverse. */
export function mascotBodyPoint(body: BodySample, x: number, y: number, z: number): [number, number, number] {
  const scale = (body.geometry?.size ?? 1) * Math.max(.04, body.scale * (1 - body.slurp * .88));
  let px = x * scale, py = y * scale, pz = z * scale;
  if (body.cage) {
    const delta = cageDisplacement(body.cage, px, py, pz);
    px += delta[0]; py += delta[1]; pz += delta[2];
  }
  const sy = Math.max(.42, body.squash), sxz = Math.sqrt(sy);
  let wx = px / sxz, wy = py * sy, wz = pz / sxz;
  if (body.yaw && Math.abs(body.yaw) > 1e-4) [wx, wz] = yawWorldXZ(wx, wz, body.yaw);
  return [body.px + wx, body.py + wy, body.pz + wz];
}

/** Same forward deformation as the body's inverse SDF. Expressions happen before wrapping. */
export function mascotSurfacePoint(body: BodySample, x: number, y: number, depth = 0): [number, number, number] {
  return mascotBodyPoint(body, ...mascotRestFront(x, y, depth));
}

// Softie's single expression owner and Blobby Jr's blink-before-wrap approach,
// adapted to Jelly Text's simulation clock and shared XPBD cage (see THIRD_PARTY.md).
export type ExpressionCues = { impactAge?: number; vy?: number; walking?: boolean };

export function mascotExpression(time: number, grabbing: boolean, reduced: boolean, phase = 0, cues: ExpressionCues = {}) {
  const faceCues: FaceCues = {
    time, grabbing, reduced,
    impactAge: cues.impactAge, vy: cues.vy, walking: cues.walking,
  };
  return situationPose(pickSituation(faceCues, 0, time), faceCues, phase);
}

export type FaceUpdateContext = {
  camera?: THREE.PerspectiveCamera;
  hover?: { x: number; y: number } | null;
  dt?: number;
};

type PartKind = "eye" | "pupil" | "cheek" | "mouth";
type Part = { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalNodeMaterial>; rest: Float32Array; kind: PartKind; center: number };
type Face = { group: THREE.Group; parts: Part[]; controller: FaceController; lastTime: number };

export class MascotFaces {
  readonly group = new THREE.Group();
  private readonly faces = new Map<string, Face>();
  private readonly projected = new THREE.Vector3();
  private readonly ink = new THREE.MeshPhysicalNodeMaterial({
    color: "#18211b", roughness: .23, clearcoat: .7, clearcoatRoughness: .1,
    transparent: true, depthWrite: false,
  });
  private readonly pupil = new THREE.MeshPhysicalNodeMaterial({
    color: "#0a120e", roughness: .18, clearcoat: .35, clearcoatRoughness: .18,
    transparent: true, depthWrite: false,
  });
  constructor() { this.group.name = "jelly-mascot-faces"; }

  private addPart(group: THREE.Group, parts: Part[], geometry: THREE.BufferGeometry, kind: PartKind, center: number, material = this.ink): void {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 3;
    mesh.frustumCulled = false;
    parts.push({ mesh, rest: Float32Array.from(geometry.attributes.position!.array), kind, center });
    group.add(mesh);
  }

  private create(id: string): Face {
    const group = new THREE.Group(); group.name = `mascot-${id}`;
    const parts: Part[] = [];
    for (const center of [-.0105, .0105]) {
      const eye = new THREE.SphereGeometry(1, 16, 10);
      eye.scale(.0035, .0055, .0018);
      this.addPart(group, parts, eye, "eye", center);
      const pupil = new THREE.SphereGeometry(1, 10, 8);
      pupil.scale(.00155, .0018, .00105);
      this.addPart(group, parts, pupil, "pupil", center, this.pupil);
    }
    for (const center of [-.0076, .0076]) {
      const cheek = new THREE.SphereGeometry(1, 10, 8);
      cheek.scale(.0021, .0015, .0011);
      this.addPart(group, parts, cheek, "cheek", center);
    }
    const points = Array.from({ length: 17 }, (_, i) => {
      const x = (i / 16 * 2 - 1) * .0065;
      return new THREE.Vector3(x, -.0058 + .0065 * (x / .0065) ** 2, 0);
    });
    const mouth = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 20, .0011, 6, false);
    this.addPart(group, parts, mouth, "mouth", 0);
    this.group.add(group);
    const face = { group, parts, controller: new FaceController(id), lastTime: 0 };
    this.faces.set(id, face);
    return face;
  }

  private pointerLook(body: BodySample, camera: THREE.PerspectiveCamera | undefined, hover: { x: number; y: number } | null | undefined): { x: number; y: number } | null {
    if (!camera || !hover) return null;
    this.projected.set(body.px, body.py, body.pz).project(camera);
    const dx = hover.x - this.projected.x;
    const dy = hover.y - this.projected.y;
    if (Math.hypot(dx, dy) > 0.34) return null;
    return { x: Math.min(1, Math.max(-1, dx * 2.2)), y: Math.min(0.6, Math.max(-0.6, dy * 2.2)) };
  }

  private wrap(body: BodySample, x: number, y: number, z: number): [number, number, number] {
    return mascotSurfacePoint(body, x, y, MESH.cell * .22 + z + Math.max(0, -y - 0.001) * 0.28);
  }

  private applyPose(part: Part, pose: FacePose, body: BodySample): void {
    const position = part.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const cheek = 0.7 + pose.cheek * 0.55;
    for (let i = 0; i < position.count; i++) {
      const restX = part.rest[i * 3]!, restY = part.rest[i * 3 + 1]!, restZ = part.rest[i * 3 + 2]!;
      let x = restX, y = restY;
      if (part.kind === "eye") {
        x = part.center + restX + pose.lookX * 0.0022 + pose.sway * 0.0004;
        y = 0.0062 + restY * pose.eyeOpen + pose.lookY * 0.0011;
      } else if (part.kind === "pupil") {
        x = part.center + restX * pose.pupil + pose.lookX * 0.0028 + pose.sway * 0.0004;
        y = 0.00625 + restY * pose.eyeOpen * pose.pupil + pose.lookY * 0.0017;
      } else if (part.kind === "cheek") {
        x = part.center + restX * cheek + pose.sway * 0.0006 * Math.sign(part.center || 1);
        y = -0.0038 + restY * cheek;
      } else {
        x = restX + pose.sway * 0.00035;
        y = mouthCurveY(restX, restY, pose);
      }
      position.setXYZ(i, ...this.wrap(body, x, y, restZ));
    }
    position.needsUpdate = true;
    part.mesh.geometry.computeVertexNormals();
  }

  update(
    document: Readonly<SceneDocument>,
    bodies: readonly BodySample[],
    physicalId: (id: string) => number | null,
    time: number,
    reduced: boolean,
    context: FaceUpdateContext = {},
  ): void {
    // Volumetric fluid does not retain a surface-attached identity after fusion.
    const objects = document.engine === "hybrid" ? document.objects.filter(o => o.mascot) : [];
    const live = new Set(objects.map(o => o.id));
    for (const [id, face] of this.faces) if (!live.has(id)) { this.remove(face); this.faces.delete(id); }
    for (const object of objects) {
      const body = bodies.find(b => b.id === physicalId(object.id));
      const face = this.faces.get(object.id) ?? this.create(object.id);
      face.group.visible = !!body && body.slurp < .98;
      if (!body || !face.group.visible) continue;
      const walking = Math.hypot(body.vx ?? 0, body.vz ?? 0) > 0.04;
      const dt = context.dt ?? Math.max(0, Math.min(0.05, time - face.lastTime));
      face.lastTime = time;
      const pose = face.controller.step({
        time,
        grabbing: body.grabbing,
        reduced,
        impactAge: body.impactAge,
        vy: body.vy,
        vx: body.vx,
        vz: body.vz,
        walking,
        stretch: body.grabbing
          ? Math.min(1, Math.hypot(body.grabDispX, body.grabDispY, body.grabDispZ) / Math.max(1e-6, body.radius * 0.6))
          : 0,
        pointer: this.pointerLook(body, context.camera, context.hover),
      }, dt);
      for (const part of face.parts) this.applyPose(part, pose, body);
    }
  }

  private remove(face: Face): void { face.group.removeFromParent(); face.parts.forEach(part => part.mesh.geometry.dispose()); }
  dispose(): void {
    for (const face of this.faces.values()) this.remove(face);
    this.faces.clear();
    this.ink.dispose();
    this.pupil.dispose();
    this.group.removeFromParent();
  }
}
