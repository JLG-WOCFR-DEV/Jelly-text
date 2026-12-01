/** Offline portrait scene (020 C1). This module is never imported by the game. */
import * as T from "three/webgpu";
import { ITEMS } from "#sim/items.ts";
import { CRITTERS, type Critter } from "#sim/critters.ts";
import { PLANT_IDS, plantOf, plantTint, FLOWERS } from "#sim/plants.ts";
import { hash } from "#sim/clock.ts";
import { loadSalon } from "../graphics/salon.ts";
import { VillageGarden } from "../graphics/village-garden.ts";
import { pralineLeafModel } from "../graphics/praline-leaf.ts";
import { frostLanternModel } from "../graphics/frost-walk.ts";
import furnitureUrl from "../assets/village-items.glb?url";

export const ICON_IDS = [...ITEMS.map((i) => i.id), ...CRITTERS.map((c) => c.id), ...PLANT_IDS, "unassessed"];
const CREAM = "#fff1d5",
  INK = "#49382e",
  MINT = "#7cad83",
  BISCUIT = "#c99759";
const flavours: readonly [string, string][] = [
  ["blackcurrant", "#6d477f"],
  ["blueberry", "#6c82bd"],
  ["peppermint", "#95d9c5"],
  ["lemon", "#edcb42"],
  ["citrus", "#eab149"],
  ["cherry", "#d75461"],
  ["raspberry", "#bd4f76"],
  ["strawberry", "#e9859b"],
  ["mint", "#76c6a5"],
  ["pistachio", "#a6bf79"],
  ["apple", "#91bc65"],
  ["anise", "#b6ca8a"],
  ["caramel", "#c58d4b"],
  ["honey", "#d6ac47"],
  ["candied", "#d9ac66"],
  ["chocolate", "#6f4b3c"],
  ["cocoa", "#876352"],
  ["cola", "#745146"],
  ["licorice", "#51454d"],
  ["cinnamon", "#b98057"],
  ["praline", "#c5a77e"],
  ["burnt", "#6f5c4b"],
  ["nougatine", "#caad7d"],
  ["nougat", "#dfc69d"],
  ["icing", "#eee5e4"],
  ["snow", "#e2e8ed"],
  ["frost", "#b9d9e9"],
  ["violet", "#9b80bf"],
  ["marshmallow", "#f0c6d4"],
  ["dragee", "#d6a4c4"],
  ["syrup", "#c1819b"],
  ["jam", "#985f89"],
  ["dusk", "#da9879"],
  ["royal", "#739bd1"],
  ["spun", "#eaceda"],
  ["sugar", "#e4d7b8"],
  ["grenadine", "#d8768b"],
];
const tint = (id: string) => flavours.find(([flavour]) => id.includes(flavour))?.[1] ?? BISCUIT;
const material = (color: string) => new T.MeshStandardNodeMaterial({ color, roughness: 0.34, metalness: 0.02 });
function mesh(g: T.Group, geo: T.BufferGeometry, color: string, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, material(color));
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
function ball(g: T.Group, color: string, x: number, y: number, z: number, sx: number, sy = sx, sz = sx) {
  const m = mesh(g, new T.SphereGeometry(1, 20, 14), color, x, y, z);
  m.scale.set(sx, sy, sz);
  return m;
}
function box(g: T.Group, color: string, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
  return mesh(g, new T.BoxGeometry(sx, sy, sz), color, x, y, z);
}
function tube(g: T.Group, color: string, points: number[][], r = 0.035) {
  return mesh(
    g,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...(p as [number, number, number])))),
      32,
      r,
      8,
      false,
    ),
    color,
  );
}
function ring(g: T.Group, color: string, x: number, y: number, z: number, r: number, thick = 0.035) {
  return mesh(g, new T.TorusGeometry(r, thick, 8, 40), color, x, y, z);
}
function spiral(g: T.Group, color: string, x: number, y: number, z: number, r: number, turns = 2) {
  tube(
    g,
    color,
    Array.from({ length: 64 }, (_, n) => {
      const a = (n / 63) * Math.PI * 2 * turns,
        k = 0.08 + (0.92 * n) / 63;
      return [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, z];
    }),
    0.035,
  );
}
function eye(g: T.Group, x: number, y: number, z: number) {
  ball(g, CREAM, x, y, z, 0.052);
  ball(g, INK, x + 0.015, y, z + 0.04, 0.022);
}

