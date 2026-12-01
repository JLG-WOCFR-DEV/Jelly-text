import type { SceneDocument } from "../app/types.ts";
import { solidFromPosition, type SolidBody } from "./solids.ts";
import { hasCandy, hasSalon, hasTown, salonShiftZ } from "../app/floor.ts";
import { bridgeDeckTop, CANDY } from "./candy-layout.ts";
import { TOWN, TOWN_SCALE, townBanks, townDeckTop } from "./town-layout.ts";
import { TOWN_ART } from "./town-art.ts";
import { islandSolids, townIsland } from "#world/island.ts";

type BridgeSpec = { hx: number; hz: number; thickness: number; railLift: number };
/** An arched licorice deck along x (four ramps, open underneath) and its two rails. */
function bridgeSolids(
  prefix: string,
  cx: number,
  cz: number,
  bridge: BridgeSpec,
  railZ: number,
  deckTop: (dx: number) => number,
): SolidBody[] {
  const furniture = "furniture" as const,
    step = bridge.hx / 2,
    solids: SolidBody[] = [];
  for (const side of [-1, 1] as const)
    for (const k of [0, 1]) {
      const outer = bridge.hx - k * step,
        inner = outer - step,
        low = deckTop(outer),
        high = deckTop(inner);
      solids.push({
        id: `${prefix}deck-${side < 0 ? "left" : "right"}-${k}`,
        kind: "ramp",
        px: cx + (side * (outer + inner)) / 2,
        py: (low + high) / 2,
        pz: cz,
        hx: step / 2,
        hy: (high - low) / 2,
        hz: bridge.hz,
        surface: furniture,
        thickness: bridge.thickness,
        ...(side > 0 ? { slope: -1 as const } : {}),
      });
    }
  // The rails' guard starts just above the crown, clear of the broad contact radius of anything
  // wading underneath (5.5 cm for a mascot).
  const railBottom = deckTop(0) + 0.006,
    railTop = deckTop(0) + bridge.railLift;
  for (const z of [-1, 1])
    solids.push({
      id: `${prefix}rail-${z < 0 ? "back" : "front"}`,
      kind: "block",
      px: cx,
      py: (railBottom + railTop) / 2,
      pz: cz + z * railZ,
      hx: bridge.hx,
      hy: (railTop - railBottom) / 2,
      hz: 0.004,
      surface: furniture,
    });
  return solids;
}

// Matches the wall slabs and inset window in scripts/build-salon.py (metres, Y-up).
export const SALON_WALLS: readonly SolidBody[] = [
  { id: "salon:back", kind: "block", px: 0.08, py: 0.215, pz: -0.425, hx: 0.58, hy: 0.215, hz: 0.008 },
  { id: "salon:left-lower", kind: "block", px: -0.5, py: 0.085, pz: -0.1, hx: 0.008, hy: 0.085, hz: 0.325 },
  { id: "salon:left-upper", kind: "block", px: -0.5, py: 0.407, pz: -0.1, hx: 0.008, hy: 0.023, hz: 0.325 },
  { id: "salon:left-back", kind: "block", px: -0.5, py: 0.277, pz: -0.374, hx: 0.008, hy: 0.107, hz: 0.051 },
  { id: "salon:left-front", kind: "block", px: -0.5, py: 0.277, pz: 0.109, hx: 0.008, hy: 0.107, hz: 0.116 },
  { id: "salon:window", kind: "block", px: -0.511, py: 0.277, pz: -0.22, hx: 0.003, hy: 0.103, hz: 0.103 },
];

