import { LETTER, OPTICAL } from "../constants.ts";
import { JELLY_FLAVORS, attenuationRgb } from "../flavors.ts";
import { glyphSdfUnit } from "../sdf/field.ts";
import { getGlyph } from "../sdf/glyphs.ts";
import type { SceneDocument } from "../app/types.ts";

export type LabProfile = "light" | "standard" | "extended";
export type LabMaterial = "gel" | "viscous";
export const LAB_BUDGETS = {
  light: { maxParticles: 16_000, gridSize: 64, maxVertices: 180_000 },
  standard: { maxParticles: 32_000, gridSize: 96, maxVertices: 360_000 },
  extended: { maxParticles: 64_000, gridSize: 128, maxVertices: 600_000 },
} as const;
export const LAB_DOMAIN = { min: [-0.21, 0, -0.21], max: [0.21, 0.42, 0.21], size: 0.42 } as const;
export const PARTICLE_FLOATS = 44; // eleven aligned vec4s; x/volume, v/mass, F[3], C[3], rest/object, color, attenuation
export const LAB_CFL_LIMIT = 0.45;
export const LAB_STEP_CANDIDATES = [1 / 480, 1 / 960] as const;
/** Empirical profile ceilings override a merely nominal CFL: Standard gel failed at 1/480 on contact. */
export const LAB_PROFILE_STEP_CAP: Readonly<Record<LabProfile, number>> = Object.freeze({
  light: 1 / 480,
  standard: 1 / 960,
  extended: 1 / 960,
});
export const LAB_DENSITY = 1050;
export function labMaterialForRecipe(recipe: SceneDocument["objects"][number]["recipeId"]): LabMaterial {
  if (recipe === "jelly") return "gel";
  if (recipe === "syrup") return "viscous";
  throw new Error(
    `La recette ${recipe} n'est pas compatible avec le laboratoire. Appliquez Gelée ou Sirop aux objets avant de le lancer.`,
  );
}
export function labMaterialConstants(
  softness: number,
  melt: number,
  material: LabMaterial,
): [number, number, number, number] {
  if (![softness, melt].every((value) => Number.isFinite(value) && value >= 0 && value <= 1))
    throw new Error("Paramètres de matière volumétrique invalides.");
  const mu = 8 + 30 * (1 - softness);
  // Shear remains soft while bulk compression supports gravitational/contact pressure.
  return [
    mu,
    material === "gel" ? 900 : 1000 + 1000 * (1 - melt),
    0.025 + 0.08 * (1 - melt),
    material === "viscous" ? 1 : 0,
  ];
}
/** Select once during prepare from the actual per-object laws, never from future-object defaults. */
export function labTimeStepForScene(
  document: Pick<SceneDocument, "objects">,
  profile: LabProfile,
  override?: LabMaterial,
): { stepSeconds: number; nominalCfl: number } {
  if (!(profile in LAB_BUDGETS) || !document.objects.length)
    throw new Error("Scène ou profil de laboratoire invalide.");
  if (override !== undefined && override !== "gel" && override !== "viscous")
    throw new Error("Matière volumétrique inconnue.");
  const cell = LAB_DOMAIN.size / (LAB_BUDGETS[profile].gridSize - 5);
  let waveSpeed = 0;
  for (const object of document.objects) {
    const law = labMaterialForRecipe(object.recipeId);
    const [mu, lambda] = labMaterialConstants(object.parameters.softness, object.parameters.melt, override ?? law);
    waveSpeed = Math.max(waveSpeed, Math.sqrt((lambda + 2 * mu) / LAB_DENSITY));
  }
  const stepSeconds = LAB_STEP_CANDIDATES.find(
    (step) => step <= LAB_PROFILE_STEP_CAP[profile] && (step * waveSpeed) / cell <= LAB_CFL_LIMIT,
  );
  if (stepSeconds === undefined)
    throw new Error("La scène dépasse la borne nominale des pas de simulation disponibles.");
  return { stepSeconds, nominalCfl: (stepSeconds * waveSpeed) / cell };
}
export interface SeededLab {
  particles: Float32Array;
  count: number;
  spacing: number;
  cell: number;
  gridSize: number;
  totalVolume: number;
  totalMass: number;
  atomicScale: number;
  surfaceScale: number;
  objectIds: string[];
  objectCounts: number[];
  initialBounds: { min: [number, number, number]; max: [number, number, number] }[];
}

