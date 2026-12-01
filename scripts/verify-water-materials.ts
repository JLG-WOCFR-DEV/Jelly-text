import * as THREE from "three/webgpu";
import { uniform } from "three/tsl";
import { CandyLand } from "../src/graphics/candy-land.ts";
import { TownLand } from "../src/graphics/town-land.ts";
import { Basin } from "../src/graphics/basin.ts";
import { waterBanks, riverMaterial, fountainMaterial } from "../src/graphics/water-material.ts";
import { CANDY } from "../src/physics/candy-layout.ts";
import { TOWN, TOWN_SCALE } from "../src/physics/town-layout.ts";

let assertions = 0;
function assert(ok: unknown, message: string): void {
  assertions++;
  if (!ok) throw new Error(message);
}
function uniforms(root: THREE.Node | null) {
  const visited = new Set<THREE.Node>(),
    result = new Set<{ value: number }>();
  function visit(node: THREE.Node) {
    if (visited.has(node)) return;
    visited.add(node);
    if (node instanceof THREE.UniformNode && typeof node.value === "number") result.add(node);
    for (const child of node.getChildren()) visit(child);
  }
  if (root) visit(root);
  return [...result];
}
const bounds = [
  { x0: 0, x1: 1, z0: 0, z1: 1 },
  { x0: 1, x1: 2, z0: 0, z1: 1 },
];
const banks = waterBanks(bounds);
assert(!banks.some((b) => b.x0 === 1 && b.x1 === 1), "a shared end is not shaded as a bank");
assert(
  banks.reduce((p, b) => p + Math.hypot(b.x1 - b.x0, b.z1 - b.z0), 0) === 6,
  "the union keeps only its exposed perimeter",
);
const townBanks = waterBanks(TOWN.river.segments);
for (const b of townBanks) {
  const x = (b.x0 + b.x1) / 2,
    z = (b.z0 + b.z1) / 2;
  const sides = [
    [x + 1e-6, z],
    [x - 1e-6, z],
    [x, z + 1e-6],
    [x, z - 1e-6],
  ];
  const wet = sides.filter(([px, pz]) =>
    TOWN.river.segments.some((r) => px! > r.x0 && px! < r.x1 && pz! > r.z0 && pz! < r.z1),
  ).length;
  assert(wet > 0 && wet < 4, "each town bank borders dry ground, including the elbows");
}
const time = uniform(0);
const materials = [
  riverMaterial(time, { speed: 0.05, bounds }),
  fountainMaterial(time, { scale: 1.8, x: -0.2, z: -0.24, radius: 0.108 }),
];
for (const m of materials) {
  assert(
    !!m.normalNode && m.normalNode === m.clearcoatNormalNode,
    "water and its clearcoat use the same moving surface normal",
  );
  assert(
    uniforms(m.normalNode).includes(time),
    "the reflected normal actually depends on the supplied simulation clock",
  );
  assert(
    !!m.roughnessNode && !!m.opacityNode && m.ior === 1.333 && !m.depthWrite,
    "water has physical optics, variable roughness and transparent sorting",
  );
  assert(
    !m.positionNode && !m.displacementMap && !m.transmission,
    "river shading adds no geometry displacement or transmission render pass",
  );
  m.dispose();
}

const candy = new CandyLand("unused"),
  town = new TownLand("unused");
town.group.visible = true; // Keep the real shader graph without invoking a DOM asset loader.
const candyWater = candy.group.getObjectByName("candy-river") as THREE.Mesh<
  THREE.PlaneGeometry,
  THREE.MeshPhysicalNodeMaterial
>;
const townWater = town.group.children.filter(
  (n) => n.name === "town-river" || n.name === "town-fountain-water",
) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalNodeMaterial>[];
// Waves are drawn per pixel, so the water needs no fine mesh. The town's reaches are only cut into strips north to
// south, like all still decor, so that they follow the bend of the game's world (plan 020, B2): a few hundred vertices.
const reaches = townWater[0]!.geometry.getAttribute("position").count;
assert(
  candyWater.geometry.getAttribute("position").count === 4 && townWater.length === 2 && reaches > 12 && reaches < 1200,
  `the three town reaches share one draw call, cut into strips for the bend and no finer (${reaches} vertices)`,
);
assert(
  candyWater.position.y === CANDY.river.level && townWater[0]!.position.y === TOWN.river.level,
  "visual normals do not move the physical waterline",
);
assert(town.group.scale.x === TOWN_SCALE, "town wavelengths respect its existing world scale");
const clocks = [candyWater, ...townWater].map((w) => uniforms(w.material.normalNode));
assert(
  clocks.every((c) => c.length === 1),
  "all river and fountain normals have exactly one owned scalar clock",
);
candy.update(8, false);
town.update(8, false, new THREE.Vector3(1, 1, 1));
assert(
  clocks.every((c) => c[0]!.value === 8),
  "every water material advances on simulation time",
);
candy.update(80, true);
town.update(80, true, new THREE.Vector3(1, 1, 1));
assert(
  clocks.every((c) => c[0]!.value === 8),
  "reduced motion freezes the detailed rivers and fountain",
);
candy.update(2, false);
town.update(2, false, new THREE.Vector3(1, 1, 1));
assert(
  clocks.every((c) => c[0]!.value === 2),
  "replay can restore an earlier water phase without accumulating wall time",
);
const positions = townWater.map((w) => w.geometry.getAttribute("position") as THREE.BufferAttribute);
const baseline = positions.map((p) => p.version);
town.update(2, false, new THREE.Vector3(1, 1, 1));
assert(
  positions.every((p, i) => p.version === baseline[i]),
  "paused river shading never uploads vertex buffers",
);

const basin = new Basin();
basin.setActive(true);
const details = uniforms(basin.water.material.normalNode);
assert(details.length === 2, "basin detail has a simulation clock and a reduced-motion weight");
basin.update([], 9, false, "high");
assert(
  details.some((n) => n.value === 9) && details.some((n) => n.value === 1),
  "capillary detail advances alongside the real basin geometry",
);
basin.update([], 20, true, "eco");
assert(
  details.some((n) => n.value === 9) && details.some((n) => n.value === 0),
  "reduced motion removes basin detail without inventing an animated phase",
);
let released = 0;
for (const mesh of [candyWater, ...townWater, basin.water]) mesh.material.addEventListener("dispose", () => released++);
candy.dispose();
town.dispose();
basin.dispose();
candy.dispose();
town.dispose();
basin.dispose();
assert(released === 4, "each new water material is released exactly once by its existing owner");
console.log(`verify-water-materials: ${assertions} assertions passed`);
