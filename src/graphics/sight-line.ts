import * as THREE from "three/webgpu";
import { bool, dot, float, fract, positionWorld, screenCoordinate, smoothstep, uniform, vec2, vec3 } from "three/tsl";
import { worldBend } from "./world-bend.ts";

/**
 * The cut that keeps the player in view, in world metres. `radius` is the opening's radius at the player
 * (it narrows towards the camera, so it keeps one size on screen); along the line of sight the cut fades in
 * from `near` to `far` in front of the player's centre, so what stands beside the player stays whole; `ghost` is the share of pixels an opened surface keeps, so a roof
 * still reads as a roof; nothing lower than `lift` above the player's feet is ever opened (the ground).
 */
export const SIGHT = { radius: 0.085, near: 0.012, far: 0.04, ghost: 0.16, lift: 0.012, rim: 0.7 } as const;

type Masked = { maskNode: unknown; maskShadowNode: unknown };
/** Whom the camera follows: centre, bounding radius, and how far below the centre the feet are. */
type Aim = { px: number; py: number; pz: number; radius: number; foot: number };
/** A dressed mesh: its own material, and the twin that carries the cut while the mesh stands on the line of sight. */
type Dressed = {
  mesh: THREE.Mesh;
  plain: THREE.Material | THREE.Material[];
  cut: THREE.Material | THREE.Material[] | null;
  on: boolean;
};
export type SightProbe = { seen: number; raw: number; ms: number; solids: number; why: string; worn: string[] };
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** What the game changes on a decor material while it lives: day and night, seasons, frost. The twin follows. */
const LIVE = ["lightMapIntensity", "emissiveIntensity", "opacity", "envMapIntensity"] as const,
  LIVE_COLOURS = ["color", "emissive"] as const;
/** Side of the plan cells that remember where each dressed mesh stands, in metres. */
const PLOT = 0.03;

/**
 * Whatever stands between the game camera and the player (canopy, roof, lamp post, cliff) thins to a
 * dithered ghost inside a cone around the line of sight: no sorting, no second pass, depth and shadows
 * untouched (the shadow pass keeps the whole object).
 *
 * A material that may discard loses the GPU's hidden-surface removal, so the cut is not left on the decor:
 * each mesh keeps its own material and wears a twin with the mask only while it stands inside the cone.
 * In the open, and wherever nobody is followed, the decor renders exactly as before.
 */
export class SightLine {
  private readonly eye = uniform(new THREE.Vector3(0, 1, 1));
  private readonly focus = uniform(new THREE.Vector3());
  private readonly feet = uniform(0);
  /** Radius of the opening at the player; 0 while nobody is followed, and nothing is cut. */
  private readonly reach = uniform(0);
  private readonly mask: unknown;
  private readonly whole = bool(true);
  private readonly dressed: Dressed[] = [];
  private readonly indexOf = new Map<THREE.Mesh, number>();
  /** Per plan cell: triples (dressed index, lowest y, highest y) of what stands there. */
  private plots: Map<number, number[]> | null = null;
  private chosen = new Uint8Array(0);
  /**
   * Counts down after new decor is dressed: one frame as it is, one frame with every twin on, one frame back.
   * The last two ask for a frame drawn without culling (`warming`), so both sets of pipelines compile at load
   * and none in the middle of a walk.
   */
  private priming = 0;
  /** True on the frames the runtime should draw without frustum culling. */
  get warming(): boolean {
    return this.priming === 1 || (this.priming === 0 && this.primed);
  }
  private primed = false;
  private readonly roots: THREE.Object3D[] = [];
  private readonly axis = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();

