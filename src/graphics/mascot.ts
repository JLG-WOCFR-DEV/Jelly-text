import * as THREE from "three/webgpu";
import { cageDisplacement } from "../physics/cage.ts";
import { dentDisplacement } from "../physics/dents.ts";
import type { BodySample } from "../sdf/field.ts";
import { yawWorldXZ } from "../sdf/mascot-profile.ts";
import { mascotShapeCode, mascotShapeFront } from "../sdf/mascot-shapes.ts";
import type { SceneDocument } from "../app/types.ts";
import type { Mood } from "./mascot-mood.ts";
import {
  FaceController,
  faceCuesFromBody,
  mouthCurveY,
  mouthOpening,
  mouthWidth,
  cheekWarmth,
  tongueReveal,
  eyelidCurveY,
  eyebrowY,
  pickSituation,
  situationPose,
  TICKLE,
  type FaceCues,
  type FacePose,
  type FaceSituation,
} from "./expression.ts";

/** Local rest point after cage and squash, same convention as the SDF inverse. */
export function mascotBodyPoint(body: BodySample, x: number, y: number, z: number): [number, number, number] {
  const scale = (body.geometry?.size ?? 1) * Math.max(0.04, body.scale * (1 - body.slurp * 0.88));
  let px = x * scale,
    py = y * scale,
    pz = z * scale;
  if (body.cage) {
    const delta = cageDisplacement(body.cage, px, py, pz);
    px += delta[0];
    py += delta[1];
    pz += delta[2];
  }
  if (body.dents?.length) {
    const delta = dentDisplacement(body.dents, px, py, pz);
    px += delta[0];
    py += delta[1];
    pz += delta[2];
  }
  const sy = Math.max(0.42, body.squash),
    sxz = Math.sqrt(sy);
  let wx = px / sxz,
    wy = py * sy,
    wz = pz / sxz;
  if (body.yaw && Math.abs(body.yaw) > 1e-4) [wx, wz] = yawWorldXZ(wx, wz, body.yaw);
  return [body.px + wx, body.py + wy, body.pz + wz];
}

/** Same forward deformation as the body's inverse SDF. Expressions happen before wrapping. */
export function mascotSurfacePoint(body: BodySample, x: number, y: number, depth = 0): [number, number, number] {
  return mascotBodyPoint(body, ...mascotShapeFront(x, y, depth, body.mascotShape));
}

// Softie's single expression owner and Blobby Jr's blink-before-wrap approach,
// adapted to Jelly Text's simulation clock and shared XPBD cage (see THIRD_PARTY.md).
export type ExpressionCues = { impactAge?: number; vy?: number; walking?: boolean };

export function mascotExpression(
  time: number,
  grabbing: boolean,
  reduced: boolean,
  phase = 0,
  cues: ExpressionCues = {},
) {
  const faceCues: FaceCues = {
    time,
    grabbing,
    reduced,
    impactAge: cues.impactAge,
    vy: cues.vy,
    walking: cues.walking,
  };
  return situationPose(pickSituation(faceCues, 0, time), faceCues, phase);
}

export type FaceUpdateContext = {
  camera?: THREE.PerspectiveCamera;
  hover?: { x: number; y: number } | null;
  dt?: number;
  /** Physical id under a pointer pass this frame. */
  caressing?: number | null;
  /** Physical id → simulation times of recent taps, oldest first. */
  pokes?: ReadonlyMap<number, readonly number[]>;
  /** Physical id → current mood; tints the resting face. */
  moodOf?: (physicalId: number) => Mood | undefined;
  companionOf?: (physicalId: number) => FaceCues["companion"];
};

/** Seconds since the last tap and how many fell in the tickle window. */
export function pokeCues(taps: readonly number[] | undefined, time: number): { pokeAge?: number; pokeCount?: number } {
  if (!taps?.length) return {};
  const last = taps[taps.length - 1]!;
  const recent = taps.filter((tap) => last - tap <= TICKLE.window).length;
  return { pokeAge: Math.max(0, time - last), pokeCount: recent };
}

type PartKind = "eye" | "pupil" | "brow" | "mouth" | "cheek" | "tongue" | "glint";
type Part = {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  rest: Float32Array;
  kind: PartKind;
  center: number;
};
type Face = { group: THREE.Group; parts: Part[]; controller: FaceController; lastTime: number; signature: number[] };

