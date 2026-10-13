export type JellyFlavor = {
  readonly name: FlavorName;
  readonly label: string;
  readonly surface: string;
  readonly absorption: readonly [number, number, number];
};

export type FlavorName =
  | "lime"
  | "strawberry"
  | "blueberry"
  | "lemon"
  | "yuzu"
  | "cassis"
  | "cola"
  | "tofu";

export const JELLY_FLAVORS: Record<FlavorName, JellyFlavor> = {
  lime: {
    name: "lime",
    label: "Citron vert",
    surface: "#eaffd4",
    absorption: [48, 3.2, 85],
  },
  strawberry: {
    name: "strawberry",
    label: "Fraise",
    surface: "#ffc2ce",
    absorption: [10, 44, 56],
  },
  blueberry: {
    name: "blueberry",
    label: "Myrtille",
    surface: "#a9d9ff",
    absorption: [18, 9, 2.4],
  },
  lemon: {
    name: "lemon",
    label: "Citron",
    surface: "#fff06a",
    absorption: [8, 8, 112],
  },
  // Pale gels. The named piece inside is drawn by the inclusion field, not by this wash.
  yuzu: {
    name: "yuzu",
    label: "Yuzu",
    surface: "#fff3c9",
    absorption: [5, 8, 22],
  },
  cassis: {
    name: "cassis",
    label: "Cassis",
    surface: "#f6d0e6",
    absorption: [7, 18, 12],
  },
  cola: {
    name: "cola",
    label: "Cola",
    surface: "#f8e2bc",
    absorption: [7, 14, 30],
  },
  tofu: {
    name: "tofu",
    label: "Tofu soyeux",
    surface: "#f6f3ec",
    absorption: [3, 4, 6],
  },
};

export const FLAVOR_ORDER: readonly FlavorName[] = [
  "lime",
  "strawberry",
  "blueberry",
  "lemon",
  "yuzu",
  "cassis",
  "cola",
  "tofu",
];

export const DEFAULT_FLAVOR: FlavorName = "blueberry";

export function attenuationRgb(
  absorption: readonly [number, number, number],
  distance: number,
): [number, number, number] {
  return [
    Math.exp(-absorption[0] * distance),
    Math.exp(-absorption[1] * distance),
    Math.exp(-absorption[2] * distance),
  ];
}