function linearChannel(value: number): number {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function flavorOptics(name: SceneDocument["objects"][number]["flavor"]): {
  color: number[];
  attenuation: number[];
} {
  const flavor = JELLY_FLAVORS[name];
  if (!flavor) throw new Error("Couleur inconnue dans le laboratoire.");
  const hex = parseInt(flavor.surface.slice(1), 16);
  return {
    color: [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((value) => linearChannel(value / 255)),
    attenuation: attenuationRgb(flavor.absorption, OPTICAL.attenuationDistance),
  };
}

/** No GPU resources are touched. Initial placements are validated, never silently moved into bounds. */
export function seedLaboratory(document: Pick<SceneDocument, "objects">, profile: LabProfile = "standard"): SeededLab {
  if (!(profile in LAB_BUDGETS)) throw new Error("Profil de laboratoire inconnu.");
  if (document.objects.length < 1 || document.objects.length > 3)
    throw new Error("Le laboratoire accepte de un à trois objets.");
  if (new Set(document.objects.map((object) => object.id)).size !== document.objects.length)
    throw new Error("Identifiants d'objets dupliqués.");
  const budget = LAB_BUDGETS[profile];
  const cell = LAB_DOMAIN.size / (budget.gridSize - 5); // two ghost nodes outside every domain face
  let spacing = cell * 0.45;
  const definitions = document.objects.map((object) => {
    if (
      !object.id ||
      object.position.length !== 3 ||
      !object.position.every(Number.isFinite) ||
      ![object.geometry.size, object.geometry.thickness, object.geometry.roundness].every(
        (n) => Number.isFinite(n) && n > 0,
      )
    ) {
      throw new Error("Géométrie ou position de laboratoire invalide.");
    }
    if (
      ![object.parameters.softness, object.parameters.melt].every(
        (value) => Number.isFinite(value) && value >= 0 && value <= 1,
      )
    ) {
      throw new Error("Paramètres de matière volumétrique invalides.");
    }
    labMaterialForRecipe(object.recipeId);
    const glyph = getGlyph(object.char);
    const scale = LETTER.height * object.geometry.size;
    const half =
      glyph.kind === "blob"
        ? [0.41 * scale, 0.41 * scale, 0.41 * scale]
        : [
            (glyph.width / 2 + 0.2) * scale,
            0.7 * scale,
            (LETTER.thick * 0.5 * object.geometry.thickness + LETTER.round * object.geometry.roundness) *
              object.geometry.size,
          ];
    return { object, glyph, scale, half, optics: flavorOptics(object.flavor) };
  });

  let points: { index: number; local: [number, number, number] }[] = [];
  for (let attempt = 0; attempt < 24; attempt += 1) {
    points = [];
    let overBudget = false;
    for (const [index, definition] of definitions.entries()) {
      const { object, glyph, scale, half } = definition;
      const counts = half.map((extent) => Math.ceil((extent * 2) / spacing));
      if (counts.some((count) => count > 1024))
        throw new Error("Géométrie trop grande pour le domaine du laboratoire.");
      sample: for (let x = 0; x < counts[0]; x += 1)
        for (let y = 0; y < counts[1]; y += 1)
          for (let z = 0; z < counts[2]; z += 1) {
            const local: [number, number, number] = [
              (x - (counts[0] - 1) / 2) * spacing,
              (y - (counts[1] - 1) / 2) * spacing,
              (z - (counts[2] - 1) / 2) * spacing,
            ];
            if (
              glyphSdfUnit(
                local[0] / scale,
                local[1] / scale,
                local[2] / scale,
                glyph,
                object.geometry.thickness,
                object.geometry.roundness,
              ) >= 0
            )
              continue;
            if (
              local.some(
                (value, axis) =>
                  value + object.position[axis] < LAB_DOMAIN.min[axis] ||
                  value + object.position[axis] > LAB_DOMAIN.max[axis],
              )
            ) {
              throw new Error(
                `L'objet ${object.id} dépasse le domaine 0,42 × 0,42 × 0,42 m. Repositionnez-le avant de lancer le laboratoire.`,
              );
            }
            points.push({ index, local });
            if (points.length > budget.maxParticles) {
              overBudget = true;
              break sample;
            }
          }
      if (overBudget) break;
    }
    if (!overBudget) break;
    spacing *= 1.12;
  }
  if (!points.length || points.length > budget.maxParticles)
    throw new Error("Échantillonnage impossible dans le budget du laboratoire.");
  const objectCounts = definitions.map(() => 0);
  const initialBounds = definitions.map(() => ({
    min: [Infinity, Infinity, Infinity] as [number, number, number],
    max: [-Infinity, -Infinity, -Infinity] as [number, number, number],
  }));
  const particles = new Float32Array(points.length * PARTICLE_FLOATS);
  const volume = spacing ** 3;
  const density = LAB_DENSITY;
  for (const [particleIndex, point] of points.entries()) {
    const { object, optics } = definitions[point.index];
    const offset = particleIndex * PARTICLE_FLOATS;
    const world = point.local.map((value, axis) => value + object.position[axis]);
    particles.set([...world, volume], offset);
    particles[offset + 7] = volume * density;
    particles[offset + 8] = particles[offset + 13] = particles[offset + 18] = 1; // identity F, C initially zero
    particles.set([...point.local, point.index], offset + 32);
    particles.set([...optics.color, 1], offset + 36);
    particles.set([...optics.attenuation, 1], offset + 40);
    objectCounts[point.index]++;
    world.forEach((value, axis) => {
      initialBounds[point.index].min[axis] = Math.min(initialBounds[point.index].min[axis], value);
      initialBounds[point.index].max[axis] = Math.max(initialBounds[point.index].max[axis], value);
    });
  }
  if (objectCounts.some((count) => count < 8))
    throw new Error("Un caractère est trop petit pour être représenté avec ce profil.");
  const totalVolume = volume * points.length;
  const totalMass = totalVolume * density;
  // 16 m/s is a bound for each weighted P2G momentum/mass contribution, checked in WGSL.
  const atomicScale = Math.min(1e9, Math.floor(2 ** 28 / (totalMass * 16)));
  const surfaceScale = Math.min(1e6, Math.floor(2 ** 28 / (totalVolume / cell ** 3)));
  if (atomicScale < 1 || surfaceScale < 1) throw new Error("Budget de précision des accumulateurs dépassé.");
  return {
    particles,
    count: points.length,
    spacing,
    cell,
    gridSize: budget.gridSize,
    totalVolume,
    totalMass,
    atomicScale,
    surfaceScale,
    objectIds: definitions.map((item) => item.object.id),
    objectCounts,
    initialBounds,
  };
}

/** Quadratic B-spline weights used identically by P2G, G2P and surface reconstruction. */
export function quadraticWeights(fraction: number): [number, number, number] {
  return [0.5 * (1.5 - fraction) ** 2, 0.75 - (fraction - 1) ** 2, 0.5 * (fraction - 0.5) ** 2];
}
