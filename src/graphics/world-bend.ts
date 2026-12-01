import * as THREE from "three/webgpu";
import { longestAlongZ, sliceAlongZ } from "./slice-geometry.ts";
import {
  cameraProjectionMatrix,
  cameraViewMatrix,
  modelWorldMatrix,
  modelWorldMatrixInverse,
  positionLocal,
  positionView,
  positionWorld,
  uniform,
  vec3,
  vec4,
} from "three/tsl";

/**
 * The world rolls away from the game camera like a log: every vertex drops by `curve` metres per square
 * metre of distance north or south of the line the camera looks at. `ease` is how fast the bend comes
 * and goes when play starts or stops (per second). The bend is applied vertex by vertex, so still decor is cut
 * into strips no longer than `span` metres north to south: no face then strays from the curve by more than
 * curve·(span/2)², half a millimetre.
 */
export const BEND = { curve: 0.2, ease: 5, span: 0.1 } as const;

type Bendable = THREE.Object3D & {
  material: THREE.Material | THREE.Material[];
  geometry?: THREE.BufferGeometry;
  boundingSphere?: THREE.Sphere | null;
  computeBoundingSphere?: () => void;
};
type Slots = {
  setupModelViewProjection?: unknown;
  positionNode?: unknown;
  castShadowPositionNode?: unknown;
  receivedShadowPositionNode?: unknown;
  transmission?: number;
  transmissionNode?: unknown;
  needsUpdate: boolean;
};
export type BendAudit = {
  curve: number;
  objects: number;
  materials: number;
  projected: number;
  displaced: number;
  missing: string[];
  unculled: number;
  longest: number;
  longestIn: string;
  strays: number;
  strips: number;
};

/**
 * One bend for the whole scene. The drop depends on a vertex's world z alone, so whatever stands on the
 * ground drops with the ground under it: nothing floats, nothing sinks, as long as every material is bent.
 * `dress` sees to that each frame, by one of two routes:
 *
 * - **projected** (almost everything): only the clip-space position is bent, by replacing the material's
 *   `setupModelViewProjection`. World and view positions stay true, so lighting, shadow lookups, fog, water
 *   and every world-space rule are untouched, and the shadow pass, which draws with its own material, sees
 *   the true geometry. (three's `vertexNode` would do the same on screen, but it then rebuilds the view
 *   position from the bent clip position in the fragment stage, and the sun's light goes wrong.)
 * - **displaced** (transmissive materials, the gel first): three projects a refracted ray with the camera's
 *   own matrices to sample what lies behind. That only lands on the right pixels if the material's world
 *   position is itself the bent one, so these move their vertices (`positionNode`), cast shadows from where
 *   they truly are (`castShadowPositionNode`) and receive them there too (`receivedShadowPositionNode`).
 *
 * With the curve at zero both routes add an exact zero: outside play the scene renders bit for bit as before.
 */
export class WorldBend {
  private readonly curve = uniform(0);
  /** World z of the line the bend is centred on: where the camera looks. */
  private readonly centre = uniform(0);
  private readonly project: () => unknown;
  private readonly displaced: unknown;
  private readonly unmoved: unknown;
  private readonly truly: unknown;
  private readonly seen = new WeakMap<THREE.Material, "projected" | "displaced">();
  private unculled = new Set<THREE.Object3D>();
  private readonly frustum = new THREE.Frustum();
  private readonly matrix = new THREE.Matrix4();
  private readonly sphere = new THREE.Sphere();

  /** The drop at a world z, as a shader node: for world-space rules that must follow what the eye sees (the sight line). */
  dropAt(z: THREE.Node<"float">): THREE.Node<"float"> {
    const away = z.sub(this.centre);
    return this.curve.mul(away).mul(away);
  }

