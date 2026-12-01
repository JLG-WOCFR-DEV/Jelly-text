/**
 * Time of day as modifiers of the decor's own studio look. Between 11 h and 16 h (and when no hour
 * is chosen) every modifier is neutral, so a composition without an hour renders exactly as before.
 * Dawn and evening lower and warm the sun; at night a cool moon takes over, the sky turns blue and
 * the baked bounce light fades, which lets the town's lamps, windows and glowing statue carry the scene.
 */
export type Rgb = readonly [number, number, number];
export type Daylight = {
  /** Multiplies the key light's colour and intensity. */
  sunTint: Rgb;
  sunGain: number;
  /** The sky (background and fog) moves towards this colour by `skyAmount`. */
  sky: Rgb;
  skyAmount: number;
  /** Multipliers of the image-based light, the hemisphere light and the baked lightmaps. */
  envGain: number;
  hemiTint: Rgb;
  hemiGain: number;
  bakedGain: number;
  /** 0 by day, 1 at night: lamps, windows and the statue's glow. */
  night: number;
  /** The sun never stands higher than this (degrees); its path swings by `azimuthShift` (degrees). */
  elevationCap: number;
  azimuthShift: number;
  /** After dusk the key light is the moon: fixed direction relative to the chosen light. */
  moon: boolean;
};

type Key = { hour: number } & Omit<Daylight, "moon">;
const hex = (value: string): Rgb => [
  parseInt(value.slice(1, 3), 16) / 255,
  parseInt(value.slice(3, 5), 16) / 255,
  parseInt(value.slice(5, 7), 16) / 255,
];
const WHITE: Rgb = [1, 1, 1];
const NIGHT: Omit<Key, "hour"> = {
  sunTint: hex("#7890ff"),
  sunGain: 0.32,
  sky: hex("#0d1130"),
  skyAmount: 0.97,
  envGain: 0.2,
  hemiTint: hex("#6f84d8"),
  hemiGain: 0.5,
  bakedGain: 0.18,
  night: 1,
  elevationCap: 89,
  azimuthShift: 0,
};
const DAY: Omit<Key, "hour"> = {
  sunTint: WHITE,
  sunGain: 1,
  sky: WHITE,
  skyAmount: 0,
  envGain: 1,
  hemiTint: WHITE,
  hemiGain: 1,
  bakedGain: 1,
  night: 0,
  elevationCap: 89,
  azimuthShift: 0,
};
/** Hours on a 5 h – 29 h line (29 h is 5 h the next morning), so the night interpolates across midnight. */
const KEYS: readonly Key[] = [
  { hour: 5, ...NIGHT },
  {
    hour: 6.5,
    sunTint: hex("#ffae80"),
    sunGain: 0.95,
    sky: hex("#f7c6b4"),
    skyAmount: 0.65,
    envGain: 0.6,
    hemiTint: hex("#ffd2bc"),
    hemiGain: 0.85,
    bakedGain: 0.72,
    night: 0.15,
    elevationCap: 18,
    azimuthShift: -60,
  },
  {
    hour: 9,
    sunTint: hex("#fff1e0"),
    sunGain: 0.95,
    sky: hex("#f5ebdd"),
    skyAmount: 0.1,
    envGain: 0.95,
    hemiTint: hex("#fff4e8"),
    hemiGain: 1,
    bakedGain: 0.95,
    night: 0,
    elevationCap: 38,
    azimuthShift: -25,
  },
  { hour: 11, ...DAY },
  { hour: 16, ...DAY },
  {
    hour: 18.5,
    sunTint: hex("#ff9a5a"),
    sunGain: 1.15,
    sky: hex("#f8b98e"),
    skyAmount: 0.65,
    envGain: 0.65,
    hemiTint: hex("#ffc8a0"),
    hemiGain: 0.85,
    bakedGain: 0.8,
    night: 0.05,
    elevationCap: 22,
    azimuthShift: 50,
  },
  {
    hour: 20,
    sunTint: hex("#ff7a70"),
    sunGain: 0.5,
    sky: hex("#7a5f8f"),
    skyAmount: 0.8,
    envGain: 0.4,
    hemiTint: hex("#a48cc8"),
    hemiGain: 0.62,
    bakedGain: 0.5,
    night: 0.55,
    elevationCap: 6,
    azimuthShift: 65,
  },
  { hour: 21.5, ...NIGHT },
  { hour: 29, ...NIGHT },
];

const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The modifiers for an hour (0–24), or neutral when no hour is chosen. */
export function daylight(hour: number | undefined): Daylight {
  if (hour === undefined || !Number.isFinite(hour)) return { ...DAY, moon: false };
  const h = ((hour % 24) + 24) % 24,
    t = h < 5 ? h + 24 : h;
  const i = Math.max(0, KEYS.findIndex((key) => key.hour > t) - 1),
    a = KEYS[i]!,
    b = KEYS[i + 1] ?? a;
  const k = b.hour === a.hour ? 0 : (t - a.hour) / (b.hour - a.hour);
  const night = mix(a.night, b.night, k);
  return {
    sunTint: mixRgb(a.sunTint, b.sunTint, k),
    sunGain: mix(a.sunGain, b.sunGain, k),
    sky: mixRgb(a.sky, b.sky, k),
    skyAmount: mix(a.skyAmount, b.skyAmount, k),
    envGain: mix(a.envGain, b.envGain, k),
    hemiTint: mixRgb(a.hemiTint, b.hemiTint, k),
    hemiGain: mix(a.hemiGain, b.hemiGain, k),
    bakedGain: mix(a.bakedGain, b.bakedGain, k),
    night,
    elevationCap: mix(a.elevationCap, b.elevationCap, k),
    azimuthShift: mix(a.azimuthShift, b.azimuthShift, k),
    moon: night > 0.5,
  };
}

/** "8 h", "13 h 30": how the hour is shown and announced. */
export function formatHour(hour: number): string {
  const h = Math.floor(((hour % 24) + 24) % 24),
    m = Math.round((hour - Math.floor(hour)) * 60);
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

/** The four named moments offered next to the slider. */
export const DAY_MOMENTS = [
  { id: "morning", label: "Matin", hour: 8 },
  { id: "noon", label: "Midi", hour: 13 },
  { id: "evening", label: "Soir", hour: 19 },
  { id: "night", label: "Nuit", hour: 23 },
] as const;
