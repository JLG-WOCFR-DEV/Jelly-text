import * as THREE from "three/webgpu";
import {
  groundAt,
  islandDecor,
  islandRivers,
  landBlocks,
  levelAt,
  SHELF,
  TILE,
  WATER_LEVEL,
  LEVEL_TOP,
  type Island,
  type IslandDecor,
} from "#world/island.ts";
import { TOWN, TOWN_SCALE as K } from "../physics/town-layout.ts";
import { riverMaterial, seaMaterial } from "./water-material.ts";
import {
  abs,
  attribute,
  color,
  dot,
  exp,
  float,
  floor,
  fract,
  length,
  max,
  min,
  mix,
  mx_noise_float,
  normalWorld,
  positionWorld,
  sin,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from "three/tsl";
import { pathMask } from "#world/paths.ts";
import { SEASON_PALETTE, type Season } from "./seasons.ts";
import { sightLine } from "./sight-line.ts";
import {
  CONTACT_LIFT,
  VILLAGE_CAP,
  VILLAGE_CORE,
  VILLAGE_DEPTH,
  contactShadowGeometry,
  contactShadowMaterial,
} from "./contact-shadows.ts";

type Scalar = THREE.Node<"float">;
/** Island colours, matched to the town's cream fondant and rose syrup (scripts/candy_kit.py). */
export const ISLAND_PALETTE = {
  grass: "#cfe3a6",
  sand: "#f8e6c9",
  cliff: "#e6c193",
  shore: "#efd2ab",
  wet: "#d7b48c",
  path: "#bf9060",
} as const;
/** Metres between two motifs of the grass, and how high up the sand the wash climbs. */
const MOTIF = 0.03,
  SWASH = 0.007;
/** The grass motif of each season, as weights for dots, dashes, diamonds and crosses. */
/** How much the island's snow dims at the heart of a winter night (measured by `island-anchoring`). */
export const SNOW_NIGHT_DIM = 0.08;
export const SEASON_MOTIF: Readonly<Record<Season, readonly [number, number, number, number]>> = {
  strawberry: [1, 0, 0, 0],
  lemon: [0, 1, 0, 0],
  praline: [0, 0, 1, 0],
  frost: [0, 0, 0, 1],
};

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
  /** On a winter night, how dark the snow turns (0 by day and out of the frost season): from `TownLand.setDaylight`. */
  private readonly snowNight = uniform(0);
  setSnowNight(night: number): void {
    this.snowNight.value = night;
  }
  setSeason(season: Season): void {
    this.grass.value.set(SEASON_PALETTE[season].grass);
    this.sand.value.set(SEASON_PALETTE[season].sand);
    this.motif.value.set(...SEASON_MOTIF[season]);
  }
  constructor(island: Island, time: Scalar) {
    this.group.name = "jelly-island";
    const land = new THREE.MeshStandardNodeMaterial({ roughness: 0.9 });
    // Snow under the night's blue light read brighter than the baked town beside it: 7 % at 23 h in December, against
    // 1.6 % in October (Astra's review of B4). It dims with the night, in the frost season only.
    land.colorNode = this.paint(island, time).mul(float(1).sub(this.snowNight.mul(SNOW_NIGHT_DIM)));
    // Cliffs open like the rest of the decor when they stand between the game camera and the player.
    sightLine.veil(this.add(landGeometry(island), land, "island-land", 0, true));
    const rivers = islandRivers(island);
    const channels = rivers.map((r) =>
      new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0)
        .rotateX(-Math.PI / 2)
        .translate((r.x0 + r.x1) / 2, WATER_LEVEL, (r.z0 + r.z1) / 2),
    );
    // Same field, scale and speed as the town's reaches: the current runs on across the town's edge without a seam.
    const plan = rivers.map((r) => ({ x0: r.x0 / K, x1: r.x1 / K, z0: r.z0 / K, z1: r.z1 / K }));
    this.add(
      mergeAll(channels),
      riverMaterial(time, { scale: K, speed: TOWN.river.speed, bounds: plan, bends: true }),
      "island-river",
      2,
    );
    this.add(seaGeometry(rivers), seaMaterial(time, { scale: K * 4, speed: TOWN.river.speed * 0.2 }), "island-sea", 2);
  }
  /** Which of the four grass motifs shows: one per season. */
  private readonly motif = uniform(new THREE.Vector4(...SEASON_MOTIF.strawberry));
  private trodden: THREE.DataTexture | null = null;
  /**
   * The island's ground, painted in the shader (plan 020, B3): nothing but the land's one mesh, no texture file.
   * - **Grass** wears a small motif that changes with the season, as its colour does: dots, dashes, diamonds, crosses.
   * - **Sand** has grain and ripples.
   * - **Paths** of trodden earth run from the town to the beaches (packages/world/paths.ts), read from a picture
   *   of one byte a tile.
   * - **Cliffs** are nougat: almond and pistachio chips, fine layers, a paler lip under the grass.
   * - **The shore** moves: the wash climbs the sand and falls back, edged with froth, and leaves it wet.
   *   It runs on the water's own clock, so it stands still under reduced motion.
   */
  private paint(island: Island, time: Scalar) {
    const world = positionWorld,
      xz = world.xz,
      clock = float(time);
    // `ground` marks grass tops (x) and sand tops (y): those take the season's colours.
    const ground = attribute("ground", "vec2");
    // Grass: motifs in staggered rows, a touch darker than the meadow.
    const cell = xz.div(MOTIF),
      staggered = vec2(cell.x.add(floor(cell.y).mul(0.5)), cell.y),
      q = fract(staggered).sub(0.5),
      ax = abs(q.x),
      ay = abs(q.y);
    const within = (edge: number, value: THREE.Node<"float">) => float(1).sub(smoothstep(edge, edge + 0.06, value));
    const dots = within(0.16, length(q)),
      dashes = within(0.07, ay).mul(within(0.27, ax)),
      diamonds = within(0.2, ax.add(ay)),
      crosses = within(0.03, min(ax, ay)).mul(within(0.2, max(ax, ay)));
    const meadow = color(this.grass).mul(
      float(1).sub(dot(vec4(dots, dashes, diamonds, crosses), this.motif).mul(0.11)),
    );
    // Sand: fine grain, and ripples the wind left.
    const grain = mx_noise_float(xz.mul(95)).mul(0.04),
      ripples = sin(
        xz.x
          .mul(38)
          .add(xz.y.mul(150))
          .add(mx_noise_float(xz.mul(5)).mul(4)),
      ).mul(0.022);
    const beach = color(this.sand).mul(grain.add(ripples).add(1));
    // Paths: the tiles feet have worn, with a ragged edge; only on grass.
    const picture = (this.trodden = new THREE.DataTexture(
      pathMask(island),
      island.width,
      island.depth,
      THREE.RedFormat,
      THREE.UnsignedByteType,
    ));
    picture.magFilter = picture.minFilter = THREE.LinearFilter;
    picture.needsUpdate = true;
    const worn = texture(
      picture,
      xz.sub(vec2(island.x0, island.z0)).div(vec2(island.width * TILE, island.depth * TILE)),
    ).r;
    const path = smoothstep(0.3, 0.55, worn.add(mx_noise_float(xz.mul(40)).mul(0.22))).mul(ground.x);
    const earth = mix(color(ISLAND_PALETTE.path), color(this.sand), 0.15).mul(grain.mul(1.5).add(1));
    const top = mix(mix(mix(vertexColor(), meadow, ground.x), beach, ground.y), earth, path);
    // Cliffs: whatever stands steep. Chips of almond and pistachio in the biscuit, layers, and a pale lip at each level's top.
    const steep = float(1).sub(smoothstep(0.35, 0.75, normalWorld.y)),
      chunk = vec3(xz.x.add(xz.y), world.y, xz.x.sub(xz.y)).mul(26);
    const almond = smoothstep(0.28, 0.4, mx_noise_float(chunk)),
      pistachio = smoothstep(0.34, 0.44, mx_noise_float(chunk.mul(1.7).add(11)));
    const lip = (height: number) =>
      smoothstep(height - 0.01, height - 0.002, world.y).mul(
        float(1).sub(smoothstep(height + 0.0005, height + 0.0015, world.y)),
      );
    const nougat = mix(
      mix(mix(vertexColor(), color("#fff4e2"), almond.mul(0.75)), color("#b7cf9c"), pistachio.mul(0.6)).mul(
        sin(world.y.mul(300)).mul(0.025).add(1),
      ),
      color("#fff4e2"),
      max(lip(LEVEL_TOP[1]), lip(LEVEL_TOP[2])).mul(0.5),
    );
    const dry = mix(top, nougat, steep);
    // The shore: how high the wash stands now (it comes and goes, later here than there), wet sand below it, froth on its edge.
    const above = world.y.sub(WATER_LEVEL),
      surge = sin(clock.mul(1.3).add(mx_noise_float(xz.mul(2.2)).mul(5)))
        .mul(0.5)
        .add(0.5),
      reach = surge.mul(SWASH).add(0.0015);
    const wet = float(1).sub(smoothstep(reach, reach.add(0.006), above));
    const froth = exp(above.sub(reach).div(0.0016).pow(2).negate())
      .mul(
        mx_noise_float(xz.mul(60).add(clock.mul(0.6)))
          .mul(0.35)
          .add(0.75),
      )
      .mul(smoothstep(-0.002, 0, above));
    const shore = mix(mix(dry, dry.mul(0.84), wet.mul(0.9)), color("#fffaf2"), froth.mul(0.85).clamp(0, 1));
    // A soft mottle keeps wide meadows from reading as flat paint.
    return shore.mul(
      mx_noise_float(xz.mul(7))
        .mul(0.05)
        .add(mx_noise_float(xz.mul(23)).mul(0.025))
        .add(1),
    );
  }
  private dressed = false;
  /**
   * Plants the island's trees and gumdrops, rebuilt to the town's own measures (scripts/candy_kit.py)
   * and dressed in its materials, minus the town's baked light. Returns the canopy material, which
   * takes the season's colour with the town's.
   */
  dress(island: Island, find: (name: string) => THREE.MeshStandardMaterial | null): THREE.MeshStandardMaterial | null {
    if (this.dressed) return null;
    const unbaked = (name: string) => {
      const source = find(name);
      if (!source) return null;
      const m = source.clone();
      m.lightMap = null;
      m.needsUpdate = true;
      return m;
    };
    const canopy = unbaked("Cotton candy"),
      trunk = unbaked("Caramel"),
      red = unbaked("Gumdrop red"),
      pink = unbaked("Gumdrop pink");
    if (!canopy || !trunk || !red || !pink) return null;
    this.dressed = true;
    const decor = islandDecor(island),
      trees = decor.filter((d) => d.kind === "tree");
    const place = (items: typeof decor, geometry: THREE.BufferGeometry, material: THREE.Material, name: string) => {
      if (!items.length) {
        geometry.dispose();
        return;
      }
      const mesh = new THREE.InstancedMesh(geometry, material, items.length),
        matrix = new THREE.Matrix4(),
        turn = new THREE.Quaternion(),
        up = new THREE.Vector3(0, 1, 0);
      items.forEach((d, i) =>
        mesh.setMatrixAt(
          i,
          matrix.compose(
            new THREE.Vector3(d.x, d.ground, d.z),
            turn.setFromAxisAngle(up, d.yaw),
            new THREE.Vector3(d.scale, d.scale, d.scale),
          ),
        ),
      );
      mesh.name = name;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.owned.push(mesh);
      sightLine.veil(mesh);
    };
    place(trees, trunkGeometry(), trunk, "island-trunks");
    place(
      trees.filter((d) => d.puffs === 3),
      canopyGeometry(3),
      canopy,
      "island-canopies-3",
    );
    place(
      trees.filter((d) => d.puffs === 5),
      canopyGeometry(5),
      canopy,
      "island-canopies-5",
    );
    place(
      decor.filter((d) => d.kind === "gumdrop" && d.flavor === "red"),
      gumdropGeometry(),
      red,
      "island-gumdrops-red",
    );
    place(
      decor.filter((d) => d.kind === "gumdrop" && d.flavor === "pink"),
      gumdropGeometry(),
      pink,
      "island-gumdrops-pink",
    );
    this.groundDecor(decor);
    return canopy;
  }
  /**
   * Plan 020, B4: what stands on the island touches its ground. A soft dark disc at the foot of each tree and under
   * each gumdrop, the same as under a gel: the sun's shadow map covers only the view's middle, and fades by day,
   * while these hold everywhere and at every hour. One draw for all of them; they never move.
   */
  private groundDecor(decor: readonly IslandDecor[]): void {
    if (!decor.length) return;
    const geometry = contactShadowGeometry(),
      strength = new Float32Array(decor.length);
    geometry.setAttribute("contactStrength", new THREE.InstancedBufferAttribute(strength, 1));
    const mesh = new THREE.InstancedMesh(geometry, contactShadowMaterial(VILLAGE_CORE), decor.length),
      matrix = new THREE.Matrix4();
    decor.forEach((d, n) => {
      // A tree: wider than its trunk, under the heart of its canopy. A gumdrop: a little wider than itself.
      // The canopy hides the ground round its trunk from the game's camera: the disc reaches out beyond it.
      const size = (d.kind === "tree" ? TOWN.tree.canopy * 2.6 : TOWN.gumdrop.radius * 3.4) * K * d.scale;
      mesh.setMatrixAt(n, matrix.makeScale(size, 1, size).setPosition(d.x, d.ground + CONTACT_LIFT, d.z));
      strength[n] = Math.min(VILLAGE_CAP, (d.kind === "tree" ? 0.4 : 0.44) * VILLAGE_DEPTH);
    });
    mesh.name = "island-contact-shadows";
    mesh.renderOrder = 1;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.owned.push(mesh);
  }
  private add(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    name: string,
    order: number,
    shadows = false,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.renderOrder = order;
    mesh.receiveShadow = shadows;
    mesh.castShadow = shadows;
    this.group.add(mesh);
    this.owned.push(mesh);
    return mesh;
  }
  dispose(): void {
    for (const mesh of this.owned) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      [mesh.material].flat().forEach((m) => m.dispose());
    }
    this.trodden?.dispose();
    this.trodden = null;
    this.owned.length = 0;
  }
}