// Same indexed accumulation as BufferGeometry.computeVertexNormals, without a Vector3 per part.
function writeIndexedNormals(geometry: THREE.BufferGeometry): void {
  const index = geometry.index;
  const position = geometry.getAttribute("position") as THREE.BufferAttribute | undefined;
  const normal = geometry.getAttribute("normal") as THREE.BufferAttribute | undefined;
  if (!index || !position || !normal || normal.count !== position.count) {
    geometry.computeVertexNormals();
    return;
  }
  const coordinates = position.array as Float32Array;
  const normals = normal.array as Float32Array;
  normals.fill(0);
  const indices = index.array;
  for (let triangle = 0; triangle < index.count; triangle += 3) {
    const a = indices[triangle]! * 3,
      b = indices[triangle + 1]! * 3,
      c = indices[triangle + 2]! * 3;
    const abx = coordinates[a]! - coordinates[b]!,
      aby = coordinates[a + 1]! - coordinates[b + 1]!,
      abz = coordinates[a + 2]! - coordinates[b + 2]!;
    const cbx = coordinates[c]! - coordinates[b]!,
      cby = coordinates[c + 1]! - coordinates[b + 1]!,
      cbz = coordinates[c + 2]! - coordinates[b + 2]!;
    const nx = cby * abz - cbz * aby,
      ny = cbz * abx - cbx * abz,
      nz = cbx * aby - cby * abx;
    normals[a]! += nx;
    normals[a + 1]! += ny;
    normals[a + 2]! += nz;
    normals[b]! += nx;
    normals[b + 1]! += ny;
    normals[b + 2]! += nz;
    normals[c]! += nx;
    normals[c + 1]! += ny;
    normals[c + 2]! += nz;
  }
  for (let offset = 0; offset < normals.length; offset += 3) {
    const inverse = 1 / (Math.hypot(normals[offset]!, normals[offset + 1]!, normals[offset + 2]!) || 1);
    normals[offset]! *= inverse;
    normals[offset + 1]! *= inverse;
    normals[offset + 2]! *= inverse;
  }
  normal.needsUpdate = true;
}

export class MascotFaces {
  readonly group = new THREE.Group();
  private readonly faces = new Map<string, Face>();
  private readonly projected = new THREE.Vector3();
  private readonly ink = new THREE.MeshPhysicalNodeMaterial({
    color: "#07121d",
    roughness: 0.65,
    clearcoat: 0,
    specularIntensity: 0.08,
    envMapIntensity: 0.05,
    transparent: true,
    depthWrite: false,
  });
  private readonly pupil = new THREE.MeshBasicNodeMaterial({
    color: "#e5f2ff",
    transparent: true,
    depthWrite: false,
  });
  private readonly blush = new THREE.MeshBasicNodeMaterial({
    color: "#f59fae",
    opacity: 0.48,
    transparent: true,
    depthWrite: false,
  });
  private readonly tongue = new THREE.MeshBasicNodeMaterial({
    color: "#f3a6b9",
    transparent: true,
    depthWrite: false,
  });
  constructor() {
    this.group.name = "jelly-mascot-faces";
  }

  private addPart(
    group: THREE.Group,
    parts: Part[],
    geometry: THREE.BufferGeometry,
    kind: PartKind,
    center: number,
    material: THREE.Material = this.ink,
  ): void {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `mascot-${kind}`;
    // Tongue and catchlights overlay the transparent ink, while body depth still occludes the face.
    mesh.renderOrder = kind === "tongue" || kind === "glint" || kind === "pupil" ? 4 : 3;
    mesh.frustumCulled = false;
    parts.push({ mesh, rest: Float32Array.from(geometry.attributes.position!.array), kind, center });
    group.add(mesh);
  }

