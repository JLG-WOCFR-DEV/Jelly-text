export type JellyFlavor = {
  readonly name: FlavorName;
  readonly label: string;
  readonly surface: string;
  readonly absorption: readonly [number, number, number];
};

export type FlavorName = "lime" | "strawberry" | "blueberry" | "lemon";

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
};

export const FLAVOR_ORDER: readonly FlavorName[] = [
  "lime",
  "strawberry",
  "blueberry",
  "lemon",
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
