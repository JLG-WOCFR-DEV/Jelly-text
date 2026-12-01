import { validateScene } from "../app/scene.ts";
import type { AppCommand, SceneDocument, SceneObject } from "../app/types.ts";
import { LAB_DOMAIN } from "../lab/seed.ts";
import { GestureRecorder } from "./recording.ts";
import type { RecordedClip, Vector3Tuple } from "./recording.ts";

export type ComparisonScenarioId = "fall" | "compress" | "stretch" | "approach" | "contact" | "separate" | "light";
export const COMPARISON_SCENARIOS = Object.freeze([
  {
    id: "fall",
    label: "Chute",
    description: "Soulever une lettre puis observer sa chute et son retour au repos.",
    minObjects: 1,
  },
  {
    id: "compress",
    label: "Compression",
    description: "Presser une lettre vers le plateau puis relâcher.",
    minObjects: 1,
  },
  {
    id: "stretch",
    label: "Étirement",
    description: "Étirer une lettre vers le haut puis observer sa relaxation.",
    minObjects: 1,
  },
  {
    id: "approach",
    label: "Rapprochement",
    description: "Amener la deuxième lettre près de la première puis relâcher.",
    minObjects: 2,
  },
  {
    id: "contact",
    label: "Contact maintenu",
    description: "Maintenir deux lettres proches pendant dix secondes.",
    minObjects: 2,
  },
  {
    id: "separate",
    label: "Séparation",
    description: "Rapprocher deux lettres, maintenir le contact puis les écarter.",
    minObjects: 2,
  },
  {
    id: "light",
    label: "Éclairage",
    description: "Mettre la simulation en pause puis déplacer la lumière.",
    minObjects: 1,
  },
] satisfies { id: ComparisonScenarioId; label: string; description: string; minObjects: number }[]);

const DURATION_MS = 30_000;
const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
const bounded = (point: Vector3Tuple): Vector3Tuple =>
  point.map((value, axis) =>
    clamp(
      value,
      LAB_DOMAIN.min[axis] + (axis === 1 ? 0.012 : 0.035),
      LAB_DOMAIN.max[axis] - (axis === 1 ? 0.055 : 0.035),
    ),
  ) as Vector3Tuple;
const anchor = (object: SceneObject): Vector3Tuple => [
  0,
  Math.min(0.045, 0.022 * object.geometry.size),
  Math.min(0.02, 0.008 * object.geometry.size * object.geometry.thickness),
];
const azimuth = (value: number): number => ((((value + 180) % 360) + 360) % 360) - 180;

/** Construct before entering a destructive engine transition. No renderer, clock or GPU allocations. */
export function createComparisonClip(input: Readonly<SceneDocument>, id: string): RecordedClip<SceneDocument> {
  const definition = COMPARISON_SCENARIOS.find((scenario) => scenario.id === id);
  if (!definition) throw new Error(`Scénario de comparaison inconnu : ${id}.`);
  const scene = validateScene(input);
  if (scene.objects.length < definition.minObjects)
    throw new Error(
      `« ${definition.label} » nécessite au moins ${definition.minObjects} objet${definition.minObjects > 1 ? "s" : ""}.`,
    );
  if (scene.objects.length > 3) throw new Error("La comparaison accepte trois objets au maximum.");
  if (
    scene.objects.some((object) =>
      object.position.some((value, axis) => value < LAB_DOMAIN.min[axis] || value > LAB_DOMAIN.max[axis]),
    )
  ) {
    throw new Error(
      "Les positions initiales dépassent le domaine du laboratoire. Repositionnez les objets avant la comparaison.",
    );
  }
  const recorder = new GestureRecorder(scene, 60);
  const first = scene.objects[0],
    second = scene.objects[1];
  const start = (object: SceneObject, point: Vector3Tuple, atMs: number): void => {
    recorder.record(
      { type: "grab-start", objectId: object.id, localPoint: anchor(object), target: bounded(point) },
      atMs,
    );
  };
  const move = (object: SceneObject, point: Vector3Tuple, atMs: number): void => {
    recorder.record({ type: "grab-move", objectId: object.id, target: bounded(point) }, atMs);
  };
  const end = (object: SceneObject, atMs: number): void =>
    recorder.record({ type: "grab-end", objectId: object.id }, atMs);
  type ScenarioCommand = Extract<AppCommand, { type: "setLight" | "setPaused" }>;
  const command = (value: ScenarioCommand, atMs: number): void =>
    recorder.record({ type: "command", command: value }, atMs);
  const restTarget = (object: SceneObject): Vector3Tuple => [
    object.position[0],
    Math.max(0.035, 0.045 * object.geometry.size),
    object.position[2] + anchor(object)[2],
  ];

  if (id === "light") {
    command({ type: "setPaused", paused: true }, 0);
    for (const [time, offset, elevation] of [
      [1000, -70, 35],
      [10_000, 70, 60],
      [20_000, 155, 45],
    ]) {
      command(
        {
          type: "setLight",
          value: {
            preset: "custom",
            azimuth: azimuth(scene.light.azimuth + offset),
            elevation,
            intensity: scene.light.intensity > 0 ? scene.light.intensity : 1,
          },
        },
        time,
      );
    }
    command({ type: "setPaused", paused: false }, DURATION_MS);
  } else if (id === "fall") {
    const rest = restTarget(first);
    const raised: Vector3Tuple = [rest[0], Math.max(0.18, first.position[1] + 0.1), rest[2]];
    start(first, rest, 1000);
    move(first, raised, 4000);
    move(first, raised, 5000);
    end(first, 5500);
  } else if (id === "compress" || id === "stretch") {
    const rest = restTarget(first);
    const destination: Vector3Tuple = [
      rest[0],
      id === "compress" ? 0.012 : Math.max(0.18, first.position[1] + 0.1),
      rest[2],
    ];
    start(first, rest, 1000);
    move(first, rest, 3000);
    move(first, destination, 8000);
    move(first, destination, 11_000);
    end(first, 11_500);
  } else {
    const rest = restTarget(second);
    const dx = second.position[0] - first.position[0],
      dz = second.position[2] - first.position[2];
    const distance = Math.hypot(dx, dz);
    let ux = distance > 1e-6 ? dx / distance : 1,
      uz = distance > 1e-6 ? dz / distance : 0;
    // Keep the separation gesture directed into the available domain if the pair sits at an edge.
    if (Math.abs(first.position[0] + ux * 0.13) > 0.175 || Math.abs(first.position[2] + uz * 0.13) > 0.175) {
      ux *= -1;
      uz *= -1;
    }
    const gap = Math.min(0.065, 0.035 * Math.max(first.geometry.size, second.geometry.size));
    const contact: Vector3Tuple = [
      first.position[0] + ux * gap,
      rest[1],
      first.position[2] + uz * gap + anchor(second)[2],
    ];
    start(second, rest, 1000);
    move(second, contact, 6000);
    if (id === "approach") end(second, 6500);
    else if (id === "contact") {
      move(second, contact, 16_000);
      end(second, 16_500);
    } else {
      move(second, contact, 10_000);
      const separated: Vector3Tuple = [
        first.position[0] + ux * Math.max(0.13, distance),
        rest[1] + 0.025,
        first.position[2] + uz * Math.max(0.13, distance) + anchor(second)[2],
      ];
      move(second, separated, 16_000);
      move(second, separated, 18_000);
      end(second, 18_500);
    }
  }
  return recorder.finish(DURATION_MS);
}
