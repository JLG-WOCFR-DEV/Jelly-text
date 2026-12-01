import { createDefaultDocument } from "../src/app/scene.ts";
import {
  LAB_BUDGETS,
  LAB_DOMAIN,
  LAB_DENSITY,
  LAB_CFL_LIMIT,
  PARTICLE_FLOATS,
  labMaterialConstants,
  labMaterialForRecipe,
  labTimeStepForScene,
  quadraticWeights,
  seedLaboratory,
} from "../src/lab/seed.ts";
// These assertions deliberately inspect private CPU validation state in the unchanged implementation.
// The public lazy facade remains covered by every GPU lifecycle test.
import { MpmLaboratory } from "../src/lab/laboratory-core.ts";
import { DEFAULT_GEOMETRY, DEFAULT_MATERIAL } from "../src/app/registry.ts";
import type { SceneObject } from "../src/app/types.ts";

function assert(value: unknown, message: string): void {
  if (!value) throw new Error(message);
}
function rejects(work: () => unknown, message: string): void {
  let threw = false;
  try {
    work();
  } catch {
    threw = true;
  }
  assert(threw, message);
}
function letter(id: string, char: string, x: number): SceneObject {
  return {
    id,
    char,
    position: [x, 0.12, 0],
    flavor: "lime",
    recipeId: "jelly",
    geometry: { ...DEFAULT_GEOMETRY },
    parameters: { ...DEFAULT_MATERIAL },
  };
}

for (const fraction of [0.5, 0.7, 1, 1.1, 1.49]) {
  const w = quadraticWeights(fraction);
  assert(
    w.every((value) => value >= 0) && Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-12,
    "quadratic weights partition unity",
  );
  assert(
    Math.abs(w.reduce((sum, value, index) => sum + value * (index - fraction), 0)) < 1e-12,
    "APIC first moment is zero",
  );
}
for (const profile of ["light", "standard", "extended"] as const)
  for (const material of ["gel", "viscous"] as const) {
    const h = LAB_DOMAIN.size / (LAB_BUDGETS[profile].gridSize - 5);
    const [mu, lambda] = labMaterialConstants(0, 0, material);
    const worst = letter("worst", "O", 0);
    worst.parameters.softness = 0;
    worst.parameters.melt = 0;
    const selected = labTimeStepForScene({ objects: [worst] }, profile, material);
    const cfl = (selected.stepSeconds * Math.sqrt((lambda + 2 * mu) / LAB_DENSITY)) / h;
    assert(cfl < 0.45, "explicit fixed timestep respects the worst-profile nominal acoustic CFL bound");
    assert(
      -lambda * Math.log(0.18) > LAB_DENSITY * 2.55 * 0.18,
      "compression pressure at failure threshold exceeds static drop-height load",
    );
  }
const [stiffMu, stiffLambda] = labMaterialConstants(0, 0, "viscous");
const nominalSpeed = Math.sqrt((stiffLambda + 2 * stiffMu) / LAB_DENSITY);
assert(
  nominalSpeed / 480 / (LAB_DOMAIN.size / (LAB_BUDGETS.light.gridSize - 5)) < 0.45,
  "1/480 is inside the nominal stability bound for the stiffest light material",
);
assert(
  nominalSpeed / 480 / (LAB_DOMAIN.size / (LAB_BUDGETS.standard.gridSize - 5)) > 0.45,
  "1/480 is not silently generalized to the finer Standard grid",
);
const scene = createDefaultDocument();
scene.objects = [letter("o", "O", -0.04), letter("b", "B", 0.04)];
assert(
  labTimeStepForScene(scene, "light").stepSeconds === 1 / 480 &&
    labTimeStepForScene(scene, "standard").stepSeconds === 1 / 960 &&
    labTimeStepForScene(scene, "extended").stepSeconds === 1 / 960,
  "qualified profile ceilings allow 1/480 only on light, with no silent Standard promotion",
);
assert(
  labTimeStepForScene(scene, "standard").nominalCfl * 2 < LAB_CFL_LIMIT,
  "Standard remains at 1/960 despite a passing nominal CFL at the empirically rejected 1/480 step",
);
const mixedClockScene = structuredClone(scene);
mixedClockScene.objects[1].recipeId = "syrup";
mixedClockScene.objects[1].parameters.softness = 0.98;
mixedClockScene.objects[1].parameters.melt = 0.95;
assert(
  labTimeStepForScene(mixedClockScene, "standard").stepSeconds === 1 / 960,
  "one syrup object chooses the safe shared timestep for a mixed scene",
);
assert(
  labTimeStepForScene(scene, "standard", "viscous").stepSeconds === 1 / 960,
  "diagnostic law override participates in timestep selection",
);
const engine = new MpmLaboratory();
const initialClock = labTimeStepForScene(scene, "standard");
Object.assign(engine, {
  document: structuredClone(scene),
  seed: { objectIds: scene.objects.map((object) => object.id) },
});
Object.assign(engine.metrics, { profile: "standard", ...initialClock });
const incompatibleMaterial = structuredClone(mixedClockScene);
incompatibleMaterial.objects[1].recipeId = "custom";
rejects(() => engine.updateAppearance(incompatibleMaterial), "an incompatible live material cannot bypass validation");
assert(
  engine.metrics.stepSeconds === initialClock.stepSeconds &&
    engine.metrics.nominalCfl === initialClock.nominalCfl &&
    JSON.stringify((engine as unknown as { document: unknown }).document) === JSON.stringify(scene),
  "rejected live material change preserves document, fixed timestep and diagnostics",
);
assert(initialClock.nominalCfl <= LAB_CFL_LIMIT, "published CFL is the nominal value of the selected timestep");
engine.dispose();
const seed = seedLaboratory(scene, "light");
const repeated = seedLaboratory(scene, "light");
assert(seed.count > 16 && seed.count <= LAB_BUDGETS.light.maxParticles, "bounded actual particle count");
assert(seed.particles.length === seed.count * PARTICLE_FLOATS, "aligned particle layout");
assert(
  seed.particles.every((value, index) => value === repeated.particles[index]),
  "initial particles are deterministic without random sampling",
);
assert(
  seed.objectCounts.every((count) => count >= 8),
  "every requested object represented",
);
assert(seed.objectIds.join(",") === "o,b", "stable document object IDs");
let volume = 0,
  mass = 0,
  holesEmpty = true;