function fish(c: Critter) {
  const g = new T.Group(),
    id = c.id,
    color = tint(id),
    long = /eel|lamprey/.test(id),
    flat = /flounder|sole|ray/.test(id);
  if (/octopus|squid|jellyfish/.test(id)) {
    ball(g, color, 0, 0.35, 0, 0.38, /squid/.test(id) ? 0.62 : 0.4, 0.3);
    for (let n = 0; n < 8; n++) {
      const x = (n - 3.5) * 0.09;
      tube(
        g,
        color,
        [
          [x, 0.2, 0],
          [x * 1.3, -0.25, 0],
          [x * 1.6, -0.5, 0.15],
          [x * 1.9, -0.4, 0.25],
        ],
        0.045,
      );
    }
    if (!id.includes("jellyfish")) {
      eye(g, -0.16, 0.34, 0.27);
      eye(g, 0.16, 0.34, 0.27);
    }
    return g;
  }
  if (id.includes("seahorse")) {
    tube(
      g,
      color,
      [
        [0.18, 0.45, 0],
        [-0.08, 0.1, 0],
        [0.1, -0.2, 0],
        [0.18, -0.55, 0],
        [-0.1, -0.62, 0],
        [-0.17, -0.45, 0],
      ],
      0.14,
    );
    ball(g, color, 0.14, 0.5, 0, 0.25, 0.2, 0.18);
    tube(
      g,
      color,
      [
        [0.24, 0.5, 0],
        [0.5, 0.45, 0],
      ],
      0.07,
    );
    eye(g, 0.2, 0.55, 0.15);
    return g;
  }
  if (long) {
    tube(
      g,
      color,
      [
        [-0.85, -0.16, 0],
        [-0.45, 0.04, 0],
        [0, -0.1, 0],
        [0.43, 0.12, 0],
        [0.8, 0.1, 0],
      ],
      0.13,
    );
    eye(g, 0.7, 0.16, 0.11);
    return g;
  }
  ball(g, color, 0, 0, 0, 0.65, flat ? 0.12 : 0.35, flat ? 0.43 : 0.23);
  const tail = mesh(g, new T.ConeGeometry(0.32, 0.52, 3), color, -0.74, 0, 0);
  tail.rotation.z = Math.PI / 2;
  tail.rotation.x = Math.PI / 2;
  if (/sunfish/.test(id)) {
    g.children[0]!.scale.set(0.48, 0.58, 0.2);
    g.children[1]!.visible = false;
  }
  if (id.includes("ray")) {
    ball(g, color, -0.1, 0, 0, 0.68, 0.11, 0.65);
    tube(
      g,
      color,
      [
        [-0.3, 0, 0],
        [-0.9, -0.1, 0],
        [-1.3, -0.05, 0],
      ],
      0.035,
    );
  } else {
    const fin = mesh(g, new T.ConeGeometry(0.2, 0.35, 3), color, -0.03, 0.34, 0);
    fin.scale.z = 0.22;
    ball(g, CREAM, 0.2, -0.12, 0.19, 0.2, 0.08, 0.07).rotation.z = -0.5;
    for (let n = 0; n < 2 + (hash(id) % 3); n++)
      ball(
        g,
        new T.Color(color).lerp(new T.Color(CREAM), 0.45).getStyle(),
        -0.3 + n * 0.17,
        0.1,
        0.2,
        0.04,
        0.18,
        0.025,
      );
  }
  if (/shark/.test(id)) {
    const fin = mesh(g, new T.ConeGeometry(0.3, 0.5, 3), color, 0, 0.42, 0);
    fin.scale.z = 0.15;
  }
  if (/swordfish/.test(id))
    tube(
      g,
      color,
      [
        [0.5, 0.08, 0],
        [1.15, 0.1, 0],
      ],
      0.035,
    );
  if (/catfish/.test(id))
    for (const side of [-1, 1])
      tube(
        g,
        CREAM,
        [
          [0.52, -0.03, side * 0.12],
          [0.8, -0.17, side * 0.32],
        ],
        0.018,
      );
  if (id.includes("coelacanth")) for (const side of [-1, 1]) ball(g, color, -0.65, side * 0.2, 0, 0.22, 0.12, 0.1);
  eye(g, 0.43, 0.12, 0.19);
  return g;
}

