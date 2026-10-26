import * as THREE from "three/webgpu";
import { islandRivers, landBlocks, TILE, WATER_LEVEL, LEVEL_TOP, type Island } from "#world/island.ts";
import { TOWN, TOWN_SCALE as K } from "../physics/town-layout.ts";
import { riverMaterial, seaMaterial } from "./water-material.ts";
import { attribute, color, mix, mx_noise_float, positionWorld, uniform, vertexColor } from "three/tsl";
import { SEASON_PALETTE, type Season } from "./seasons.ts";

type Scalar = THREE.Node<"float">;
/** Island colours, matched to the town's cream fondant and rose syrup (scripts/candy_kit.py). */
export const ISLAND_PALETTE = { grass: "#cfe3a6", sand: "#f8e6c9", cliff: "#e6c193", shore: "#efd2ab" } as const;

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
    this.add(landGeometry(island), land, "island-land", 0, true);
    const rivers = islandRivers(island);
    const channels = rivers.map(r => new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0).rotateX(-Math.PI / 2).translate((r.x0 + r.x1) / 2, WATER_LEVEL, (r.z0 + r.z1) / 2));
    // Same field, scale and speed as the town's reaches: the current runs on across the town's edge without a seam.
    const plan = rivers.map(r => ({ x0: r.x0 / K, x1: r.x1 / K, z0: r.z0 / K, z1: r.z1 / K }));
    this.add(mergeAll(channels), riverMaterial(time, { scale: K, speed: TOWN.river.speed, bounds: plan, bends: true }), "island-river", 2);
    this.add(seaGeometry(rivers), seaMaterial(time, { scale: K * 4, speed: TOWN.river.speed * .2 }), "island-sea", 2);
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