for (let i = 0; i < seed.count; i++) {
  const o = i * PARTICLE_FLOATS;
  volume += seed.particles[o + 3];
  mass += seed.particles[o + 7];
  for (let axis = 0; axis < 3; axis++)
    assert(
      seed.particles[o + axis] >= LAB_DOMAIN.min[axis] && seed.particles[o + axis] <= LAB_DOMAIN.max[axis],
      "initial positions inside physical domain",
    );
  assert(
    seed.particles[o + 8] === 1 && seed.particles[o + 13] === 1 && seed.particles[o + 18] === 1,
    "initial deformation is identity",
  );
  assert(
    seed.particles[o + 4] === 0 && seed.particles[o + 5] === 0 && seed.particles[o + 6] === 0,
    "initial velocity is zero",
  );
  if (
    seed.particles[o + 35] === 0 &&
    Math.abs(seed.particles[o + 32]) < 0.008 &&
    Math.abs(seed.particles[o + 33]) < 0.012
  )
    holesEmpty = false;
}
assert(holesEmpty, "letter O opening is not seeded with particles");
assert(
  Math.abs(volume / seed.totalVolume - 1) < 1e-6 && Math.abs(mass / seed.totalMass - 1) < 1e-6,
  "mass and rest volume are explicit and consistent",
);
assert(
  seed.totalMass * 16 * seed.atomicScale <= 2 ** 28 + 1,
  "checked momentum bound fits signed integer accumulation",
);
assert(
  (seed.totalVolume / seed.cell ** 3) * seed.surfaceScale <= 2 ** 28 + 1,
  "surface accumulation bound fits signed integer accumulation",
);

const rejected = structuredClone(scene);
rejected.objects = [letter("a", "A", 0.3)];
rejects(() => seedLaboratory(rejected), "out of bounds initial geometry rejected without moving it");
assert(rejected.objects[0].position[0] === 0.3, "rejected input document stays intact");
rejects(() => seedLaboratory({ objects: [] }), "empty laboratory scene refused");
rejects(
  () =>
    seedLaboratory({
      objects: [letter("a", "A", -0.1), letter("b", "B", 0), letter("c", "C", 0.1), letter("d", "D", 0.15)],
    }),
  "more than three objects refused",
);
rejects(() => seedLaboratory({ objects: [letter("a", "A", 0), letter("a", "B", 0.1)] }), "duplicate IDs refused");
rejects(
  () => seedLaboratory({ objects: [{ ...letter("a", "A", 0), recipeId: "bonbon" }] }),
  "unsupported recipe is not silently partially applied",
);
const customScene = structuredClone(scene);
customScene.objects[0].recipeId = "custom";
const untouchedCustom = JSON.stringify(customScene);
rejects(
  () => seedLaboratory(customScene),
  "custom material loses no prior constitutive law through a silent laboratory conversion",
);
assert(JSON.stringify(customScene) === untouchedCustom, "rejected custom scene remains intact");
const mixedScene = structuredClone(scene);
mixedScene.defaults.recipeId = "custom";
mixedScene.objects[1].recipeId = "syrup";
const mixed = seedLaboratory(mixedScene, "light");
assert(
  mixed.objectCounts.every((count) => count >= 8),
  "compatible object recipes are accepted independently of future-object defaults",
);
assert(
  mixedScene.objects.map((object) => labMaterialForRecipe(object.recipeId)).join(",") === "gel,viscous",
  "mixed recipes select a constitutive law per actual object",
);
rejects(
  () => labMaterialForRecipe("custom"),
  "material lookup rejects custom instead of inventing its previous base recipe",
);
rejects(
  () => seedLaboratory({ objects: [{ ...letter("a", "A", 0), parameters: { ...DEFAULT_MATERIAL, softness: NaN } }] }),
  "invalid material refused before allocation",
);