// Static supports match scripts/build-salon.py. They belong to the room, not editable props.
export const SALON_FURNITURE: readonly SolidBody[] = [
  { id: "salon:sofa-base", kind: "block", px: -0.03, py: 0.05, pz: -0.29, hx: 0.215, hy: 0.024, hz: 0.084 },
  // The back support reaches the wall: no hidden gap behind the sofa can trap a mascot.
  { id: "salon:sofa-back", kind: "block", px: -0.03, py: 0.123, pz: -0.376, hx: 0.215, hy: 0.073, hz: 0.041 },
  ...[-0.226, 0.166].map((px, i) => ({
    id: `salon:sofa-arm-${i}`,
    kind: "block" as const,
    px,
    py: 0.095,
    pz: -0.29,
    hx: 0.02,
    hy: 0.047,
    hz: 0.084,
  })),
  ...[-0.125, 0.065].flatMap((px, i) => [
    { id: `salon:sofa-seat-${i}`, kind: "block" as const, px, py: 0.086, pz: -0.28, hx: 0.0915, hy: 0.015, hz: 0.0655 },
    {
      id: `salon:sofa-cushion-${i}`,
      kind: "block" as const,
      px,
      py: 0.139,
      pz: -0.33,
      hx: 0.0905,
      hy: 0.0455,
      hz: 0.022,
    },
  ]),
  ...[-0.161, 0.093].map((px, i) => ({
    id: `salon:sofa-pillow-${i}`,
    kind: "block" as const,
    px,
    py: 0.139,
    pz: -0.296,
    hx: 0.033,
    hy: 0.033,
    hz: 0.0115,
  })),
  ...[-0.209, 0.149].flatMap((px, i) =>
    [-0.345, -0.235].map((pz, j) => ({
      id: `salon:sofa-foot-${i}-${j}`,
      kind: "post" as const,
      px,
      py: 0.016,
      pz,
      hx: 0.006,
      hy: 0.016,
      hz: 0.006,
    })),
  ),
  { id: "salon:table-top", kind: "post", px: 0.293, py: 0.088, pz: -0.267, hx: 0.051, hy: 0.006, hz: 0.051 },
  ...[
    [0.266, -0.285],
    [0.32, -0.285],
    [0.293, -0.239],
  ].map(([px, pz], i) => ({
    id: `salon:table-leg-${i}`,
    kind: "post" as const,
    px: px!,
    py: 0.0435,
    pz: pz!,
    hx: 0.004,
    hy: 0.0395,
    hz: 0.004,
  })),
  { id: "salon:book-bottom", kind: "block", px: 0.28, py: 0.098, pz: -0.267, hx: 0.024, hy: 0.004, hz: 0.0165 },
  { id: "salon:book-top", kind: "block", px: 0.279, py: 0.105, pz: -0.267, hx: 0.0215, hy: 0.003, hz: 0.015 },
  { id: "salon:cup", kind: "post", px: 0.318, py: 0.105, pz: -0.251, hx: 0.009, hy: 0.009, hz: 0.009 },
  { id: "salon:lamp-base", kind: "post", px: 0.393, py: 0.005, pz: -0.337, hx: 0.025, hy: 0.005, hz: 0.025 },
  { id: "salon:lamp-stem", kind: "post", px: 0.393, py: 0.143, pz: -0.337, hx: 0.003, hy: 0.133, hz: 0.003 },
  // The shade uses its inner cylinder, so its flat upper surface has no invisible overhang.
  { id: "salon:lamp-shade", kind: "post", px: 0.393, py: 0.281, pz: -0.337, hx: 0.034, hy: 0.033, hz: 0.034 },
  { id: "salon:plant-pot", kind: "post", px: -0.343, py: 0.032, pz: -0.282, hx: 0.036, hy: 0.032, hz: 0.036 },
  { id: "salon:plant-soil", kind: "post", px: -0.343, py: 0.0655, pz: -0.282, hx: 0.038, hy: 0.001, hz: 0.038 },
];

/** The diorama's supports, from the same layout as the Blender model. The ground (y = 0) is the canal bed. */
export function candySolids(): SolidBody[] {
  const { base, river, bridge, post, posts, tree, trees, gumdrop, gumdrops } = CANDY;
  const bank = (base.hx - river.hx) / 2,
    furniture = "furniture" as const;
  const solids: SolidBody[] = [-1, 1].map((side) => ({
    id: `candy:bank-${side < 0 ? "left" : "right"}`,
    kind: "block" as const,
    px: side * (river.hx + bank),
    py: base.top / 2,
    pz: 0,
    hx: bank,
    hy: base.top / 2,
    hz: base.hz,
    surface: furniture,
  }));
  solids.push(...bridgeSolids("candy:", 0, 0, bridge, Math.abs(posts[0][1]), bridgeDeckTop));
  posts.forEach(([x, z], i) =>
    solids.push({
      id: `candy:post-${i}`,
      kind: "post",
      px: x,
      py: base.top + (post.height + post.cap) / 2,
      pz: z,
      hx: post.radius + 0.002,
      hy: (post.height + post.cap) / 2,
      hz: post.radius + 0.002,
      surface: furniture,
    }),
  );
  trees.forEach(([x, z], i) =>
    solids.push({
      id: `candy:trunk-${i}`,
      kind: "post",
      px: x,
      py: base.top + tree.trunkHeight / 2,
      pz: z,
      hx: tree.trunkBottom,
      hy: tree.trunkHeight / 2,
      hz: tree.trunkBottom,
      surface: furniture,
    }),
  );
  gumdrops.forEach(([x, z], i) =>
    solids.push({
      id: `candy:gumdrop-${i}`,
      kind: "post",
      px: x,
      py: base.top + gumdrop.height / 2,
      pz: z,
      hx: gumdrop.radius * 0.9,
      hy: gumdrop.height / 2,
      hz: gumdrop.radius * 0.9,
      surface: furniture,
    }),
  );
  return solids;
}