function mergeAll(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = [],
    normals: number[] = [],
    indices: number[] = [];
  for (const g of geometries) {
    const base = positions.length / 3,
      p = g.getAttribute("position"),
      n = g.getAttribute("normal"),
      index = g.getIndex();
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
    }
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
  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    grounds: number[] = [],
    indices: number[] = [];
  const quad = (
    corners: readonly (readonly [number, number, number])[],
    normal: readonly [number, number, number],
    tint: THREE.Color,
    ground: readonly [number, number] = [0, 0],
  ) => {
    const base = positions.length / 3;
    for (const c of corners) {
      positions.push(...c);
      normals.push(...normal);
      colors.push(tint.r, tint.g, tint.b);
      grounds.push(...ground);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const tint = (hex: string) => new THREE.Color(hex);
  const top = { grass: tint(ISLAND_PALETTE.grass), sand: tint(ISLAND_PALETTE.sand) },
    cliff = tint(ISLAND_PALETTE.cliff),
    shore = tint(ISLAND_PALETTE.shore);
  const blocks = landBlocks(island);
  // The town's model rounds its four outer corners: a corner tile under each keeps the sea from showing through.
  const { i0, i1, j0, j1 } = island.district,
    corner = (i: number, j: number) => ({
      x0: island.x0 + i * TILE,
      x1: island.x0 + (i + 1) * TILE,
      z0: island.z0 + j * TILE,
      z1: island.z0 + (j + 1) * TILE,
      top: LEVEL_TOP[1] - 0.001,
      ground: "grass" as const,
      level: 1 as const,
    });
  for (const b of [...blocks, corner(i0, j0), corner(i1 - 1, j0), corner(i0, j1 - 1), corner(i1 - 1, j1 - 1)]) {
    const { x0, x1, z0, z1, top: y } = b,
      side = b.ground === "sand" ? shore : cliff;
    quad(
      [
        [x0, y, z1],
        [x1, y, z1],
        [x1, y, z0],
        [x0, y, z0],
      ],
      [0, 1, 0],
      top[b.ground],
      b.ground === "grass" ? [1, 0] : [0, 1],
    );
    quad(
      [
        [x0, 0, z1],
        [x1, 0, z1],
        [x1, y, z1],
        [x0, y, z1],
      ],
      [0, 0, 1],
      side,
    );
    quad(
      [
        [x1, 0, z0],
        [x0, 0, z0],
        [x0, y, z0],
        [x1, y, z0],
      ],
      [0, 0, -1],
      side,
    );
    quad(
      [
        [x1, 0, z1],
        [x1, 0, z0],
        [x1, y, z0],
        [x1, y, z1],
      ],
      [1, 0, 0],
      side,
    );
    quad(
      [
        [x0, 0, z0],
        [x0, 0, z1],
        [x0, y, z1],
        [x0, y, z0],
      ],
      [-1, 0, 0],
      side,
    );
  }
  // Beaches shelve into the sea: from each sand edge facing open water a slope runs out and down to
  // the sea bed, and a rounded fan fills every outer corner, so the shore reads as one soft line rather
  // than the tiles' staircase. The walkable edge is unchanged; the slope starts where the ground stops.
  const wet = tint(ISLAND_PALETTE.wet),
    sandTop = top.sand;
  const vertex = (
    p: readonly [number, number, number],
    n: THREE.Vector3,
    c: THREE.Color,
    g: readonly [number, number],
  ) => {
    positions.push(...p);
    normals.push(n.x, n.y, n.z);
    colors.push(c.r, c.g, c.b);
    grounds.push(...g);
    return positions.length / 3 - 1;
  };
  const slopeNormal = (dx: number, dz: number, y: number) => new THREE.Vector3(dx * y, SHELF, dz * y).normalize();
  /** Two triangles or one, wound to face up and out whatever order the corners come in. */
  const face = (a: number, b: number, c: number) => {
    const p = (k: number) => new THREE.Vector3(positions[k * 3]!, positions[k * 3 + 1]!, positions[k * 3 + 2]!);
    const n = new THREE.Vector3().crossVectors(p(b).sub(p(a)), p(c).sub(p(a)));
    if (n.y >= 0) indices.push(a, b, c);
    else indices.push(a, c, b);
  };
  const sea = (i: number, j: number) => groundAt(island, i, j) === "sea";
  const sides = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ] as const;
  for (let j = 0; j < island.depth; j++)
    for (let i = 0; i < island.width; i++) {
      if (groundAt(island, i, j) !== "sand") continue;
      const y = LEVEL_TOP[levelAt(island, i, j)],
        x0 = island.x0 + i * TILE,
        z0 = island.z0 + j * TILE,
        x1 = x0 + TILE,
        z1 = z0 + TILE;
      for (const [dx, dz] of sides) {
        if (!sea(i + dx, j + dz)) continue;
        const [a, b]: [[number, number], [number, number]] = dx
          ? [
              [dx > 0 ? x1 : x0, z0],
              [dx > 0 ? x1 : x0, z1],
            ]
          : [
              [x0, dz > 0 ? z1 : z0],
              [x1, dz > 0 ? z1 : z0],
            ];
        const n = slopeNormal(dx, dz, y);
        const ta = vertex([a[0], y, a[1]], n, sandTop, [0, 1]),
          tb = vertex([b[0], y, b[1]], n, sandTop, [0, 1]);
        const ba = vertex([a[0] + dx * SHELF, 0, a[1] + dz * SHELF], n, wet, [0, 0]),
          bb = vertex([b[0] + dx * SHELF, 0, b[1] + dz * SHELF], n, wet, [0, 0]);
        face(ta, tb, bb);
        face(ta, bb, ba);
      }
      // An outer corner (sea on both sides) gets a quarter cone around the corner point.
      for (let k = 0; k < 4; k++) {
        const [ax, az] = sides[k]!,
          [bx, bz] = sides[(k + 1) % 4]!;
        if (!sea(i + ax, j + az) || !sea(i + bx, j + bz)) continue;
        const cx = ax > 0 || bx > 0 ? x1 : x0,
          cz = az > 0 || bz > 0 ? z1 : z0,
          start = Math.atan2(az, ax);
        let turn = Math.atan2(bz, bx) - start;
        if (turn > Math.PI) turn -= Math.PI * 2;
        if (turn < -Math.PI) turn += Math.PI * 2;
        const apex = vertex(
          [cx, y, cz],
          new THREE.Vector3(ax + bx, (Math.SQRT2 * SHELF) / y, az + bz).normalize(),
          sandTop,
          [0, 1],
        );
        let previous = -1;
        for (let step = 0; step <= 10; step++) {
          const angle = start + (turn * step) / 10,
            ux = Math.cos(angle),
            uz = Math.sin(angle);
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
  const reach = 14,
    outline = new THREE.Shape([
      new THREE.Vector2(-reach, -reach),
      new THREE.Vector2(reach, -reach),
      new THREE.Vector2(reach, reach),
      new THREE.Vector2(-reach, reach),
    ]);
  const town = { x0: -TOWN.base.hx * K, x1: TOWN.base.hx * K, z0: -TOWN.base.hz * K, z1: TOWN.base.hz * K };
  // Shape space is the XZ plane seen from above with y = -z, so the rotated sheet lands the right way round.
  // Holes must not touch: each river's hole stops a millimetre short of the town's.
  const apart = rivers.map((r) => ({
    ...r,
    z0: Math.abs(r.z0 - town.z1) < 1e-9 ? r.z0 + 0.001 : r.z0,
    z1: Math.abs(r.z1 - town.z0) < 1e-9 ? r.z1 - 0.001 : r.z1,
  }));
  for (const r of [town, ...apart])
    outline.holes.push(
      new THREE.Path([
        new THREE.Vector2(r.x0, -r.z0),
        new THREE.Vector2(r.x0, -r.z1),
        new THREE.Vector2(r.x1, -r.z1),
        new THREE.Vector2(r.x1, -r.z0),
      ]),
    );
  return new THREE.ShapeGeometry(outline).rotateX(-Math.PI / 2).translate(0, WATER_LEVEL, 0);
}

/** The town's trunk: a caramel cone standing on y = 0 (candy_kit.cotton_tree), in world metres. */
function trunkGeometry(): THREE.BufferGeometry {
  const { trunkBottom, trunkTop, trunkHeight } = TOWN.tree;
  return new THREE.CylinderGeometry(trunkTop * K, trunkBottom * K, trunkHeight * K, 32).translate(
    0,
    (trunkHeight * K) / 2,
    0,
  );
}

/** The town's canopy: three or five icosphere puffs over the trunk (candy_kit.cotton_tree). */
function canopyGeometry(puffs: 3 | 5): THREE.BufferGeometry {
  const r = TOWN.tree.canopy,
    crown = TOWN.tree.trunkHeight + r * 0.55;
  const crowns =
    puffs === 3
      ? [
          [0, r * 0.8, 0, 1],
          [-r * 0.65, 0, 0, 0.9],
          [r * 0.65, 0, 0, 0.9],
        ]
      : [
          [0, r * 0.85, 0, 1],
          [-r * 0.8, 0, -r * 0.15, 0.9],
          [r * 0.8, 0, -r * 0.1, 0.92],
          [-r * 0.1, -r * 0.05, r * 0.8, 0.95],
          [r * 0.1, r * 0.05, -r * 0.8, 0.88],
        ];
  // Offsets are in plan axes like candy_kit's point(): y is up. Detail 7 matches Blender's 3 subdivisions (1,280 faces).
  return mergeAll(
    crowns.map(([dx, dy, dz, size]) =>
      new THREE.IcosahedronGeometry(r * size! * K, 7).translate(dx! * K, (crown + dy!) * K, dz! * K),
    ),
  );
}

/** The town's gumdrop: a sphere cut just under its equator, stretched to the gumdrop's radius and height (candy_kit.gumdrop). */
function gumdropGeometry(): THREE.BufferGeometry {
  const { radius, height } = TOWN.gumdrop,
    geometry = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.acos(-0.1)),
    p = geometry.getAttribute("position");
  for (let i = 0; i < p.count; i++)
    p.setXYZ(i, p.getX(i) * radius * K, ((p.getY(i) + 0.1) / 1.1) * height * K, p.getZ(i) * radius * K);
  geometry.computeVertexNormals();
  return geometry;
}
