import * as THREE from "three/webgpu";
import { groundAt, islandDecor, islandRivers, landBlocks, levelAt, SHELF, TILE, WATER_LEVEL, LEVEL_TOP, type Island } from "#world/island.ts";
import { TOWN, TOWN_SCALE as K } from "../physics/town-layout.ts";
import { riverMaterial, seaMaterial } from "./water-material.ts";
import { attribute, color, mix, mx_noise_float, positionWorld, uniform, vertexColor } from "three/tsl";
import { SEASON_PALETTE, type Season } from "./seasons.ts";
import { sightLine } from "./sight-line.ts";

type Scalar = THREE.Node<"float">;
/** Island colours, matched to the town's cream fondant and rose syrup (scripts/candy_kit.py). */
export const ISLAND_PALETTE = { grass: "#cfe3a6", sand: "#f8e6c9", cliff: "#e6c193", shore: "#efd2ab", wet: "#d7b48c" } as const;

/**
 * The island around the baked town, in world metres: land blocks (tops and cliffs in one draw),
 * the river carried on to the sea with the town's own current shader, and the sea itself.
 * Lit in real time; the town keeps its baked light.
 */
export class IslandLand {
  readonly group = new THREE.Group();
  private readonly owned: THREE.Mesh[] = [];
  private readonly grass = uniform(new THREE.Color(SEASON_PALETTE.strawberry.grass));
  private readonly sand = uniform(new THREE.Color(SEASON_PALETTE.strawberry.sand));
  /** Repaints meadows and beaches for the season; cliffs keep their biscuit. */
  setSeason(season: Season): void { this.grass.value.set(SEASON_PALETTE[season].grass); this.sand.value.set(SEASON_PALETTE[season].sand); }
  constructor(island: Island, time: Scalar) {
    this.group.name = "jelly-island";
    const land = new THREE.MeshStandardNodeMaterial({ roughness: .9 });
    // A soft mottle keeps wide meadows from reading as flat paint.
    // `ground` marks grass tops (x) and sand tops (y): those take the season's colours.
    const ground = attribute("ground", "vec2"), painted = mix(mix(vertexColor(), color(this.grass), ground.x), color(this.sand), ground.y);
    land.colorNode = painted.mul(mx_noise_float(positionWorld.xz.mul(7)).mul(.05).add(mx_noise_float(positionWorld.xz.mul(23)).mul(.025)).add(1));
    // Cliffs open like the rest of the decor when they stand between the game camera and the player.
    sightLine.veil(this.add(landGeometry(island), land, "island-land", 0, true));
    const rivers = islandRivers(island);
    const channels = rivers.map(r => new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0).rotateX(-Math.PI / 2).translate((r.x0 + r.x1) / 2, WATER_LEVEL, (r.z0 + r.z1) / 2));
    // Same field, scale and speed as the town's reaches: the current runs on across the town's edge without a seam.
    const plan = rivers.map(r => ({ x0: r.x0 / K, x1: r.x1 / K, z0: r.z0 / K, z1: r.z1 / K }));
    this.add(mergeAll(channels), riverMaterial(time, { scale: K, speed: TOWN.river.speed, bounds: plan, bends: true }), "island-river", 2);
    this.add(seaGeometry(rivers), seaMaterial(time, { scale: K * 4, speed: TOWN.river.speed * .2 }), "island-sea", 2);
  }
  private dressed = false;
  /**
   * Plants the island's trees and gumdrops, rebuilt to the town's own measures (scripts/candy_kit.py)
   * and dressed in its materials, minus the town's baked light. Returns the canopy material, which
   * takes the season's colour with the town's.
   */
  dress(island: Island, find: (name: string) => THREE.MeshStandardMaterial | null): THREE.MeshStandardMaterial | null {
    if (this.dressed) return null;
    const unbaked = (name: string) => { const source = find(name); if (!source) return null; const m = source.clone(); m.lightMap = null; m.needsUpdate = true; return m; };
    const canopy = unbaked("Cotton candy"), trunk = unbaked("Caramel"), red = unbaked("Gumdrop red"), pink = unbaked("Gumdrop pink");
    if (!canopy || !trunk || !red || !pink) return null;
    this.dressed = true;
    const decor = islandDecor(island), trees = decor.filter(d => d.kind === "tree");
    const place = (items: typeof decor, geometry: THREE.BufferGeometry, material: THREE.Material, name: string) => {
      if (!items.length) { geometry.dispose(); return; }
      const mesh = new THREE.InstancedMesh(geometry, material, items.length), matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      items.forEach((d, i) => mesh.setMatrixAt(i, matrix.compose(new THREE.Vector3(d.x, d.ground, d.z), turn.setFromAxisAngle(up, d.yaw), new THREE.Vector3(d.scale, d.scale, d.scale))));
      mesh.name = name; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
      this.group.add(mesh); this.owned.push(mesh); sightLine.veil(mesh);
    };
    place(trees, trunkGeometry(), trunk, "island-trunks");
    place(trees.filter(d => d.puffs === 3), canopyGeometry(3), canopy, "island-canopies-3");
    place(trees.filter(d => d.puffs === 5), canopyGeometry(5), canopy, "island-canopies-5");
    place(decor.filter(d => d.kind === "gumdrop" && d.flavor === "red"), gumdropGeometry(), red, "island-gumdrops-red");
    place(decor.filter(d => d.kind === "gumdrop" && d.flavor === "pink"), gumdropGeometry(), pink, "island-gumdrops-pink");
    return canopy;
  }
  private add(geometry: THREE.BufferGeometry, material: THREE.Material, name: string, order: number, shadows = false): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name; mesh.renderOrder = order; mesh.receiveShadow = shadows; mesh.castShadow = shadows;
    this.group.add(mesh); this.owned.push(mesh);
    return mesh;
  }
  dispose(): void {
    for (const mesh of this.owned) { mesh.removeFromParent(); mesh.geometry.dispose(); [mesh.material].flat().forEach(m => m.dispose()); }
    this.owned.length = 0;
  }
}