/** The mini-town's playable supports: the plan's, at the town's scale. */
export function townSolids(): SolidBody[] {
  const k = TOWN_SCALE;
  return townPlanSolids().map((solid) => ({
    ...solid,
    px: solid.px * k,
    py: solid.py * k,
    pz: solid.pz * k,
    hx: solid.hx * k,
    hy: solid.hy * k,
    hz: solid.hz * k,
    ...(solid.thickness !== undefined ? { thickness: solid.thickness * k } : {}),
  }));
}

/** The mini-town's supports in plan units, from the same layout as its Blender model. */
export function townPlanSolids(): SolidBody[] {
  const {
    base,
    bridge,
    bridges,
    buildings,
    fountain,
    roofRise,
    tree,
    trees,
    gumdrop,
    gumdrops,
    benches,
    bench,
    posts,
    fences,
    lamps,
    roofDecor,
  } = TOWN;
  const furniture = "furniture" as const,
    top = base.top;
  const solids: SolidBody[] = townBanks().map((r, i) => ({
    id: `town:bank-${i}`,
    kind: "block" as const,
    px: (r.x0 + r.x1) / 2,
    py: top / 2,
    pz: (r.z0 + r.z1) / 2,
    hx: (r.x1 - r.x0) / 2,
    hy: top / 2,
    hz: (r.z1 - r.z0) / 2,
    surface: furniture,
  }));
  bridges.forEach(({ x, z }, i) => {
    solids.push(...bridgeSolids(`town:bridge-${i}:`, x, z, bridge, bridge.hz + 0.006, townDeckTop));
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        solids.push({
          id: `town:bridge-${i}:post-${sx}${sz}`,
          kind: "post",
          px: x + sx * (bridge.hx + bridge.postInset),
          py: top + (bridge.postHeight + bridge.postCap) / 2,
          pz: z + sz * (bridge.hz + 0.006),
          hx: bridge.postRadius + 0.002,
          hy: (bridge.postHeight + bridge.postCap) / 2,
          hz: bridge.postRadius + 0.002,
          surface: furniture,
        });
  });
  for (const b of buildings) {
    if (b.kind === "hall") {
      // An open market hall: four columns and a roof high enough to walk under.
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          solids.push({
            id: `town:${b.id}-column-${sx}${sz}`,
            kind: "post",
            px: b.x + sx * (b.w / 2 - 0.01),
            py: top + b.h / 2,
            pz: b.z + sz * (b.d / 2 - 0.01),
            hx: 0.008,
            hy: b.h / 2,
            hz: 0.008,
            surface: furniture,
          });
      solids.push({
        id: `town:${b.id}-roof`,
        kind: "block",
        px: b.x,
        py: top + b.h + 0.008,
        pz: b.z,
        hx: b.w / 2 + 0.01,
        hy: 0.008,
        hz: b.d / 2 + 0.01,
        surface: furniture,
      });
      continue;
    }
    // Walls are plain blocks: at the town's scale they stand three mascots tall, so a sticky jelly climbs
    // them (like the clock tower) and walks on over the roof.
    solids.push({
      id: `town:${b.id}`,
      kind: "block",
      px: b.x,
      py: top + b.h / 2,
      pz: b.z,
      hx: b.w / 2,
      hy: b.h / 2,
      hz: b.d / 2,
    });
    if (b.kind === "tower") {
      // Concentric posts approximate the existing hemisphere with <= 1 mm steps.
      // Subtract the support solver's existing 1 mm radial tolerance.
      // Plain surfaces retain the tower's climbing behaviour, unlike furniture.
      const radius = b.w * roofDecor.dome.radiusRatio,
        bottom = top + b.h + roofDecor.dome.base;
      const slices = Math.ceil(radius / 0.001);
      for (let i = 0; i < slices; i++) {
        const y = (radius * (i + 1)) / slices,
          r = Math.sqrt(Math.max(0, radius * radius - ((radius * i) / slices) ** 2)) - 0.001;
        solids.push({
          id: `town:${b.id}-dome-${i}`,
          kind: "post",
          px: b.x,
          py: (top + b.h + bottom + y) / 2,
          pz: b.z,
          hx: r,
          hy: (bottom + y - top - b.h) / 2,
          hz: r,
        });
      }
      continue;
    }
    // A gabled roof: two ramps rising from the eaves to the ridge, which one can walk along.
    const eaves = top + b.h,
      quarter = b.w / 4;
    for (const side of [-1, 1] as const)
      solids.push({
        id: `town:${b.id}-roof-${side < 0 ? "left" : "right"}`,
        kind: "ramp",
        px: b.x + side * quarter,
        py: eaves + roofRise / 2,
        pz: b.z,
        hx: quarter,
        hy: roofRise / 2,
        hz: b.d / 2,
        surface: furniture,
        ...(side > 0 ? { slope: -1 as const } : {}),
      });
  }
  // Shop ornaments use the same cylinders and bases as the authored roof decorations.
  const ornament = (id: string, x: number, z: number, bottom: number, radius: number, height: number) =>
    solids.push({
      id,
      kind: "post",
      px: x,
      py: bottom + height / 2,
      pz: z,
      hx: radius,
      hy: height / 2,
      hz: radius,
      surface: furniture,
    });
  for (const b of buildings) {
    const ridge = top + b.h + roofRise;
    if (b.kind === "patisserie") {
      const { radius: r, height: h } = roofDecor.cake;
      ornament("town:patisserie-cake-base", b.x, b.z, ridge, r, h * 0.58);
      ornament("town:patisserie-cake-icing", b.x, b.z, ridge + h * 0.5, r * 1.03, h * 0.16);
      ornament("town:patisserie-cake-tier", b.x, b.z, ridge + h * 0.63, r * 0.72, h * 0.3);
    }
    if (b.kind === "tea") {
      const c = roofDecor.tea;
      ornament("town:tea-saucer", b.x, b.z, ridge, c.saucerRadius, c.saucerHeight);
      ornament("town:tea-cup", b.x, b.z, ridge + c.cupBottom, c.cupRadius, c.cupHeight);
      ornament("town:tea-surface", b.x, b.z, ridge + c.teaBottom, c.teaRadius, c.teaHeight);
    }
  }
  // The fountain: a ring of rim stones, white pedestal and the yellow gummy bear.
  // Overlapping stones: a closed ring, so the hop probe always meets the rim, wherever one walks in.
  const rimRadius = fountain.radius - fountain.rimThickness / 2,
    stones = Math.ceil((2 * Math.PI * rimRadius) / (fountain.rimThickness * 1.2));
  for (let i = 0; i < stones; i++) {
    const a = (i / stones) * Math.PI * 2;
    solids.push({
      id: `town:fountain-rim-${i}`,
      kind: "post",
      px: fountain.x + Math.cos(a) * rimRadius,
      py: top + fountain.rim / 2,
      pz: fountain.z + Math.sin(a) * rimRadius,
      hx: fountain.rimThickness * 0.9,
      hy: fountain.rim / 2,
      hz: fountain.rimThickness * 0.9,
      surface: furniture,
    });
  }
  const art = TOWN_ART.fountain,
    pedestalTop = top + art.pedestalHeight,
    statue = art.bearHeight;
  solids.push({
    id: "town:fountain-pedestal",
    kind: "post",
    px: fountain.x,
    py: top + art.pedestalHeight / 2,
    pz: fountain.z,
    hx: art.columnRadius,
    hy: art.pedestalHeight / 2,
    hz: art.columnRadius,
    surface: furniture,
  });
  solids.push({
    id: "town:fountain-foot",
    kind: "post",
    px: fountain.x,
    py: top + 0.004,
    pz: fountain.z,
    hx: art.footRadius,
    hy: 0.004,
    hz: art.footRadius,
    surface: furniture,
  });
  solids.push({
    id: "town:fountain-plate",
    kind: "post",
    px: fountain.x,
    py: pedestalTop - art.plateThickness / 2,
    pz: fountain.z,
    hx: art.plateRadius,
    hy: art.plateThickness / 2,
    hz: art.plateRadius,
    surface: furniture,
  });
  solids.push({
    id: "town:fountain-statue",
    kind: "post",
    px: fountain.x,
    py: pedestalTop + statue / 2,
    pz: fountain.z,
    hx: art.bearHalfWidth,
    hy: statue / 2,
    hz: 0.029,
    surface: furniture,
  });
  trees.forEach(([x, z], i) =>
    solids.push({
      id: `town:trunk-${i}`,
      kind: "post",
      px: x,
      py: top + tree.trunkHeight / 2,
      pz: z,
      hx: tree.trunkBottom,
      hy: tree.trunkHeight / 2,
      hz: tree.trunkBottom,
      surface: furniture,
    }),
  );
  gumdrops.forEach(([x, z], i) =>
    solids.push({
      id: `town:gumdrop-${i}`,
      kind: "post",
      px: x,
      py: top + gumdrop.height / 2,
      pz: z,
      hx: gumdrop.radius * 0.9,
      hy: gumdrop.height / 2,
      hz: gumdrop.radius * 0.9,
      surface: furniture,
    }),
  );
  benches.forEach(([x, z, turned], i) =>
    solids.push({
      id: `town:bench-${i}`,
      kind: "block",
      px: x,
      py: top + bench.seat / 2,
      pz: z,
      hx: (turned ? bench.d : bench.w) / 2,
      hy: bench.seat / 2,
      hz: (turned ? bench.w : bench.d) / 2,
      surface: furniture,
    }),
  );
  posts.forEach(([x, z], i) => {
    const h = TOWN_ART.garland.postIndices.includes(i) ? TOWN_ART.garland.height : 0.05;
    solids.push({
      id: `town:post-${i}`,
      kind: "post",
      px: x,
      py: top + h / 2,
      pz: z,
      hx: 0.008,
      hy: h / 2,
      hz: 0.008,
      surface: furniture,
    });
  });
  TOWN_ART.garland.posts.forEach(([x, z], i) => {
    if (posts.some((p) => p[0] === x && p[1] === z)) return;
    const h = TOWN_ART.garland.height;
    solids.push({
      id: `town:garland-post-${i}`,
      kind: "post",
      px: x!,
      py: top + h / 2,
      pz: z!,
      hx: 0.008,
      hy: h / 2,
      hz: 0.008,
      surface: furniture,
    });
  });
  fences.forEach((f, i) => {
    const left = f.gateX - f.gap / 2,
      right = f.gateX + f.gap / 2;
    const spans = [
      [f.x0, f.z0, f.x1, f.z0],
      [f.x0, f.z0, f.x0, f.z1],
      [f.x1, f.z0, f.x1, f.z1],
      [f.x0, f.z1, left, f.z1],
      [right, f.z1, f.x1, f.z1],
    ] as const;
    spans.forEach(([x0, z0, x1, z1], j) =>
      solids.push({
        id: `town:fence-${i}-${j}`,
        kind: "block",
        px: (x0 + x1) / 2,
        py: top + f.height / 2,
        pz: (z0 + z1) / 2,
        hx: Math.max(f.thickness, Math.abs(x1 - x0)) / 2,
        hy: f.height / 2,
        hz: Math.max(f.thickness, Math.abs(z1 - z0)) / 2,
        surface: furniture,
      }),
    );
  });
  lamps.forEach((l, i) => {
    solids.push({
      id: `town:lamp-${i}-foot`,
      kind: "post",
      px: l.x,
      py: top + l.footHeight / 2,
      pz: l.z,
      hx: l.footRadius,
      hy: l.footHeight / 2,
      hz: l.footRadius,
      surface: furniture,
    });
    solids.push({
      id: `town:lamp-${i}-pole`,
      kind: "post",
      px: l.x,
      py: top + (l.height + l.footHeight) / 2,
      pz: l.z,
      hx: l.radius,
      hy: (l.height - l.footHeight) / 2,
      hz: l.radius,
      surface: furniture,
    });
    solids.push({
      id: `town:lamp-${i}-globe`,
      kind: "block",
      px: l.x,
      py: top + l.height + l.globe,
      pz: l.z,
      hx: TOWN_ART.lollipop.radius,
      hy: TOWN_ART.lollipop.radius,
      hz: TOWN_ART.lollipop.depth / 2,
      surface: furniture,
    });
  });
  return solids;
}

export function sceneSolids(document: Readonly<SceneDocument>): SolidBody[] {
  const props = document.objects
    .filter((object) => object.prop)
    .map((object) => solidFromPosition(object.id, object.prop!, object.position, object.geometry.size));
  if (hasCandy(document.floor)) return [...props, ...candySolids()];
  if (hasTown(document.floor)) return [...props, ...townSolids(), ...islandSolids(townIsland())];
  if (!hasSalon(document.floor)) return props;
  const dz = salonShiftZ(document.floor);
  return [
    ...props,
    ...SALON_WALLS.map((solid) => ({ ...solid, pz: solid.pz + dz, surface: "wall" as const })),
    ...SALON_FURNITURE.map((solid) => ({ ...solid, pz: solid.pz + dz, surface: "furniture" as const })),
  ];
}
