export type FixtureVector = readonly [number, number, number];
export interface FixtureBody {
  id: string;
  char: string;
  position: FixtureVector;
  color: string;
  mascot?: true;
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

function mascotGrid(id: string, title: string, description: string, count: number): SceneFixture {
  const cols = count === 1 ? 1 : 4;
  const bodies = Array.from({ length: count }, (_, index) => {
    const col = count === 1 ? 0 : (index % cols) - (cols - 1) / 2;
    const row = count === 1 ? 0 : Math.floor(index / cols) - (Math.ceil(count / cols) - 1) / 2;
    return {
      id: `${id}-${index}`,
      char: "blob",
      mascot: true as const,
      position: [col * 0.118, 0.032, row * 0.118] as const,
      color: COLORS[0],
    };
  });
  return {
    id, title, description, laboratoryCompatible: false, bodies,
    camera: count === 1
      ? { position: [0.06, 0.07, 0.13] as const, target: [0, 0.04, 0] as const }
      : { position: [0, 0.36, 0.62] as const, target: [0, 0.04, 0] as const },
    light: structuredClone(LIGHT),
  };
}

/** Portable descriptions: adapt explicitly to the runtime document, do not mutate these. */
export const SCENE_FIXTURES: readonly SceneFixture[] = [
  { ...word("blob", "Gelée seule", "O"), bodies: [{ id: "blob-0", char: "blob", position: [0, 0.105, 0], color: COLORS[0] }] },
  mascotGrid("mascot", "Mascotte · Studio bleu", "Une goutte, un visage, sol bois. Hybride seulement.", 1),
  mascotGrid("mascots", "Huit mascottes · charge", "Huit visages et réduction progressive des bulles. Hybride seulement.", 8),
  {
    id: "walk",
    title: "Promenade · fusion",
    description: "Une mascotte devant JELLY. ZQSD, Espace saute. Hybride seulement.",
    laboratoryCompatible: false,
    bodies: [
      { id: "walk-mascot", char: "blob", mascot: true as const, position: [0, 0.032, 0.14] as const, color: COLORS[0] },
      ...[..."JELLY"].map((char, i) => ({
        id: `walk-${i}`, char, position: [(i - 2) * 0.075, 0.105, 0] as const, color: COLORS[i % COLORS.length],
      })),
    ],
    camera: { position: [0.14, 0.22, 0.5] as const, target: [0, 0.04, 0] as const },
    light: structuredClone(LIGHT),
  },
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