function bug(c: Critter) {
  const g = new T.Group(),
    id = c.id,
    color = tint(id),
    butterfly = /butterfly|swallowtail|birdwing|moth/.test(id),
    dragon = /dragonfly|damselfly/.test(id);
  const slender = /stick|strider|mantis|longhorn/.test(id),
    round = /ladybird|shieldbug|chafer|beetle/.test(id),
    crawler = /caterpillar|ant/.test(id);
  const length = slender ? 0.55 : 0.36;
  ball(g, color, 0, 0, 0, round ? 0.31 : 0.17, length, 0.18);
  ball(g, INK, 0, length + 0.06, 0.02, 0.14);
  if (crawler) for (let n = 0; n < 4; n++) ball(g, color, 0, -0.12 - n * 0.17, 0, 0.17 - n * 0.014);
  const legs = id.includes("spider") ? 4 : 3;
  for (const side of [-1, 1])
    for (let n = 0; n < legs; n++)
      tube(
        g,
        INK,
        [
          [side * 0.12, 0.2 - n * 0.15, 0],
          [side * (slender ? 0.45 : 0.34), 0.23 - n * 0.2, -0.07],
          [side * 0.46, 0.07 - n * 0.25, -0.03],
        ],
        0.022,
      );
  for (const side of [-1, 1])
    tube(
      g,
      INK,
      [
        [side * 0.07, length + 0.12, 0],
        [side * 0.18, length + 0.38, 0],
      ],
      0.018,
    );
  if (butterfly || dragon || /bee|gnat|fly|cicada/.test(id)) {
    for (const side of [-1, 1])
      for (const upper of [-1, 1]) {
        const wing = ball(
          g,
          butterfly ? color : CREAM,
          side * (dragon ? 0.4 : 0.3),
          upper * 0.19,
          0.025,
          dragon ? 0.46 : 0.29,
          butterfly ? 0.3 : 0.115,
          0.045,
        );
        wing.rotation.z = side * upper * 0.28;
        if (butterfly) ball(g, CREAM, side * 0.36, upper * 0.2, 0.075, 0.09, 0.12, 0.02);
      }
  }
  if (/ladybird|bee|bumblebee|shieldbug/.test(id))
    for (let n = 0; n < 3; n++) {
      if (id.includes("bee")) ball(g, INK, 0, -0.22 + n * 0.17, 0.15, 0.16, 0.035, 0.03);
      else for (const side of [-1, 1]) ball(g, INK, side * 0.13, -0.2 + n * 0.17, 0.17, 0.043);
    }
  if (/cricket|grasshopper|sandhopper/.test(id))
    for (const side of [-1, 1])
      tube(
        g,
        color,
        [
          [side * 0.1, -0.15, 0],
          [side * 0.45, 0.22, 0],
          [side * 0.5, -0.55, 0],
        ],
        0.07,
      );
  if (/stag-beetle|mantis|hermit-crab/.test(id))
    for (const side of [-1, 1])
      tube(
        g,
        color,
        [
          [side * 0.1, 0.4, 0],
          [side * 0.35, 0.7, 0],
          [side * 0.18, 0.8, 0],
        ],
        0.045,
      );
  if (/snail|hermit-crab/.test(id)) {
    ball(g, CREAM, 0, -0.1, 0.06, 0.35);
    spiral(g, BISCUIT, 0, -0.1, 0.4, 0.26);
  }
  if (id.includes("firefly")) ball(g, "#e9d96f", 0, -0.26, 0.12, 0.19);
  if (id.includes("diving-beetle")) ball(g, color, 0, 0, 0.05, 0.24, 0.43, 0.2);
  return g;
}

function shell(c: Critter) {
  const g = new T.Group(),
    id = c.id,
    color = tint(id);
  if (/starfish|coral/.test(id)) {
    const arms = id.includes("starfish") ? 5 : 4;
    for (let n = 0; n < arms; n++) {
      const a = (n * Math.PI * 2) / arms;
      const p = [Math.sin(a) * 0.65, Math.cos(a) * 0.65, 0];
      tube(g, color, [[0, 0, 0], [p[0]! * 0.6, p[1]! * 0.6, 0.04], p], 0.12);
      if (id.includes("coral"))
        tube(
          g,
          color,
          [
            [p[0]! * 0.6, p[1]! * 0.6, 0.04],
            [p[0]! * 0.8 + 0.2, p[1]! * 0.75, 0],
          ],
          0.06,
        );
    }
    return g;
  }
  if (id.includes("razor")) {
    ball(g, color, 0, 0, 0, 0.16, 0.7, 0.15);
    tube(
      g,
      CREAM,
      [
        [0, -0.6, 0.14],
        [0, 0.6, 0.14],
      ],
      0.025,
    );
    return g;
  }
  if (/conch/.test(id)) {
    ball(g, color, 0, 0, 0, 0.35, 0.45, 0.26);
    spiral(g, CREAM, 0, 0, 0.26, 0.34);
    const tip = mesh(g, new T.ConeGeometry(0.26, 0.65, 20), color, 0, 0.48, 0);
    tip.rotation.z = -0.35;
    return g;
  }
  ball(g, color, 0, 0, 0, 0.52, 0.43, 0.18);
  if (id.includes("urchin"))
    for (let n = 0; n < 18; n++) {
      const a = (n * Math.PI * 2) / 18;
      tube(
        g,
        color,
        [
          [Math.sin(a) * 0.4, Math.cos(a) * 0.35, 0],
          [Math.sin(a) * 0.65, Math.cos(a) * 0.58, 0],
        ],
        0.035,
      );
    }
  else if (id.includes("cowrie"))
    tube(
      g,
      INK,
      [
        [0, -0.3, 0.18],
        [0, 0.3, 0.18],
      ],
      0.025,
    );
  else
    for (let n = 0; n < 9; n++) {
      const a = (n / 8 - 0.5) * Math.PI * 0.85;
      tube(
        g,
        CREAM,
        [
          [0, -0.36, 0.1],
          [Math.sin(a) * 0.28, 0.02, 0.19],
          [Math.sin(a) * 0.48, Math.cos(a) * 0.42 - 0.05, 0.09],
        ],
        0.025,
      );
    }
  return g;
}