// Independent transfer oracle: old particle-scatter and new cell-gather must deliver the same
// quantized contribution exactly once to every stencil node, even when cell lists reverse order.
type Transfer = { base: number[]; fraction: number[]; mass: number; momentum: number[]; affine: number[][] };
const side = 12,
  fixedScale = 1e7,
  cellSize = 0.004;
const nodeIndex = (q: number[]) => q[0] + side * (q[1] + side * q[2]);
function roundEven(value: number): number {
  const lower = Math.floor(value),
    remainder = value - lower;
  return remainder < 0.5 ? lower : remainder > 0.5 ? lower + 1 : lower % 2 === 0 ? lower : lower + 1;
}
assert([0.5, 1.5, -0.5, -1.5].map(roundEven).join(",") === "0,2,0,-2", "rounding oracle uses WGSL nearest-even ties");
function contribution(transfer: Transfer, delta: number[]): number[] {
  const w = transfer.fraction.map(quadraticWeights);
  const weight = w[0][delta[0]] * w[1][delta[1]] * w[2][delta[2]];
  const displacement = delta.map((value, axis) => (value - transfer.fraction[axis]) * cellSize);
  return [
    ...transfer.momentum.map(
      (value, row) => value + transfer.affine.reduce((sum, column, axis) => sum + column[row] * displacement[axis], 0),
    ),
    transfer.mass,
  ].map((value) => roundEven(value * weight * fixedScale));
}
const referenceParticles: Transfer[] = Array.from({ length: 240 }, (_, id) => ({
  base: [(id % 5) + 1, (Math.floor(id / 5) % 3) + 1, (Math.floor(id / 15) % 2) + 1],
  fraction: [0.5, 0.7503, 1, 1.4999, 1.25].map((_, axis, choices) => choices[(id + axis) % choices.length]).slice(0, 3),
  mass: 0.0008 + (id % 7) * 0.00003,
  momentum: [((id % 3) - 1) * 0.0001, ((id % 5) - 2) * 0.00007, ((id % 7) - 3) * 0.00004],
  affine: [
    [0.0002, -0.0003, 0.0004],
    [0.0005, 0.0001, -0.0004],
    [-0.0002, 0.0003, 0.0006],
  ],
}));
const scattered = new Int32Array(side ** 3 * 4),
  gathered = new Int32Array(scattered.length);
const heads = new Int32Array(side ** 3).fill(-1),
  links = new Int32Array(referenceParticles.length).fill(-1);
const occupied: number[][] = [],
  active = new Map<number, number[]>();
let visits = 0;
for (const [id, transfer] of referenceParticles.entries()) {
  const bin = nodeIndex(transfer.base);
  links[id] = heads[bin];
  heads[bin] = id;
  if (links[id] === -1) occupied.push(transfer.base);
  for (let x = 0; x < 3; x++)
    for (let y = 0; y < 3; y++)
      for (let z = 0; z < 3; z++) {
        const delta = [x, y, z],
          node = transfer.base.map((value, axis) => value + delta[axis]);
        contribution(transfer, delta).forEach((value, axis) => {
          scattered[nodeIndex(node) * 4 + axis] += value;
        });
      }
}
for (const base of occupied)
  for (let x = 0; x < 3; x++)
    for (let y = 0; y < 3; y++)
      for (let z = 0; z < 3; z++) {
        const node = [base[0] + x, base[1] + y, base[2] + z];
        active.set(nodeIndex(node), node);
      }
for (const [index, node] of active)
  for (let x = 0; x < 3; x++)
    for (let y = 0; y < 3; y++)
      for (let z = 0; z < 3; z++) {
        const delta = [x, y, z],
          base = node.map((value, axis) => value - delta[axis]);
        if (base.some((value) => value < 0)) continue;
        let id = heads[nodeIndex(base)],
          traversed = 0;
        while (id !== -1) {
          assert(++traversed <= 1024 && id < referenceParticles.length, "cell chain is acyclic and bounded");
          contribution(referenceParticles[id], delta).forEach((value, axis) => {
            gathered[index * 4 + axis] += value;
          });
          visits++;
          id = links[id];
        }
      }
assert(visits === referenceParticles.length * 27, "gather visits every particle-to-node contribution exactly once");
assert(
  gathered.every((value, index) => value === scattered[index]),
  "gather and atomic scatter give identical per-node fixed-point mass and momentum, including signs and cancellations",
);
for (let axis = 0; axis < 4; axis++) {
  const actual = Array.from(gathered).reduce((sum, value, index) => sum + (index % 4 === axis ? value : 0), 0);
  const expected =
    referenceParticles.reduce((sum, transfer) => sum + (axis === 3 ? transfer.mass : transfer.momentum[axis]), 0) *
    fixedScale;
  assert(
    Math.abs(actual - expected) <= referenceParticles.length * 27 * 0.5 + 1e-6,
    "global mass/momentum differ only within the pre-existing per-contribution rounding budget",
  );
}
console.log(
  `verify-lab: deterministic ${seed.count} particles, conservative MLS weights, exact scatter/gather oracle, numeric budgets and domain validation passed; GPU shader/runtime qualification is separate`,
);
