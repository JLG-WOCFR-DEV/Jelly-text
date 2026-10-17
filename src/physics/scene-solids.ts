import type { SceneDocument } from "../app/types.ts";
import { solidFromPosition, type SolidBody } from "./solids.ts";
import { hasCandy, hasSalon, salonShiftZ } from "../app/floor.ts";
import { bridgeDeckTop, CANDY } from "./candy-layout.ts";

// Matches the wall slabs and inset window in scripts/build-salon.py (metres, Y-up).
export const SALON_WALLS: readonly SolidBody[] = [
  { id: "salon:back", kind: "block", px: .08, py: .215, pz: -.425, hx: .58, hy: .215, hz: .008 },
  { id: "salon:left-lower", kind: "block", px: -.5, py: .085, pz: -.10, hx: .008, hy: .085, hz: .325 },
  { id: "salon:left-upper", kind: "block", px: -.5, py: .407, pz: -.10, hx: .008, hy: .023, hz: .325 },
  { id: "salon:left-back", kind: "block", px: -.5, py: .277, pz: -.374, hx: .008, hy: .107, hz: .051 },
  { id: "salon:left-front", kind: "block", px: -.5, py: .277, pz: .109, hx: .008, hy: .107, hz: .116 },
  { id: "salon:window", kind: "block", px: -.511, py: .277, pz: -.22, hx: .003, hy: .103, hz: .103 },
];

// Static supports match scripts/build-salon.py. They belong to the room, not editable props.
export const SALON_FURNITURE: readonly SolidBody[] = [
  {id:"salon:sofa-base",kind:"block",px:-.03,py:.050,pz:-.29,hx:.215,hy:.024,hz:.084},
  // The back support reaches the wall: no hidden gap behind the sofa can trap a mascot.
  {id:"salon:sofa-back",kind:"block",px:-.03,py:.123,pz:-.376,hx:.215,hy:.073,hz:.041},
  ...[-.226,.166].map((px,i)=>({id:`salon:sofa-arm-${i}`,kind:"block" as const,px,py:.095,pz:-.29,hx:.020,hy:.047,hz:.084})),
  ...[-.125,.065].flatMap((px,i)=>[
    {id:`salon:sofa-seat-${i}`,kind:"block" as const,px,py:.086,pz:-.280,hx:.0915,hy:.015,hz:.0655},
    {id:`salon:sofa-cushion-${i}`,kind:"block" as const,px,py:.139,pz:-.330,hx:.0905,hy:.0455,hz:.022},
  ]),
  ...[-.161,.093].map((px,i)=>({id:`salon:sofa-pillow-${i}`,kind:"block" as const,px,py:.139,pz:-.296,hx:.033,hy:.033,hz:.0115})),
  ...[-.209,.149].flatMap((px,i)=>[-.345,-.235].map((pz,j)=>({id:`salon:sofa-foot-${i}-${j}`,kind:"post" as const,px,py:.016,pz,hx:.006,hy:.016,hz:.006}))),
  {id:"salon:table-top",kind:"post",px:.293,py:.088,pz:-.267,hx:.051,hy:.006,hz:.051},
  ...[[.266,-.285],[.320,-.285],[.293,-.239]].map(([px,pz],i)=>({id:`salon:table-leg-${i}`,kind:"post" as const,px:px!,py:.0435,pz:pz!,hx:.004,hy:.0395,hz:.004})),
  {id:"salon:book-bottom",kind:"block",px:.28,py:.098,pz:-.267,hx:.024,hy:.004,hz:.0165},
  {id:"salon:book-top",kind:"block",px:.279,py:.105,pz:-.267,hx:.0215,hy:.003,hz:.015},
  {id:"salon:cup",kind:"post",px:.318,py:.105,pz:-.251,hx:.009,hy:.009,hz:.009},
  {id:"salon:lamp-base",kind:"post",px:.393,py:.005,pz:-.337,hx:.025,hy:.005,hz:.025},
  {id:"salon:lamp-stem",kind:"post",px:.393,py:.143,pz:-.337,hx:.003,hy:.133,hz:.003},
  // The shade uses its inner cylinder, so its flat upper surface has no invisible overhang.
  {id:"salon:lamp-shade",kind:"post",px:.393,py:.281,pz:-.337,hx:.034,hy:.033,hz:.034},
  {id:"salon:plant-pot",kind:"post",px:-.343,py:.032,pz:-.282,hx:.036,hy:.032,hz:.036},
  {id:"salon:plant-soil",kind:"post",px:-.343,py:.0655,pz:-.282,hx:.038,hy:.001,hz:.038},
];