function fossil(c: Critter) {
  const g = new T.Group(),
    id = c.id,
    color = new T.Color(BISCUIT).lerp(new T.Color("#dfcdae"), (hash(id) % 7) / 20).getStyle();
  ball(g, color, 0, 0, 0, 0.69, 0.58, 0.16);
  const relief = new T.Group();
  g.add(relief);
  relief.position.z = 0.18;
  const face = (points: number[][], ink = CREAM) => {
    const shape = new T.Shape();
    shape.moveTo(points[0]![0]!, points[0]![1]!);
    for (const p of points.slice(1)) shape.lineTo(p[0]!, p[1]!);
    shape.closePath();
    return mesh(
      relief,
      new T.ExtrudeGeometry(shape, {
        depth: 0.025,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.012,
        bevelSegments: 2,
        steps: 1,
      }),
      ink,
    );
  };
  switch (id) {
    case "nougat-ammonite":
    case "nougat-nautilus":
    case "giant-ammonite":
      spiral(relief, CREAM, 0, 0, 0, 0.46, id === "giant-ammonite" ? 3 : 2);
      if (id === "nougat-nautilus")
        for (let n = 0; n < 8; n++) {
          const a = (n * Math.PI) / 4;
          tube(
            relief,
            CREAM,
            [
              [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0],
              [Math.cos(a + 0.15) * 0.46, Math.sin(a + 0.15) * 0.46, 0],
            ],
            0.022,
          );
        }
      break;
    case "nougatine-trilobite":
      // A cephalon and a ribbed, three-lobed oval, rather than a fern's branching stem.
      ball(relief, CREAM, 0, 0.33, 0, 0.29, 0.16, 0.06);
      tube(
        relief,
        CREAM,
        [
          [0, -0.4, 0],
          [0, 0.32, 0],
        ],
        0.055,
      );
      for (let n = 0; n < 9; n++) {
        const y = -0.35 + n * 0.075,
          w = 0.12 + 0.17 * Math.sin(((n + 1) / 10) * Math.PI);
        tube(
          relief,
          CREAM,
          [
            [-w, y + 0.03, 0],
            [-w * 0.8, y - 0.025, 0.02],
            [0, y - 0.045, 0.035],
            [w * 0.8, y - 0.025, 0.02],
            [w, y + 0.03, 0],
          ],
          0.027,
        );
      }
      for (const x of [-0.16, 0.16]) ball(relief, color, x, 0.35, 0.065, 0.035);
      break;
    case "fossil-fern":
      tube(
        relief,
        CREAM,
        [
          [-0.08, -0.45, 0],
          [0, 0.05, 0],
          [0.11, 0.45, 0],
        ],
        0.025,
      );
      for (let n = 0; n < 8; n++)
        for (const side of [-1, 1]) {
          const y = -0.32 + n * 0.09,
            w = 0.23 * (1 - n / 10),
            leaf = ball(relief, CREAM, (side * w) / 2 + n * 0.015, y + 0.035, 0, w / 1.8, 0.042, 0.024);
          leaf.rotation.z = side * 0.48;
        }
      break;
    case "fossil-urchin":
      ring(relief, CREAM, 0, 0, 0, 0.35);
      for (let n = 0; n < 5; n++) {
        const a = (n * Math.PI * 2) / 5;
        for (let k = 1; k < 6; k++) ball(relief, CREAM, Math.sin(a) * k * 0.062, Math.cos(a) * k * 0.062, 0, 0.025);
      }
      break;
    case "fossil-fish":
      tube(
        relief,
        CREAM,
        [
          [-0.4, 0, 0],
          [0.38, 0, 0],
        ],
        0.035,
      );
      ball(relief, CREAM, 0.37, 0.035, 0, 0.14, 0.13, 0.04);
      ball(relief, color, 0.42, 0.07, 0.045, 0.03);
      face([
        [-0.36, 0],
        [-0.55, 0.2],
        [-0.55, -0.2],
      ]);
      for (let n = 0; n < 6; n++)
        for (const side of [-1, 1])
          tube(
            relief,
            CREAM,
            [
              [-0.25 + n * 0.09, 0, 0],
              [-0.2 + n * 0.09, side * 0.2, 0],
              [-0.29 + n * 0.09, side * 0.23, 0],
            ],
            0.022,
          );
      break;
    case "sea-lily":
      tube(
        relief,
        CREAM,
        [
          [0, -0.44, 0],
          [0, 0.12, 0],
        ],
        0.035,
      );
      for (let n = 0; n < 7; n++) {
        const x = (n - 3) * 0.105;
        tube(
          relief,
          CREAM,
          [
            [0, 0.05, 0],
            [x * 0.7, 0.3, 0],
            [x, 0.44 - Math.abs(x) * 0.35, 0],
          ],
          0.028,
        );
      }
      for (let n = 0; n < 5; n++) box(relief, color, 0, -0.35 + n * 0.08, 0.035, 0.055, 0.015, 0.02);
      break;
    case "shark-tooth":
      face([
        [0, 0.45],
        [-0.28, -0.22],
        [-0.19, -0.27],
        [0.19, -0.27],
        [0.28, -0.22],
      ]);
      tube(
        relief,
        CREAM,
        [
          [-0.35, -0.31, 0],
          [0, -0.25, 0.03],
          [0.35, -0.31, 0],
        ],
        0.07,
      );
      break;
    case "footprint":
      ball(relief, CREAM, 0, -0.15, 0, 0.2, 0.23, 0.06);
      for (let n = 0; n < 3; n++) ball(relief, CREAM, (n - 1) * 0.23, 0.2, 0, 0.085, 0.17, 0.06);
      break;
    case "fossil-dragonfly":
      tube(
        relief,
        CREAM,
        [
          [0, -0.44, 0],
          [0, 0.33, 0],
        ],
        0.035,
      );
      ball(relief, CREAM, 0, 0.34, 0, 0.09);
      for (const side of [-1, 1])
        for (const upper of [-1, 1]) {
          const wing = ball(relief, CREAM, side * 0.27, upper * 0.1 + 0.08, 0, 0.29, 0.085, 0.026);
          wing.rotation.z = side * upper * 0.25;
        }
      for (let n = 0; n < 5; n++) box(relief, color, 0, -0.39 + n * 0.07, 0.035, 0.052, 0.018, 0.02);
      break;
    case "giant-tortoise-shell":
      ball(relief, CREAM, 0, 0, 0, 0.35, 0.43, 0.08);
      for (const [x, y] of [
        [0, 0],
        [-0.2, 0.12],
        [0.2, 0.12],
        [0, 0.29],
        [0, -0.28],
      ])
        tube(
          relief,
          color,
          Array.from({ length: 7 }, (_, n) => [
            x! + Math.sin((n * Math.PI) / 3) * 0.12,
            y! + Math.cos((n * Math.PI) / 3) * 0.12,
            0.08,
          ]),
          0.018,
        );
      break;
    case "dinosaur-egg":
      ball(relief, CREAM, 0, 0, 0, 0.28, 0.43, 0.1);
      tube(
        relief,
        color,
        [
          [-0.2, 0.08, 0.08],
          [-0.08, 0.03, 0.105],
          [0, 0.14, 0.105],
          [0.08, 0.04, 0.105],
          [0.21, 0.1, 0.08],
        ],
        0.018,
      );
      break;
    case "amber-gnat": {
      const amber = ball(relief, "#d9a044", 0, 0, 0, 0.45, 0.45, 0.055);
      (amber.material as T.MeshStandardNodeMaterial).roughness = 0.15;
      ball(relief, INK, 0, -0.03, 0.07, 0.065, 0.17, 0.025);
      ball(relief, INK, 0, 0.17, 0.07, 0.07);
      for (const side of [-1, 1]) {
        ball(relief, "#f9db96", side * 0.18, 0.1, 0.07, 0.17, 0.075, 0.018).rotation.z = side * 0.35;
        for (let n = 0; n < 3; n++)
          tube(
            relief,
            INK,
            [
              [side * 0.03, 0.06 - n * 0.08, 0.07],
              [side * 0.2, 0.05 - n * 0.12, 0.07],
              [side * 0.25, -0.03 - n * 0.12, 0.07],
            ],
            0.014,
          );
      }
      tube(
        relief,
        INK,
        [
          [0, 0.21, 0.07],
          [0.05, 0.34, 0.07],
        ],
        0.014,
      );
      break;
    }
    case "raptor-claw":
      face([
        [-0.27, 0.32],
        [-0.1, 0.36],
        [0.14, 0.21],
        [0.2, -0.08],
        [0.08, -0.31],
        [-0.14, -0.43],
        [0.03, -0.16],
        [0.01, 0.08],
        [-0.16, 0.18],
      ]);
      break;
    case "stegosaurus-tail":
      tube(
        relief,
        CREAM,
        [
          [-0.48, -0.1, 0],
          [0, -0.06, 0],
          [0.48, 0.04, 0],
        ],
        0.065,
      );
      for (let n = 0; n < 4; n++) {
        const x = -0.18 + n * 0.17,
          side = n % 2 ? 1 : -1;
        face([
          [x - 0.05, -0.06],
          [x + side * 0.14, side * 0.35],
          [x + 0.08, -0.04],
        ]);
      }
      break;
    case "pterosaur-wing":
      tube(
        relief,
        CREAM,
        [
          [-0.44, -0.2, 0],
          [-0.1, 0.32, 0],
          [0.45, 0.16, 0],
        ],
        0.045,
      );
      for (const end of [
        [0.44, -0.26],
        [0.12, -0.3],
        [-0.15, -0.26],
      ])
        tube(
          relief,
          CREAM,
          [
            [-0.1, 0.32, 0],
            [end[0]!, end[1]!, 0],
          ],
          0.025,
        );
      tube(
        relief,
        CREAM,
        [
          [-0.44, -0.2, 0],
          [-0.15, -0.26, 0],
          [0.12, -0.3, 0],
          [0.44, -0.26, 0],
          [0.45, 0.16, 0],
        ],
        0.02,
      );
      break;
    case "diplodocus-vertebra":
      ring(relief, CREAM, 0, 0, 0, 0.16, 0.07);
      for (const side of [-1, 1])
        tube(
          relief,
          CREAM,
          [
            [side * 0.1, -0.07, 0],
            [side * 0.4, -0.16, 0],
            [side * 0.43, -0.02, 0],
          ],
          0.055,
        );
      tube(
        relief,
        CREAM,
        [
          [0, 0.14, 0],
          [0, 0.43, 0],
        ],
        0.07,
      );
      ball(relief, CREAM, 0, -0.25, 0, 0.2, 0.1, 0.05);
      break;
    case "mammoth-tusk":
      face([
        [-0.42, -0.35],
        [-0.45, -0.17],
        [-0.25, 0.16],
        [0.05, 0.34],
        [0.4, 0.36],
        [0.22, 0.26],
        [-0.06, 0.16],
        [-0.21, -0.06],
        [-0.22, -0.3],
      ]);
      break;
    case "triceratops-skull":
      ball(relief, CREAM, 0, 0.16, 0, 0.35, 0.26, 0.05);
      face([
        [-0.25, 0.15],
        [0.25, 0.15],
        [0.12, -0.35],
        [-0.12, -0.35],
      ]);
      for (const side of [-1, 1]) {
        face([
          [side * 0.12, 0.16],
          [side * 0.28, 0.53],
          [side * 0.25, 0.12],
        ]);
        ball(relief, color, side * 0.14, -0.02, 0.07, 0.045);
      }
      face([
        [-0.06, -0.2],
        [0.05, -0.42],
        [0.09, -0.17],
      ]);
      break;
    case "tyrannosaurus-jaw":
      tube(
        relief,
        CREAM,
        [
          [-0.42, 0.15, 0],
          [-0.3, -0.2, 0],
          [0.25, -0.24, 0],
          [0.47, -0.05, 0],
        ],
        0.09,
      );
      for (let n = 0; n < 6; n++) {
        const x = -0.27 + n * 0.12;
        face([
          [x - 0.03, -0.17],
          [x, 0.08 + (n % 2) * 0.06],
          [x + 0.05, -0.17],
        ]);
      }
      break;
    case "archaeopteryx":
      tube(
        relief,
        CREAM,
        [
          [0.03, -0.2, 0],
          [0, 0.16, 0],
          [0.09, 0.3, 0],
        ],
        0.035,
      );
      ball(relief, CREAM, 0.13, 0.31, 0, 0.1, 0.08, 0.035);
      face([
        [0.2, 0.33],
        [0.34, 0.31],
        [0.21, 0.27],
      ]);
      for (const side of [-1, 1]) {
        tube(
          relief,
          CREAM,
          [
            [0, 0.1, 0],
            [side * 0.28, 0.34, 0],
            [side * 0.48, 0.14, 0],
          ],
          0.03,
        );
        for (let n = 0; n < 5; n++)
          tube(
            relief,
            CREAM,
            [
              [side * (0.19 + n * 0.055), 0.27 - n * 0.03, 0],
              [side * (0.25 + n * 0.05), -0.04 - n * 0.035, 0],
            ],
            0.021,
          );
        tube(
          relief,
          CREAM,
          [
            [0.03, -0.18, 0],
            [side * 0.15, -0.31, 0],
            [side * 0.3, -0.31, 0],
          ],
          0.026,
        );
      }
      tube(
        relief,
        CREAM,
        [
          [0.03, -0.18, 0],
          [-0.15, -0.37, 0],
          [-0.4, -0.42, 0],
        ],
        0.03,
      );
      break;
    default:
      throw new Error(`No fossil portrait for ${id}`);
  }
  return g;
}

