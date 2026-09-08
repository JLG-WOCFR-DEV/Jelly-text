export type FixtureVector = readonly [number, number, number];
export interface FixtureBody {
  id: string;
  char: string;
  position: FixtureVector;
  color: string;
}
export interface SceneFixture {
  id: string;
  title: string;
  description: string;
  laboratoryCompatible: boolean;
  bodies: readonly FixtureBody[];
  camera: { position: FixtureVector; target: FixtureVector };
  light: { position: FixtureVector; intensity: number };
}

const CAMERA = { position: [0, 0.29, 0.38] as const, target: [0, 0.035, 0] as const };
const LIGHT = { position: [-0.15, 0.45, 0.18] as const, intensity: 2 };
const COLORS = ["#e94d70", "#58afcc", "#d0ad31", "#9e76cc"];
function word(id: string, title: string, chars: string, gap = 0.075): SceneFixture {
  return {
    id, title, description: "Placement fixe, sans aléatoire. Gravité et lumière identiques entre moteurs.",
    laboratoryCompatible: chars.length <= 3,
    bodies: [...chars].map((char, i) => ({
      id: `${id}-${i}`, char, position: [(i - (chars.length - 1) / 2) * gap, 0.105, 0], color: COLORS[i % COLORS.length],
    })),
    camera: structuredClone(CAMERA), light: structuredClone(LIGHT),
  };
}

/** Portable descriptions: adapt explicitly to the runtime document, do not mutate these. */
export const SCENE_FIXTURES: readonly SceneFixture[] = [
  { ...word("blob", "Gelée seule", "O"), bodies: [{ id: "blob-0", char: "blob", position: [0, 0.105, 0], color: COLORS[0] }] },
  word("jelly", "JELLY · répétitions et lisibilité", "JELLY"),
  word("oo", "OO · contact et ouvertures", "OO", 0.058),
  word("b8", "B8 · petites ouvertures", "B8"),
  word("ten", "Dix lettres · charge", "JELLYTEXTS"),
  { ...word("spread", "Lettres éloignées · détail local", "ABC", 0.22), camera: { position: [0, 0.6, 0.8], target: [0, 0.035, 0] } },
  word("lab", "GEL · laboratoire", "GEL"),
];

export function getSceneFixture(id: string): SceneFixture | null {
  const fixture = SCENE_FIXTURES.find((item) => item.id === id);
  return fixture ? structuredClone(fixture) : null;
}