/** The diorama's supports, from the same layout as the Blender model. The ground (y = 0) is the canal bed. */
export function candySolids(): SolidBody[] {
  const { base, river, bridge, post, posts, tree, trees, gumdrop, gumdrops } = CANDY;
  const bank = (base.hx - river.hx) / 2, furniture = "furniture" as const;
  const solids: SolidBody[] = [-1, 1].map(side => ({ id: `candy:bank-${side < 0 ? "left" : "right"}`, kind: "block" as const, px: side * (river.hx + bank), py: base.top / 2, pz: 0, hx: bank, hy: base.top / 2, hz: base.hz, surface: furniture }));
  // The deck's arch as four ramps rising to the crown, thin enough to swim under.
  const step = bridge.hx / 2;
  for (const side of [-1, 1] as const) for (const k of [0, 1]) {
    const outer = bridge.hx - k * step, inner = outer - step, low = bridgeDeckTop(outer), high = bridgeDeckTop(inner);
    solids.push({ id: `candy:deck-${side < 0 ? "left" : "right"}-${k}`, kind: "ramp", px: side * (outer + inner) / 2, py: (low + high) / 2, pz: 0, hx: step / 2, hy: (high - low) / 2, hz: bridge.hz,
      surface: furniture, thickness: bridge.thickness, ...(side > 0 ? { slope: -1 as const } : {}) });
  }
  // Rails keep walkers on the deck. Their guard starts just above the crown, clear of the broad
  // contact radius of anything wading underneath (5.5 cm for a mascot).
  const railBottom = bridgeDeckTop(0) + .006, railTop = bridgeDeckTop(0) + bridge.railLift;
  for (const z of [-1, 1]) solids.push({ id: `candy:rail-${z < 0 ? "back" : "front"}`, kind: "block", px: 0, py: (railBottom + railTop) / 2, pz: z * Math.abs(posts[0][1]), hx: bridge.hx, hy: (railTop - railBottom) / 2, hz: .004, surface: furniture });
  posts.forEach(([x, z], i) => solids.push({ id: `candy:post-${i}`, kind: "post", px: x, py: base.top + (post.height + post.cap) / 2, pz: z, hx: post.radius + .002, hy: (post.height + post.cap) / 2, hz: post.radius + .002, surface: furniture }));
  trees.forEach(([x, z], i) => solids.push({ id: `candy:trunk-${i}`, kind: "post", px: x, py: base.top + tree.trunkHeight / 2, pz: z, hx: tree.trunkBottom, hy: tree.trunkHeight / 2, hz: tree.trunkBottom, surface: furniture }));
  gumdrops.forEach(([x, z], i) => solids.push({ id: `candy:gumdrop-${i}`, kind: "post", px: x, py: base.top + gumdrop.height / 2, pz: z, hx: gumdrop.radius * .9, hy: gumdrop.height / 2, hz: gumdrop.radius * .9, surface: furniture }));
  return solids;
}

export function sceneSolids(document: Readonly<SceneDocument>): SolidBody[] {
  const props = document.objects.filter(object => object.prop).map(object => solidFromPosition(object.id, object.prop!, object.position, object.geometry.size));
  if (hasCandy(document.floor)) return [...props, ...candySolids()];
  if (!hasSalon(document.floor)) return props;
  const dz = salonShiftZ(document.floor);
  return [
    ...props,
    ...SALON_WALLS.map(solid => ({ ...solid, pz: solid.pz + dz, surface: "wall" as const })),
    ...SALON_FURNITURE.map(solid => ({ ...solid, pz: solid.pz + dz, surface: "furniture" as const })),
  ];
}