function item(id: string): T.Group {
  const g = new T.Group(),
    row = ITEMS.find((i) => i.id === id);
  if (id === "frostlantern") return frostLanternModel();
  if (id === "biscuit-leaf") return pralineLeafModel("river");
  if (id === "leafstamp") {
    mesh(g, new T.CylinderGeometry(0.4, 0.44, 0.16, 24), BISCUIT, 0, -0.35, 0);
    mesh(g, new T.CylinderGeometry(0.14, 0.23, 0.65, 16), BISCUIT);
    const leaf = pralineLeafModel("tree");
    leaf.scale.setScalar(0.65);
    leaf.position.set(0, 0.42, 0);
    leaf.rotation.x = -Math.PI / 2;
    g.add(leaf);
    return g;
  }
  if (id === "rod" || id === "net" || id === "shovel") {
    tube(
      g,
      BISCUIT,
      [
        [0, -0.7, 0],
        [0, 0.5, 0],
      ],
      0.055,
    );
    tube(
      g,
      INK,
      [
        [0, -0.7, 0],
        [0, -0.4, 0],
      ],
      0.07,
    );
    if (id === "net") {
      ring(g, MINT, 0, 0.65, 0, 0.3);
      for (let n = -2; n <= 2; n++) {
        const x = n * 0.09,
          r = Math.sqrt(0.28 * 0.28 - x * x);
        tube(
          g,
          CREAM,
          [
            [x, 0.65 - r, 0],
            [x, 0.65 + r, 0],
          ],
          0.009,
        );
        tube(
          g,
          CREAM,
          [
            [-r, 0.65 + x, 0],
            [r, 0.65 + x, 0],
          ],
          0.009,
        );
      }
    } else if (id === "rod") {
      tube(
        g,
        CREAM,
        [
          [0, 0.5, 0],
          [0.25, 0.7, 0],
          [0.48, 0.5, 0],
          [0.48, -0.3, 0],
        ],
        0.012,
      );
      ball(g, "#e8839c", 0.48, -0.3, 0, 0.09);
    } else {
      ball(g, "#adbcae", 0, 0.55, 0, 0.23, 0.32, 0.07);
      ring(g, INK, 0, -0.65, 0, 0.12);
    }
  } else if (id === "watering-can") {
    ball(g, MINT, 0, -0.1, 0, 0.4, 0.35, 0.3);
    tube(
      g,
      MINT,
      [
        [0.25, -0.1, 0],
        [0.65, 0.3, 0],
      ],
      0.09,
    );
    ball(g, MINT, 0.67, 0.33, 0, 0.16, 0.06, 0.15);
    ring(g, BISCUIT, -0.3, 0.15, 0, 0.3);
  } else if (id === "feather") {
    tube(
      g,
      CREAM,
      [
        [-0.15, -0.6, 0],
        [0.1, 0.55, 0],
      ],
      0.025,
    );
    for (let n = 0; n < 10; n++)
      for (const side of [-1, 1])
        tube(
          g,
          row?.color ?? MINT,
          [
            [-0.1 + n * 0.022, -0.4 + n * 0.09, 0],
            [side * (0.28 - n * 0.017), -0.25 + n * 0.09, 0],
          ],
          0.04,
        );
  } else if (id === "sugar") mesh(g, new T.OctahedronGeometry(0.55), row!.color!);
  else if (id === "berlingot") mesh(g, new T.ConeGeometry(0.55, 0.85, 4), row!.color!);
  else if (id === "dragee") ball(g, row!.color!, 0, 0, 0, 0.4, 0.52, 0.3);
  else if (id === "gum-shard" || id === "unassessed")
    mesh(g, new T.DodecahedronGeometry(0.5, 0), id === "unassessed" ? "#c2a581" : "#d7a6ce");
  else if (id === "cotton")
    for (let n = 0; n < 7; n++) {
      const a = (n * Math.PI * 2) / 7;
      ball(g, "#ecd6e3", Math.cos(a) * 0.27, Math.sin(a) * 0.25, 0, 0.25);
    }
  else if (id === "marshmallow") mesh(g, new T.CylinderGeometry(0.38, 0.38, 0.65, 24), "#f0d5df").rotation.z = 0.35;
  else if (id === "soft-caramel") box(g, "#c9955c", 0, 0, 0, 0.8, 0.5, 0.5);
  else if (id === "lost-lollipop") {
    tube(
      g,
      CREAM,
      [
        [0, -0.8, 0],
        [0, 0.15, 0],
      ],
      0.04,
    );
    ball(g, "#e792ae", 0, 0.25, 0, 0.4, 0.4, 0.14);
    spiral(g, CREAM, 0, 0.25, 0.14, 0.34);
  } else if (id === "licorice-boot") {
    tube(
      g,
      INK,
      [
        [-0.1, 0.45, 0],
        [-0.1, -0.25, 0],
        [0.35, -0.3, 0],
      ],
      0.22,
    );
    ring(g, INK, -0.1, 0.45, 0, 0.2).rotation.x = Math.PI / 2;
  } else if (id === "treasure") {
    box(g, "#b08150", 0, -0.1, 0, 0.75, 0.55, 0.5);
    ball(g, "#d6b258", 0, 0.2, 0, 0.4, 0.15, 0.28);
    box(g, "#e5c975", 0, 0, 0.27, 0.1, 0.17, 0.04);
  } else if (id === "candied-cherry" || id === "marshmallow-peach") {
    ball(g, id === "candied-cherry" ? "#d75461" : "#edb5a3", 0, 0, 0, 0.43);
    tube(
      g,
      MINT,
      [
        [0, 0.35, 0],
        [0.05, 0.7, 0],
        [0.28, 0.73, 0],
      ],
      0.035,
    );
    ball(g, MINT, 0.22, 0.63, 0, 0.19, 0.06, 0.09);
  } else throw new Error(`No portrait model for ${id}`);
  return g;
}