  constructor() {
    const dropAt = (z: THREE.Node<"float">) => this.dropAt(z);
    // three's own projection, plus the drop: with no curve it adds an exact zero. One function for every material,
    // so the audit can tell it is there.
    // The vertex's world z is worked out here, from the local position as it stands at this point (instancing included).
    // Not from `positionWorld`: that node is built once per stage, and asking for it from inside the projection
    // leaves the fragment stage with a position that was never filled in (the sun's shadows then cover everything).
    const world = modelWorldMatrix.mul(vec4(positionLocal, 1));
    const fall = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(0, dropAt(world.z).negate(), 0, 0)));
    this.project = () => cameraProjectionMatrix.mul(positionView).add(fall);
    // The drop is a world vector, brought back to the mesh's space.
    this.displaced = positionLocal.add(modelWorldMatrixInverse.mul(vec4(0, dropAt(world.z).negate(), 0, 0)).xyz);
    this.unmoved = vec3(positionLocal);
    // For a displaced material `positionWorld` is the bent position: its true place is that much higher.
    this.truly = positionWorld.add(vec3(0, dropAt(positionWorld.z), 0));
  }

  /** How far a point at this world z drops on screen, in metres: the shader's rule, for everything computed on the CPU. */
  drop(z: number): number {
    const away = z - this.centre.value;
    return this.curve.value * away * away;
  }
  /** The bend's strength now, and the z it is centred on. */
  get strength(): number {
    return this.curve.value;
  }
  get line(): number {
    return this.centre.value;
  }

  /** Each frame: where the camera looks, and whether the world should be bent (play in the village). Eased, never a pop. */
  update(centre: number, on: boolean, seconds: number): void {
    this.centre.value = centre;
    const goal = on ? BEND.curve : 0,
      step = Math.min(1, Math.max(0, seconds) * BEND.ease);
    this.curve.value += (goal - this.curve.value) * step;
    if (Math.abs(goal - this.curve.value) < 1e-5) this.curve.value = goal;
  }
  /** Runs a render that must see the true world (a pass drawn from a light, with override materials that inherit `positionNode`). */
  flat<T>(draw: () => T): T {
    const curve = this.curve.value;
    this.curve.value = 0;
    try {
      return draw();
    } finally {
      this.curve.value = curve;
    }
  }
  /** Triangles the cuts have added so far. */
  private strips = 0;
  /** Per geometry, the placements it has been cut for: one geometry may serve several meshes, each turned its own way. */
  private readonly cut = new WeakMap<THREE.BufferGeometry, number[][]>();
  /**
   * For still decor, once it stands where it will stay: cuts its long faces into strips (slice-geometry.ts).
   * A floor of two triangles would otherwise sink as one slab while the houses on it follow the curve.
   * Instanced and animated meshes are left alone: their faces are small. Returns the triangles added.
   */
  tessellate(...roots: THREE.Object3D[]): number {
    let added = 0;
    for (const root of roots) {
      // World matrices are forced from the top: a model loaded on its own keeps the matrices it had before it was placed.
      let top = root;
      while (top.parent) top = top.parent;
      top.updateMatrixWorld(true);
      root.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (
          !mesh.isMesh ||
          (mesh as unknown as { isInstancedMesh?: boolean }).isInstancedMesh ||
          (mesh as unknown as { isSkinnedMesh?: boolean }).isSkinnedMesh
        )
          return;
        // What decides the cut is how the mesh's own axes run north to south: the z row of its world matrix.
        const e = mesh.matrixWorld.elements,
          row = [e[2]!, e[6]!, e[10]!, e[14]!],
          known = this.cut.get(mesh.geometry) ?? [];
        if (known.some((other) => other.every((value, n) => Math.abs(value - row[n]!) < 1e-6))) return;
        this.cut.set(mesh.geometry, [...known, row]);
        added += sliceAlongZ(mesh.geometry, mesh.matrixWorld, BEND.span);
      });
    }
    this.strips += added;
    return added;
  }

  /** For a measure made as if the camera looked elsewhere (the sight line's sweep); returns what to restore. */
  aimAt(centre: number): number {
    const before = this.centre.value;
    this.centre.value = centre;
    return before;
  }

  /**
   * Before every render, and before pipelines are compiled: bends each material not seen yet, and keeps
   * three from culling what the bend brings into view. Far objects stand above the camera's real frustum
   * and drop into the picture: those are drawn without frustum culling while the bend lasts.
   */
  dress(scene: THREE.Object3D, camera: THREE.Camera): void {
    const bent = this.curve.value > 0,
      next = new Set<THREE.Object3D>();
    if (bent)
      this.frustum.setFromProjectionMatrix(
        this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
        camera.coordinateSystem,
      );
    const visit = (node: THREE.Object3D, shown: boolean): void => {
      const object = node as Bendable;
      if (object.material) {
        for (const material of [object.material].flat()) if (!this.seen.has(material)) this.bend(material);
        if (bent && shown && (object.frustumCulled || this.unculled.has(object)) && this.dropsIntoView(object)) {
          object.frustumCulled = false;
          next.add(object);
        }
      }
      for (const child of node.children) visit(child, shown && child.visible);
    };
    visit(scene, scene.visible);
    for (const object of this.unculled) if (!next.has(object)) object.frustumCulled = true;
    this.unculled = next;
  }

  private bend(material: THREE.Material): void {
    const slots = material as unknown as Slots;
    // three uploads an object's uniforms again only when it sees a reason: a material with no node of its own on a
    // still mesh keeps the values of its first frame. The curve eases in from zero, so the island's gumdrops and trees
    // stood unbent while the ground and their shadows fell away (Astra's review of B4). A node among the material's
    // properties makes three refresh it every frame; the curve itself is the one that matters.
    (material as unknown as { bendNode?: unknown }).bendNode = this.curve;
    // Classic materials (the town's model) carry the node as a plain property: three copies it into the node material it builds.
    if ((slots.transmission ?? 0) > 0 || slots.transmissionNode) {
      this.seen.set(material, "displaced");
      if (!slots.positionNode) {
        slots.positionNode = this.displaced;
        slots.castShadowPositionNode = this.unmoved;
        slots.receivedShadowPositionNode = this.truly;
        slots.needsUpdate = true;
      }
    } else {
      this.seen.set(material, "projected");
      // An own property shadows the class's method; on a classic material three copies it onto the node material it builds.
      if (slots.setupModelViewProjection !== this.project) {
        slots.setupModelViewProjection = this.project;
        slots.needsUpdate = true;
      }
    }
  }

  /** True when the object, dropped by the bend, reaches into the camera's frustum. */
  private dropsIntoView(object: Bendable): boolean {
    let bounds = object.boundingSphere;
    if (bounds === null) {
      object.computeBoundingSphere?.();
      bounds = object.boundingSphere;
    }
    if (!bounds) {
      if (!object.geometry) return false;
      object.geometry.boundingSphere ?? object.geometry.computeBoundingSphere();
      bounds = object.geometry.boundingSphere;
    }
    if (!bounds) return false;
    const sphere = this.sphere.copy(bounds).applyMatrix4(object.matrixWorld),
      away = Math.abs(sphere.center.z - this.centre.value);
    sphere.center.y -= this.drop(sphere.center.z);
    // Across the object the drop varies by its slope times the radius.
    sphere.radius *= 1 + 2 * this.curve.value * (away + sphere.radius);
    return this.frustum.intersectsSphere(sphere);
  }

  /**
   * Casts a pointer ray against the true world for what it shows in the bent one. What is seen at a depth z
   * truly stands higher by the drop at that z, so the ray is lifted by that drop before it is cast; the depth
   * being the unknown, the ray is walked from the camera outwards and the first hit that lies at the depth
   * it was lifted for is kept, then refined from the drop where it really is. Near the horizon a single guess
   * would miss by centimetres; this does not. The hit comes back in true world coordinates, the ray as last cast.
   */
  cast<T extends { z: number }>(ray: THREE.Ray, pick: (ray: THREE.Ray) => T | null, reach = 3): T | null {
    if (this.curve.value <= 0) return pick(ray);
    const y = ray.origin.y,
      steps = 48,
      stride = reach / steps,
      lean = Math.abs(ray.direction.z);
    // A ray that hardly travels north or south is lifted by one and the same drop all along.
    const slack = lean < 0.05 ? Infinity : lean * stride + 0.001;
    for (let step = 0; step <= steps; step++) {
      const z = ray.origin.z + ray.direction.z * stride * step;
      ray.origin.y = y + this.drop(z);
      let hit = pick(ray);
      if (!hit || Math.abs(hit.z - z) > slack) continue;
      // Each pass shrinks the error by the bend's slope over the ray's own: fast near the player, slow towards the horizon.
      for (let n = 0; n < 16; n++) {
        ray.origin.y = y + this.drop(hit.z);
        const again = pick(ray);
        if (!again) break;
        const moved = Math.abs(again.z - hit.z);
        hit = again;
        if (moved < 1e-5) break;
      }
      return hit;
    }
    ray.origin.y = y;
    return null;
  }

  /** What a recette checks: every drawn material is bent, by which route, and what is missing. */
  audit(scene: THREE.Object3D): BendAudit {
    const materials = new Set<THREE.Material>(),
      missing = new Set<string>(),
      measured = new Map<THREE.BufferGeometry, number>();
    let objects = 0,
      projected = 0,
      displaced = 0,
      longest = 0,
      longestIn = "";
    scene.traverseVisible((node) => {
      const object = node as Bendable;
      if (!object.material) return;
      objects++;
      // The longest face north to south decides how far a surface can stray from the curve. Animated meshes that
      // draw a part of larger buffers are skipped: what lies past their draw range is not geometry.
      const mesh = node as THREE.Mesh;
      if (
        mesh.isMesh &&
        !(mesh as unknown as { isInstancedMesh?: boolean }).isInstancedMesh &&
        mesh.geometry.drawRange.count === Infinity
      ) {
        let run = measured.get(mesh.geometry);
        if (run === undefined) measured.set(mesh.geometry, (run = longestAlongZ(mesh.geometry, mesh.matrixWorld)));
        if (run > longest) {
          longest = run;
          longestIn = node.name || node.parent?.name || node.type;
        }
      }
      for (const material of [object.material].flat()) {
        if (materials.has(material)) continue;
        materials.add(material);
        const slots = material as unknown as Slots;
        if (Object.hasOwn(material, "setupModelViewProjection") && slots.setupModelViewProjection === this.project)
          projected++;
        else if (slots.positionNode === this.displaced && slots.castShadowPositionNode === this.unmoved) displaced++;
        else missing.add(`${node.name || node.parent?.name || node.type}/${material.name || material.type}`);
      }
    });
    return {
      curve: this.curve.value,
      objects,
      materials: materials.size,
      projected,
      displaced,
      missing: [...missing],
      unculled: this.unculled.size,
      longest,
      longestIn,
      strays: BEND.curve * (longest / 2) ** 2,
      strips: this.strips,
    };
  }
}

/** One bend for the whole scene, like the sight line: the runtime aims it, materials are dressed as they appear. */
export const worldBend = new WorldBend();