  private create(id: string): Face {
    const group = new THREE.Group();
    group.name = `mascot-${id}`;
    const parts: Part[] = [];
    for (const center of [-0.0105, 0.0105]) {
      const eye = new THREE.SphereGeometry(1, 16, 10);
      eye.scale(0.0035, 0.0055, 0.0018);
      this.addPart(group, parts, eye, "eye", center);
      const pupil = new THREE.SphereGeometry(1, 10, 8);
      pupil.scale(0.00065, 0.0009, 0.00025);
      this.addPart(group, parts, pupil, "pupil", center, this.pupil);
    }
    for (const center of [-0.0105, 0.0105]) {
      const points = Array.from({ length: 13 }, (_, i) => new THREE.Vector3(((i / 12) * 2 - 1) * 0.0042, 0, 0));
      this.addPart(
        group,
        parts,
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 16, 0.00052, 6, false),
        "brow",
        center,
      );
    }
    // A single filled contour grows from a closed smile to an actual opening.
    const mouth = new THREE.SphereGeometry(1, 24, 12);
    mouth.scale(0.0065, 1, 0.0007);
    this.addPart(group, parts, mouth, "mouth", 0);
    for (const center of [-0.017, 0.017]) {
      const cheek = new THREE.SphereGeometry(1, 12, 8);
      cheek.scale(0.0027, 0.00135, 0.00025);
      this.addPart(group, parts, cheek, "cheek", center, this.blush);
    }
    const tongue = new THREE.SphereGeometry(1, 12, 8);
    tongue.scale(0.0027, 0.0009, 0.00025);
    this.addPart(group, parts, tongue, "tongue", 0, this.tongue);
    // A second, smaller catchlight opposite the first: the wet look of character eyes.
    for (const center of [-0.0105, 0.0105]) {
      const glint = new THREE.SphereGeometry(1, 8, 6);
      glint.scale(0.00034, 0.00042, 0.00018);
      this.addPart(group, parts, glint, "glint", center, this.pupil);
    }
    this.group.add(group);
    const signature = Array<number>(48).fill(Number.NaN);
    const face = { group, parts, controller: new FaceController(id), lastTime: 0, signature };
    this.faces.set(id, face);
    return face;
  }

  /** Pose, body and cage values that change a projected feature. NaN never matches, so a new face refreshes. */
  private sameProjection(face: Face, pose: FacePose, body: BodySample): boolean {
    const cached = face.signature;
    let index = 0;
    let mismatch = false;
    const take = (value: number) => {
      if (cached[index] !== value) mismatch = true;
      cached[index++] = value;
    };
    take(pose.eyeOpen);
    take(pose.lookX);
    take(pose.lookY);
    take(pose.pupil);
    take(pose.mouthOpen);
    take(pose.smile);
    take(pose.browHeight);
    take(pose.browTilt);
    take(pose.browCurve);
    take(pose.browAsymmetry);
    take(pose.sway);
    take(body.px);
    take(body.py);
    take(body.pz);
    take(body.yaw ?? 0);
    take(body.squash);
    take(body.scale);
    take(body.slurp);
    take(body.geometry?.size ?? 1);
    take(mascotShapeCode(body.mascotShape));
    const cage = body.cage;
    take(cage ? 1 : 0);
    take(cage?.halfX ?? 0);
    take(cage?.halfY ?? 0);
    take(cage?.halfZ ?? 0);
    for (let corner = 0; corner < 24; corner++) take(cage?.displacements[corner] ?? 0);
    return !mismatch;
  }

  private pointerLook(
    body: BodySample,
    camera: THREE.PerspectiveCamera | undefined,
    hover: { x: number; y: number } | null | undefined,
  ): { x: number; y: number } | null {
    if (!camera || !hover) return null;
    this.projected.set(body.px, body.py, body.pz).project(camera);
    const dx = hover.x - this.projected.x;
    const dy = hover.y - this.projected.y;
    if (Math.hypot(dx, dy) > 0.34) return null;
    return { x: Math.min(1, Math.max(-1, dx * 2.2)), y: Math.min(0.6, Math.max(-0.6, dy * 2.2)) };
  }

  private wrap(body: BodySample, x: number, y: number, z: number): [number, number, number] {
    return mascotSurfacePoint(body, x, y, 0.0008 + z);
  }

  private applyPose(part: Part, pose: FacePose, body: BodySample): void {
    const position = part.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const written = position.array as Float32Array;
    const opening = mouthOpening(pose);
    const pupilReveal = Math.max(0, Math.min(1, (pose.eyeOpen - 0.22) / 0.35));
    const tongue = tongueReveal(pose);
    part.mesh.visible =
      ((part.kind !== "pupil" && part.kind !== "glint") || pupilReveal > 0) &&
      (part.kind !== "tongue" || tongue > 0.01);
    for (let i = 0; i < position.count; i++) {
      const restX = part.rest[i * 3]!,
        restY = part.rest[i * 3 + 1]!,
        restZ = part.rest[i * 3 + 2]!;
      let x = restX,
        y = restY,
        z = restZ;
      if (part.kind === "eye") {
        x = part.center + restX + pose.lookX * 0.0022 + pose.sway * 0.0004;
        y = 0.0062 + restY * (0.075 + 0.925 * pose.eyeOpen) + eyelidCurveY(restX, pose.eyeOpen) + pose.lookY * 0.0011;
        z *= 0.35 + 0.65 * pose.eyeOpen;
      } else if (part.kind === "pupil") {
        x = part.center - 0.00065 + restX * pose.pupil * pupilReveal + pose.lookX * 0.0022 + pose.sway * 0.0004;
        y = 0.0076 + restY * pose.eyeOpen * pupilReveal + pose.lookY * 0.0011;
        z += 0.00165;
      } else if (part.kind === "glint") {
        x = part.center + 0.0012 + restX * pupilReveal + pose.lookX * 0.0022 + pose.sway * 0.0004;
        y = 0.0047 + restY * pose.eyeOpen * pupilReveal + pose.lookY * 0.0011;
        z += 0.00165;
      } else if (part.kind === "brow") {
        x = part.center + restX;
        y = restY + eyebrowY(restX, Math.sign(part.center), pose);
      } else if (part.kind === "cheek") {
        const warmth = cheekWarmth(pose);
        x = part.center + restX * warmth + pose.sway * 0.0004;
        y = -0.0018 + restY * warmth + pose.smile * 0.0006;
      } else if (part.kind === "tongue") {
        x = restX * tongue + pose.sway * 0.00035;
        y = -0.0068 - 0.0022 * opening + restY * tongue;
        z += 0.0018;
      } else {
        x = restX * mouthWidth(pose) + pose.sway * 0.00035;
        y = mouthCurveY(restX, -0.0068, pose) + restY * (0.00055 + 0.0036 * opening);
      }
      const placed = this.wrap(body, x, y, z);
      const offset = i * 3;
      written[offset] = placed[0];
      written[offset + 1] = placed[1];
      written[offset + 2] = placed[2];
    }
    position.needsUpdate = true;
    writeIndexedNormals(part.mesh.geometry);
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
    const objects = document.engine === "hybrid" ? document.objects.filter((o) => o.mascot) : [];
    const live = new Set(objects.map((o) => o.id));
    for (const [id, face] of this.faces)
      if (!live.has(id)) {
        this.remove(face);
        this.faces.delete(id);
      }
    for (const object of objects) {
      const body = bodies.find((b) => b.id === physicalId(object.id));
      const face = this.faces.get(object.id) ?? this.create(object.id);
      face.group.visible = !!body && body.slurp < 0.98;
      if (!body || !face.group.visible) {
        face.signature.fill(Number.NaN);
        continue;
      }
      const dt = context.dt ?? Math.max(0, Math.min(0.05, time - face.lastTime));
      face.lastTime = time;
      const cues = faceCuesFromBody(body, time, reduced, this.pointerLook(body, context.camera, context.hover));
      if (context.caressing === body.id) cues.caress = true;
      Object.assign(cues, pokeCues(context.pokes?.get(body.id), time));
      cues.mood = context.moodOf?.(body.id);
      cues.companion = context.companionOf?.(body.id);
      const pose = face.controller.step(cues, dt);
      if (this.sameProjection(face, pose, body)) continue;
      for (const part of face.parts) this.applyPose(part, pose, body);
    }
  }

  private remove(face: Face): void {
    face.group.removeFromParent();
    face.parts.forEach((part) => part.mesh.geometry.dispose());
  }
  pose(id: string): Readonly<FacePose> | undefined {
    return this.faces.get(id)?.controller.pose;
  }
  report(): { id: string; situation: FaceSituation }[] {
    const live: { id: string; situation: FaceSituation }[] = [];
    for (const [id, face] of this.faces) {
      if (!face.group.visible) continue;
      live.push({ id, situation: face.controller.situation });
    }
    return live;
  }

  dispose(): void {
    for (const face of this.faces.values()) this.remove(face);
    this.faces.clear();
    this.ink.dispose();
    this.pupil.dispose();
    this.blush.dispose();
    this.tongue.dispose();
    this.group.removeFromParent();
  }
}