export async function iconModels() {
  const furniture = await loadSalon(furnitureUrl);
  return {
    model(id: string): T.Group {
      const source = furniture.group.getObjectByName(`village_${id}`);
      if (source) {
        const g = source.clone(true) as T.Group;
        g.visible = true;
        g.position.set(0, 0, 0);
        g.userData.shared = true;
        g.updateMatrix();
        return g;
      }
      const p = plantOf(id);
      if (p) {
        const garden = new VillageGarden(FLOWERS.species.map((s) => s.id));
        garden.update(id, () => [{ x: 0, y: 0, z: 0, ...p, tint: plantTint(id), stage: "bloom", watered: false }]);
        garden.group.userData.dispose = () => garden.dispose();
        return garden.group;
      }
      const c = CRITTERS.find((c) => c.id === id);
      return c
        ? c.kind === "fish"
          ? fish(c)
          : c.kind === "bug"
            ? bug(c)
            : c.kind === "shell"
              ? shell(c)
              : fossil(c)
        : item(id);
    },
    release(g: T.Group) {
      g.removeFromParent();
      if (g.userData.shared) return;
      if (g.userData.dispose) {
        g.userData.dispose();
        return;
      }
      const geos = new Set<T.BufferGeometry>(),
        mats = new Set<T.Material>();
      g.traverse((n) => {
        if (n instanceof T.Mesh || n instanceof T.LineSegments) {
          geos.add(n.geometry);
          for (const m of Array.isArray(n.material) ? n.material : [n.material]) mats.add(m);
        }
      });
      for (const geo of geos) geo.dispose();
      for (const mat of mats) mat.dispose();
    },
    dispose: () => furniture.dispose(),
  };
}