function mergeAll(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  for (const g of geometries) {
    const base = positions.length / 3, p = g.getAttribute("position"), n = g.getAttribute("normal"), index = g.getIndex();
    for (let i = 0; i < p.count; i++) { positions.push(p.getX(i), p.getY(i), p.getZ(i)); normals.push(n.getX(i), n.getY(i), n.getZ(i)); }
    if (index) for (let i = 0; i < index.count; i++) indices.push(base + index.getX(i));
    else for (let i = 0; i < p.count; i++) indices.push(base + i);
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  merged.setIndex(indices);
  return merged;
}

/** Every land block as a box without a bottom: coloured top, cliff or shore sides down to the sea bed. */
function landGeometry(island: Island): THREE.BufferGeometry {
  const positions: number[] = [], normals: number[] = [], colors: number[] = [], grounds: number[] = [], indices: number[] = [];
  const quad = (corners: readonly (readonly [number, number, number])[], normal: readonly [number, number, number], tint: THREE.Color, ground: readonly [number, number] = [0, 0]) => {
    const base = positions.length / 3;
    for (const c of corners) { positions.push(...c); normals.push(...normal); colors.push(tint.r, tint.g, tint.b); grounds.push(...ground); }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const tint = (hex: string) => new THREE.Color(hex);
  const top = { grass: tint(ISLAND_PALETTE.grass), sand: tint(ISLAND_PALETTE.sand) }, cliff = tint(ISLAND_PALETTE.cliff), shore = tint(ISLAND_PALETTE.shore);
  const blocks = landBlocks(island);
  // The town's model rounds its four outer corners: a corner tile under each keeps the sea from showing through.
  const { i0, i1, j0, j1 } = island.district, corner = (i: number, j: number) => ({ x0: island.x0 + i * TILE, x1: island.x0 + (i + 1) * TILE, z0: island.z0 + j * TILE, z1: island.z0 + (j + 1) * TILE, top: LEVEL_TOP[1] - .001, ground: "grass" as const, level: 1 as const });
  for (const b of [...blocks, corner(i0, j0), corner(i1 - 1, j0), corner(i0, j1 - 1), corner(i1 - 1, j1 - 1)]) {
    const { x0, x1, z0, z1, top: y } = b, side = b.ground === "sand" ? shore : cliff;
    quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 0], top[b.ground], b.ground === "grass" ? [1, 0] : [0, 1]);
    quad([[x0, 0, z1], [x1, 0, z1], [x1, y, z1], [x0, y, z1]], [0, 0, 1], side);
    quad([[x1, 0, z0], [x0, 0, z0], [x0, y, z0], [x1, y, z0]], [0, 0, -1], side);
    quad([[x1, 0, z1], [x1, 0, z0], [x1, y, z0], [x1, y, z1]], [1, 0, 0], side);
    quad([[x0, 0, z0], [x0, 0, z1], [x0, y, z1], [x0, y, z0]], [-1, 0, 0], side);
  }
  // Beaches shelve into the sea: from each sand edge facing open water a slope runs out and down to
  // the sea bed, and a rounded fan fills every outer corner, so the shore reads as one soft line rather
  // than the tiles' staircase. The walkable edge is unchanged; the slope starts where the ground stops.
  const wet = tint(ISLAND_PALETTE.wet), sandTop = top.sand;
  const vertex = (p: readonly [number, number, number], n: THREE.Vector3, c: THREE.Color, g: readonly [number, number]) => { positions.push(...p); normals.push(n.x, n.y, n.z); colors.push(c.r, c.g, c.b); grounds.push(...g); return positions.length / 3 - 1; };
  const slopeNormal = (dx: number, dz: number, y: number) => new THREE.Vector3(dx * y, SHELF, dz * y).normalize();
  /** Two triangles or one, wound to face up and out whatever order the corners come in. */
  const face = (a: number, b: number, c: number) => {
    const p = (k: number) => new THREE.Vector3(positions[k * 3]!, positions[k * 3 + 1]!, positions[k * 3 + 2]!);
    const n = new THREE.Vector3().crossVectors(p(b).sub(p(a)), p(c).sub(p(a)));
    if (n.y >= 0) indices.push(a, b, c); else indices.push(a, c, b);
  };
  const sea = (i: number, j: number) => groundAt(island, i, j) === "sea";
  const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
  for (let j = 0; j < island.depth; j++) for (let i = 0; i < island.width; i++) {
    if (groundAt(island, i, j) !== "sand") continue;
    const y = LEVEL_TOP[levelAt(island, i, j)], x0 = island.x0 + i * TILE, z0 = island.z0 + j * TILE, x1 = x0 + TILE, z1 = z0 + TILE;
    for (const [dx, dz] of sides) {
      if (!sea(i + dx, j + dz)) continue;
      const [a, b]: [[number, number], [number, number]] = dx ? [[dx > 0 ? x1 : x0, z0], [dx > 0 ? x1 : x0, z1]] : [[x0, dz > 0 ? z1 : z0], [x1, dz > 0 ? z1 : z0]];
      const n = slopeNormal(dx, dz, y);
      const ta = vertex([a[0], y, a[1]], n, sandTop, [0, 1]), tb = vertex([b[0], y, b[1]], n, sandTop, [0, 1]);
      const ba = vertex([a[0] + dx * SHELF, 0, a[1] + dz * SHELF], n, wet, [0, 0]), bb = vertex([b[0] + dx * SHELF, 0, b[1] + dz * SHELF], n, wet, [0, 0]);
      face(ta, tb, bb); face(ta, bb, ba);
    }
    // An outer corner (sea on both sides) gets a quarter cone around the corner point.
    for (let k = 0; k < 4; k++) {
      const [ax, az] = sides[k]!, [bx, bz] = sides[(k + 1) % 4]!;
      if (!sea(i + ax, j + az) || !sea(i + bx, j + bz)) continue;
      const cx = ax > 0 || bx > 0 ? x1 : x0, cz = az > 0 || bz > 0 ? z1 : z0, start = Math.atan2(az, ax);
      let turn = Math.atan2(bz, bx) - start; if (turn > Math.PI) turn -= Math.PI * 2; if (turn < -Math.PI) turn += Math.PI * 2;
      const apex = vertex([cx, y, cz], new THREE.Vector3(ax + bx, Math.SQRT2 * SHELF / y, az + bz).normalize(), sandTop, [0, 1]);
      let previous = -1;
      for (let step = 0; step <= 10; step++) {
        const angle = start + turn * step / 10, ux = Math.cos(angle), uz = Math.sin(angle);
        const rim = vertex([cx + ux * SHELF, 0, cz + uz * SHELF], slopeNormal(ux, uz, y), wet, [0, 0]);
        if (previous >= 0) face(apex, previous, rim);
        previous = rim;
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("ground", new THREE.Float32BufferAttribute(grounds, 2));
  geometry.setIndex(indices);
  return geometry;
}

/** A wide sheet of syrup sea, open where the town's river and the island's rivers run (they have their own water). */
function seaGeometry(rivers: readonly { x0: number; x1: number; z0: number; z1: number }[]): THREE.BufferGeometry {
  const reach = 14, outline = new THREE.Shape([new THREE.Vector2(-reach, -reach), new THREE.Vector2(reach, -reach), new THREE.Vector2(reach, reach), new THREE.Vector2(-reach, reach)]);
  const town = { x0: -TOWN.base.hx * K, x1: TOWN.base.hx * K, z0: -TOWN.base.hz * K, z1: TOWN.base.hz * K };
  // Shape space is the XZ plane seen from above with y = -z, so the rotated sheet lands the right way round.
  // Holes must not touch: each river's hole stops a millimetre short of the town's.
  const apart = rivers.map(r => ({ ...r, z0: Math.abs(r.z0 - town.z1) < 1e-9 ? r.z0 + .001 : r.z0, z1: Math.abs(r.z1 - town.z0) < 1e-9 ? r.z1 - .001 : r.z1 }));
  for (const r of [town, ...apart]) outline.holes.push(new THREE.Path([new THREE.Vector2(r.x0, -r.z0), new THREE.Vector2(r.x0, -r.z1), new THREE.Vector2(r.x1, -r.z1), new THREE.Vector2(r.x1, -r.z0)]));
  return new THREE.ShapeGeometry(outline).rotateX(-Math.PI / 2).translate(0, WATER_LEVEL, 0);
}

/** The town's trunk: a caramel cone standing on y = 0 (candy_kit.cotton_tree), in world metres. */
function trunkGeometry(): THREE.BufferGeometry {
  const { trunkBottom, trunkTop, trunkHeight } = TOWN.tree;
  return new THREE.CylinderGeometry(trunkTop * K, trunkBottom * K, trunkHeight * K, 32).translate(0, trunkHeight * K / 2, 0);
}

/** The town's canopy: three or five icosphere puffs over the trunk (candy_kit.cotton_tree). */
function canopyGeometry(puffs: 3 | 5): THREE.BufferGeometry {
  const r = TOWN.tree.canopy, crown = TOWN.tree.trunkHeight + r * .55;
  const crowns = puffs === 3 ? [[0, r * .8, 0, 1], [-r * .65, 0, 0, .9], [r * .65, 0, 0, .9]]
    : [[0, r * .85, 0, 1], [-r * .8, 0, -r * .15, .9], [r * .8, 0, -r * .1, .92], [-r * .1, -r * .05, r * .8, .95], [r * .1, r * .05, -r * .8, .88]];
  // Offsets are in plan axes like candy_kit's point(): y is up. Detail 7 matches Blender's 3 subdivisions (1,280 faces).
  return mergeAll(crowns.map(([dx, dy, dz, size]) => new THREE.IcosahedronGeometry(r * size! * K, 7).translate(dx! * K, (crown + dy!) * K, dz! * K)));
}

/** The town's gumdrop: a sphere cut just under its equator, stretched to the gumdrop's radius and height (candy_kit.gumdrop). */
function gumdropGeometry(): THREE.BufferGeometry {
  const { radius, height } = TOWN.gumdrop, geometry = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.acos(-.1)), p = geometry.getAttribute("position");
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * radius * K, (p.getY(i) + .1) / 1.1 * height * K, p.getZ(i) * radius * K);
  geometry.computeVertexNormals();
  return geometry;
}