  constructor() {
    const axis = this.focus.sub(this.eye),
      length = axis.length(),
      along = axis.div(length);
    // The cone lives where the eye sees things: in the bent world (world-bend.ts). Heights above the feet stay true.
    const offset = positionWorld.sub(vec3(0, worldBend.dropAt(positionWorld.z), 0)).sub(this.eye),
      t = dot(offset, along);
    const around = offset
      .sub(along.mul(t))
      .length()
      .div(this.reach.mul(t.div(length)).max(1e-5));
    const inside = float(1).sub(smoothstep(SIGHT.rim, 1, around));
    const before = float(1).sub(smoothstep(length.sub(SIGHT.far), length.sub(SIGHT.near), t));
    const above = smoothstep(this.feet.add(SIGHT.lift * 0.3), this.feet.add(SIGHT.lift), positionWorld.y);
    const cut = inside
      .mul(before)
      .mul(above)
      .mul(1 - SIGHT.ghost);
    // Interleaved gradient noise: a stable screen-door pattern, no texture.
    const noise = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189));
    this.mask = noise.greaterThanEqual(cut);
  }

  /** The share of pixels opened at a world point: the shader's rule, for the probe and the tests. */
  cutAt(p: THREE.Vector3): number {
    const reach = this.reach.value;
    if (reach <= 0) return 0;
    const axis = this.axis.subVectors(this.focus.value, this.eye.value),
      length = axis.length();
    axis.divideScalar(length);
    const offset = this.offset.subVectors(p, this.eye.value);
    offset.y -= worldBend.drop(p.z);
    const t = offset.dot(axis);
    const around = offset.addScaledVector(axis, -t).length() / Math.max(1e-5, (reach * t) / length);
    const inside = 1 - smooth(SIGHT.rim, 1, around),
      before = 1 - smooth(length - SIGHT.far, length - SIGHT.near, t);
    const above = smooth(this.feet.value + SIGHT.lift * 0.3, this.feet.value + SIGHT.lift, p.y);
    return inside * before * above * (1 - SIGHT.ghost);
  }

  /**
   * Registers every mesh under these objects: from now on it opens when it stands between the camera and the player.
   * Dressed decor is taken to stand still: where it is gets surveyed once.
   */
  veil(...objects: THREE.Object3D[]): void {
    for (const object of objects)
      object.traverse((node) => {
        if (!(node instanceof THREE.Mesh) || this.indexOf.has(node)) return;
        this.indexOf.set(node, this.dressed.length);
        this.dressed.push({ mesh: node, plain: node.material, cut: null, on: false });
        this.plots = null;
        this.priming = 3;
      });
  }

  /** Gives these meshes back their own materials and lets go of the twins (decor being disposed). */
  unveil(...objects: THREE.Object3D[]): void {
    const gone = new Set<THREE.Mesh>();
    for (const object of objects)
      object.traverse((node) => {
        if (node instanceof THREE.Mesh && this.indexOf.has(node)) gone.add(node);
      });
    if (!gone.size) return;
    const kept = this.dressed.filter((entry) => {
      if (!gone.has(entry.mesh)) return true;
      if (entry.on) entry.mesh.material = entry.plain;
      for (const twin of [entry.cut ?? []].flat()) twin.dispose();
      return false;
    });
    this.dressed.length = 0;
    this.indexOf.clear();
    this.plots = null;
    this.soup = null;
    for (const entry of kept) {
      this.indexOf.set(entry.mesh, this.dressed.length);
      this.dressed.push(entry);
    }
  }

  /** Decor the probe looks through: everything solid that could hide the player. */
  watch(...roots: THREE.Object3D[]): void {
    this.roots.push(...roots);
  }

  private aim(eye: THREE.Vector3, body: Aim | null): void {
    this.eye.value.copy(eye);
    if (!body) {
      this.reach.value = 0;
      return;
    }
    // Where the player is seen, which is where the line of sight ends; the feet keep their true height.
    this.focus.value.set(body.px, body.py - worldBend.drop(body.pz), body.pz);
    this.feet.value = body.py - body.foot;
    this.reach.value = Math.max(SIGHT.radius, body.radius * 1.5);
  }

  /** Each frame: where the camera is and whom it follows (`null`: nothing is cut). Meshes inside the cone put their twin on. */
  update(camera: THREE.Camera, body: Aim | null): void {
    this.aim(camera.position, body);
    this.primed = this.priming === 1;
    if (this.priming > 0) this.priming--;
    const chosen = this.choose(),
      all = this.priming === 1;
    this.dressed.forEach((entry, index) => {
      const on = all || chosen[index] === 1;
      if (on) this.follow(entry);
      if (on === entry.on) return;
      entry.on = on;
      entry.mesh.material = on ? entry.cut! : entry.plain;
    });
  }
  /** The meshes that wear the cut this frame, by name. */
  get wearing(): string[] {
    return this.dressed
      .filter((entry) => entry.on)
      .map((entry) => entry.mesh.name || entry.mesh.parent?.name || "mesh");
  }
  /** How many meshes wear the cut this frame. */
  get worn(): number {
    return this.dressed.reduce((sum, entry) => sum + Number(entry.on), 0);
  }

  /** Makes the twin, then keeps it the image of its model: the game repaints canopies, dims lightmaps, lights windows. */
  private follow(entry: Dressed): void {
    entry.cut ??= Array.isArray(entry.plain) ? entry.plain.map((m) => this.twin(m)) : this.twin(entry.plain);
    const plains = [entry.plain].flat(),
      twins = [entry.cut].flat();
    plains.forEach((plain, n) => {
      const from = plain as unknown as Record<string, unknown>,
        to = twins[n] as unknown as Record<string, unknown>;
      for (const key of LIVE) if (key in from && to[key] !== from[key]) to[key] = from[key];
      for (const key of LIVE_COLOURS)
        if (from[key] instanceof THREE.Color) (to[key] as THREE.Color).copy(from[key] as THREE.Color);
      // A swapped lightmap (day to night) changes the bindings: the twin is rebuilt like its model.
      if (to.lightMap !== from.lightMap) {
        to.lightMap = from.lightMap;
        twins[n]!.needsUpdate = true;
      }
      if (to.visible !== from.visible) to.visible = from.visible;
    });
  }
  private twin(plain: THREE.Material): THREE.Material {
    const twin = plain.clone(),
      masked = twin as unknown as Masked;
    // Classic materials (the town's model) carry the mask as a plain property: three copies it into the node material it builds.
    masked.maskNode = this.mask;
    masked.maskShadowNode = this.whole;
    return twin;
  }

  /** Where each dressed mesh stands: plan cells with the heights it spans there. Built once per set of meshes. */
  private survey(): Map<number, number[]> {
    if (this.plots) return this.plots;
    const plots = (this.plots = new Map<number, number[]>()),
      v = new THREE.Vector3(),
      matrix = new THREE.Matrix4(),
      local = new THREE.Matrix4(),
      box = new THREE.Box3();
    const mark = (index: number, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number): void => {
      for (let i = Math.floor(x0 / PLOT); i <= Math.floor(x1 / PLOT); i++)
        for (let j = Math.floor(z0 / PLOT); j <= Math.floor(z1 / PLOT); j++) {
          const cell = cellKey(i, j);
          let list = plots.get(cell);
          if (!list) plots.set(cell, (list = []));
          let n = 0;
          while (n < list.length && list[n] !== index) n += 3;
          if (n === list.length) list.push(index, y0, y1);
          else {
            list[n + 1] = Math.min(list[n + 1]!, y0);
            list[n + 2] = Math.max(list[n + 2]!, y1);
          }
        }
    };
    this.dressed.forEach(({ mesh }, index) => {
      mesh.updateWorldMatrix(true, false);
      if (mesh instanceof THREE.InstancedMesh) {
        mesh.geometry.boundingBox ?? mesh.geometry.computeBoundingBox();
        for (let instance = 0; instance < mesh.count; instance++) {
          mesh.getMatrixAt(instance, local);
          box.copy(mesh.geometry.boundingBox!).applyMatrix4(matrix.multiplyMatrices(mesh.matrixWorld, local));
          mark(index, box.min.x, box.max.x, box.min.z, box.max.z, box.min.y, box.max.y);
        }
        return;
      }
      const position = mesh.geometry.getAttribute("position"),
        order = mesh.geometry.getIndex(),
        corners = order?.count ?? position.count;
      for (let f = 0; f + 2 < corners; f += 3) {
        let x0 = Infinity,
          x1 = -Infinity,
          y0 = Infinity,
          y1 = -Infinity,
          z0 = Infinity,
          z1 = -Infinity;
        for (let corner = 0; corner < 3; corner++) {
          v.fromBufferAttribute(position, order ? order.getX(f + corner) : f + corner).applyMatrix4(mesh.matrixWorld);
          x0 = Math.min(x0, v.x);
          x1 = Math.max(x1, v.x);
          y0 = Math.min(y0, v.y);
          y1 = Math.max(y1, v.y);
          z0 = Math.min(z0, v.z);
          z1 = Math.max(z1, v.z);
        }
        mark(index, x0, x1, z0, z1, y0, y1);
      }
    });
    return plots;
  }

  /**
   * Which dressed meshes may reach into the cone, for the present aim: balls strung along the line of sight,
   * a little wider than the cone, looked up in the survey. Generous on purpose: a mesh chosen for nothing costs
   * a little shading, a mesh missed would hide the player.
   */
  private choose(): Uint8Array {
    if (this.chosen.length !== this.dressed.length) this.chosen = new Uint8Array(this.dressed.length);
    else this.chosen.fill(0);
    const reach = this.reach.value;
    if (reach <= 0 || !this.dressed.length) return this.chosen;
    const plots = this.survey(),
      eye = this.eye.value,
      axis = this.axis.subVectors(this.focus.value, eye),
      length = axis.length(),
      floor = this.feet.value + SIGHT.lift * 0.3;
    axis.divideScalar(length);
    for (let t = length - SIGHT.near; t > 0; t -= PLOT / 2) {
      // A ball as wide as the cone here, plus the half step that covers the cone between two balls.
      const r = (reach * t) / length + PLOT / 4,
        x = eye.x + axis.x * t,
        y = eye.y + axis.y * t,
        z = eye.z + axis.z * t;
      // The ball is in the bent world; the survey holds true heights, `fall` lower on screen at this z.
      const fall = worldBend.drop(z);
      if (y + fall + r <= floor) continue;
      for (let i = Math.floor((x - r) / PLOT); i <= Math.floor((x + r) / PLOT); i++)
        for (let j = Math.floor((z - r) / PLOT); j <= Math.floor((z + r) / PLOT); j++) {
          const list = plots.get(cellKey(i, j));
          if (!list) continue;
          // How far the cell is from the ball's centre on the plan, hence how high and low the ball reaches over it.
          const dx = Math.max(i * PLOT - x, 0, x - (i + 1) * PLOT),
            dz = Math.max(j * PLOT - z, 0, z - (j + 1) * PLOT),
            span = r * r - dx * dx - dz * dz;
          if (span <= 0) continue;
          const rise = Math.sqrt(span),
            low = Math.max(y + fall - rise, floor),
            high = y + fall + rise;
          for (let n = 0; n < list.length; n += 3)
            if (list[n + 2]! > low && list[n + 1]! < high) this.chosen[list[n]!] = 1;
        }
    }
    return this.chosen;
  }

  /** Every visible, opaque mesh of the watched decor. */
  private solids(): THREE.Mesh[] {
    const solids: THREE.Mesh[] = [];
    const collect = (node: THREE.Object3D): void => {
      if (!node.visible) return;
      if (
        node instanceof THREE.Mesh &&
        [node.material].flat().every((m: THREE.Material) => !m.transparent && m.depthWrite)
      )
        solids.push(node);
      for (const child of node.children) collect(child);
    };
    for (const root of this.roots) {
      let shown = true;
      root.traverseAncestors((a) => {
        shown &&= a.visible;
      });
      if (shown) collect(root);
    }
    return solids;
  }

  private soup: Soup | null = null;
  /** The decor as world-space triangles on a plan grid, rebuilt when the set of visible meshes changes. */
  private triangles(): Soup {
    const solids = this.solids(),
      key = solids.map((mesh) => mesh.id + ":" + (mesh instanceof THREE.InstancedMesh ? mesh.count : 1)).join(",");
    if (this.soup?.key === key) return this.soup;
    const faces = (mesh: THREE.Mesh) =>
      (mesh.geometry.getIndex()?.count ?? mesh.geometry.getAttribute("position").count) / 3;
    const total = solids.reduce(
      (sum, mesh) => sum + faces(mesh) * (mesh instanceof THREE.InstancedMesh ? mesh.count : 1),
      0,
    );
    const points = new Float32Array(total * 9),
      owner = new Uint16Array(total),
      cells = new Map<number, number[]>();
    const names: string[] = [],
      open: number[] = [],
      twoSided: boolean[] = [];
    const matrix = new THREE.Matrix4(),
      local = new THREE.Matrix4(),
      v = new THREE.Vector3();
    let face = 0;
    solids.forEach((mesh, which) => {
      const materials = [this.dressed[this.indexOf.get(mesh) ?? -1]?.plain ?? mesh.material].flat() as THREE.Material[];
      names.push(
        `${mesh.name || mesh.parent?.name || "mesh"}/${materials[0]?.name || materials[0]?.type || ""}`.replace(
          /[,;|]/g,
          " ",
        ),
      );
      open.push(this.indexOf.get(mesh) ?? -1);
      twoSided.push(materials.some((m) => m.side !== THREE.FrontSide));
      const position = mesh.geometry.getAttribute("position"),
        index = mesh.geometry.getIndex(),
        count = faces(mesh);
      mesh.updateWorldMatrix(true, false);
      for (let instance = 0; instance < (mesh instanceof THREE.InstancedMesh ? mesh.count : 1); instance++) {
        if (mesh instanceof THREE.InstancedMesh) {
          mesh.getMatrixAt(instance, local);
          matrix.multiplyMatrices(mesh.matrixWorld, local);
        } else matrix.copy(mesh.matrixWorld);
        for (let f = 0; f < count; f++, face++) {
          let x0 = Infinity,
            x1 = -Infinity,
            z0 = Infinity,
            z1 = -Infinity;
          for (let corner = 0; corner < 3; corner++) {
            v.fromBufferAttribute(position, index ? index.getX(f * 3 + corner) : f * 3 + corner).applyMatrix4(matrix);
            points[face * 9 + corner * 3] = v.x;
            points[face * 9 + corner * 3 + 1] = v.y;
            points[face * 9 + corner * 3 + 2] = v.z;
            x0 = Math.min(x0, v.x);
            x1 = Math.max(x1, v.x);
            z0 = Math.min(z0, v.z);
            z1 = Math.max(z1, v.z);
          }
          owner[face] = which;
          for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
            for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
              const cell = cellKey(i, j),
                list = cells.get(cell);
              if (list) list.push(face);
              else cells.set(cell, [face]);
            }
        }
      }
    });
    return (this.soup = { key, points, owner, cells, names, open, twoSided, meshes: solids.length });
  }
  /** Lets go of the probe's copy of the decor (tens of megabytes on the island). */
  forget(): void {
    this.soup = null;
    this.plots = null;
  }

  /**
   * The probe as if the player stood at each of these places, the camera keeping its present offset.
   * The whole island is swept this way without walking it; the frame's own aim is restored afterwards.
   */
  sweep(
    camera: THREE.Camera,
    offset: THREE.Vector3,
    body: { radius: number; foot: number },
    places: readonly { px: number; py: number; pz: number }[],
  ): SightProbe[] {
    const eye = this.eye.value.clone(),
      focus = this.focus.value.clone(),
      feet = this.feet.value,
      reach = this.reach.value,
      spot = new THREE.Vector3();
    // The bend is centred where the camera looks: as far from each place as it is from the player now.
    const centre = worldBend.line,
      line = centre - focus.z;
    try {
      return places.map((place) => {
        worldBend.aimAt(place.pz + line);
        this.aim(spot.set(place.px, place.py, place.pz).add(offset), {
          px: place.px,
          py: place.py,
          pz: place.pz,
          radius: body.radius,
          foot: body.foot,
        });
        return this.probe(camera, body.radius);
      });
    } finally {
      worldBend.aimAt(centre);
      this.eye.value.copy(eye);
      this.focus.value.copy(focus);
      this.feet.value = feet;
      this.reach.value = reach;
    }
  }

  /**
   * How much of the player the camera sees, from nine lines of sight across the body: `raw` counts every
   * solid surface facing the camera as a wall (the view before the cut), `seen` lets a line through where
   * the mesh wears the cut and the cut opens more than half the pixels. `worn` names the meshes that would wear it. `why` names what closes the first blocked line. A diagnostic
   * for the recettes: it keeps its own copy of the decor's triangles.
   */
  probe(camera: THREE.Camera, radius: number): SightProbe {
    const started = performance.now(),
      eye = this.eye.value,
      focus = this.focus.value,
      soup = this.triangles(),
      { points } = soup,
      chosen = this.choose();
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0),
      up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const point = new THREE.Vector3(),
      d = new THREE.Vector3(),
      hit = new THREE.Vector3(),
      from = new THREE.Vector3(),
      to = new THREE.Vector3(),
      along = new THREE.Vector3();
    let seen = 0,
      raw = 0,
      lines = 0,
      why = "";
    for (let v = -1; v <= 1; v++)
      for (let u = -1; u <= 1; u++) {
        point
          .copy(focus)
          .addScaledVector(right, u * radius * 0.6)
          .addScaledVector(up, v * radius * 0.6);
        const reach = d.subVectors(point, eye).length() - radius * 0.5;
        d.normalize();
        let walls = 0,
          closed = "";
        // The line of sight is straight where the eye sees it; in the true world, where the triangles are, it arches
        // by the bend. Four straight stretches follow the arch to within a millimetre.
        for (let stretch = 0; stretch < STRETCHES; stretch++) {
          from.copy(eye).addScaledVector(d, (reach * stretch) / STRETCHES);
          from.y += worldBend.drop(from.z);
          to.copy(eye).addScaledVector(d, (reach * (stretch + 1)) / STRETCHES);
          to.y += worldBend.drop(to.z);
          const far = along.subVectors(to, from).length();
          along.divideScalar(far);
          for (let i = Math.floor(Math.min(from.x, to.x) / CELL); i <= Math.floor(Math.max(from.x, to.x) / CELL); i++)
            for (
              let j = Math.floor(Math.min(from.z, to.z) / CELL);
              j <= Math.floor(Math.max(from.z, to.z) / CELL);
              j++
            ) {
              for (const face of soup.cells.get(cellKey(i, j)) ?? []) {
                // Möller–Trumbore, front faces only unless the material shows both.
                const o = face * 9,
                  ax = points[o]!,
                  ay = points[o + 1]!,
                  az = points[o + 2]!;
                const e1x = points[o + 3]! - ax,
                  e1y = points[o + 4]! - ay,
                  e1z = points[o + 5]! - az,
                  e2x = points[o + 6]! - ax,
                  e2y = points[o + 7]! - ay,
                  e2z = points[o + 8]! - az;
                const px = along.y * e2z - along.z * e2y,
                  py = along.z * e2x - along.x * e2z,
                  pz = along.x * e2y - along.y * e2x,
                  det = e1x * px + e1y * py + e1z * pz;
                const which = soup.owner[face]!;
                if (soup.twoSided[which] ? Math.abs(det) < 1e-12 : det < 1e-12) continue;
                const tx = from.x - ax,
                  ty = from.y - ay,
                  tz = from.z - az,
                  a = (tx * px + ty * py + tz * pz) / det;
                if (a < 0 || a > 1) continue;
                const qx = ty * e1z - tz * e1y,
                  qy = tz * e1x - tx * e1z,
                  qz = tx * e1y - ty * e1x,
                  b = (along.x * qx + along.y * qy + along.z * qz) / det;
                if (b < 0 || a + b > 1) continue;
                const t = (e2x * qx + e2y * qy + e2z * qz) / det;
                if (t <= 0 || t > far) continue;
                walls++;
                if (
                  !closed &&
                  !(chosen[soup.open[which]!] === 1 && this.cutAt(hit.copy(from).addScaledVector(along, t)) > 0.5)
                )
                  closed = soup.names[which]!;
              }
            }
        }
        lines++;
        if (!walls) raw++;
        if (!closed) seen++;
        else why ||= closed;
      }
    return {
      seen: seen / lines,
      raw: raw / lines,
      ms: performance.now() - started,
      solids: soup.meshes,
      why,
      worn: this.dressed
        .filter((_, index) => chosen[index] === 1)
        .map((entry) => entry.mesh.name || entry.mesh.parent?.name || "mesh"),
    };
  }
}

type Soup = {
  key: string;
  points: Float32Array;
  owner: Uint16Array;
  cells: Map<number, number[]>;
  names: string[];
  open: number[];
  twoSided: boolean[];
  meshes: number;
};
/** Straight stretches the probe cuts a line of sight into, to follow the bend. */
const STRETCHES = 4;
/** Side of the probe's plan cells, in metres. */
const CELL = 0.12;
const cellKey = (i: number, j: number): number => (i + 4096) * 8192 + (j + 4096);

/** One line of sight for the whole scene, like the probe field: decor dresses itself, the runtime aims it. */
export const sightLine = new SightLine();
