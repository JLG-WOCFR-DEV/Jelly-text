import * as THREE from "three/webgpu";
import { float, mix, screenUV, smoothstep, uniform, uv } from "three/tsl";
import type { Season } from "./seasons.ts";
import { daylight, type Daylight, type Rgb } from "./daylight.ts";

/** Baked softboxes adapted from Softie (MIT); attribution in THIRD_PARTY.md. */
export type SceneEnvironment = {
  setSalon: (active: boolean) => void;
  setBasin: (active: boolean) => void;
  setCandy: (active: boolean, extent?: number) => void;
  setDaylight: (day: Daylight) => void;
  setPresetEnvironment: (level: number) => void;
  /** In the village: the season and the weather colour the sky (plan 020, B5); `null` gives the decor's own sky back. */
  setSky: (sky: { season: Season; weather: "clear" | "rain" | "snow" } | null) => void;
  dispose: () => void;
};

/** The colour each season lends the village's horizon by day, and the deeper colour above it. */
export const SEASON_SKY: Readonly<Record<Season, string>> = {
  strawberry: "#fbe0e8",
  lemon: "#dcf0fb",
  praline: "#f6e0c4",
  frost: "#e8eef6",
};
/** The village's fog, in metres from the camera: from just past the horizon of the bent world. */
export const VILLAGE_FOG = { near: 1.5, far: 3.2 } as const;
/** The colour above the horizon at dawn and dusk. */
const TWILIGHT = new THREE.Color("#8c7fc8");
/** Linear ink blue the village's night sky deepens to. */
const NIGHT_INK = new THREE.Color().setRGB(0.004, 0.008, 0.045);
export const SEASON_ZENITH: Readonly<Record<Season, string>> = {
  strawberry: "#e9a7c4",
  lemon: "#86c3ec",
  praline: "#e7a873",
  frost: "#a9c0e2",
};

export function createEnvironment(renderer: THREE.WebGPURenderer, scene: THREE.Scene): SceneEnvironment {
  scene.background = new THREE.Color("#E9ECE7");
  // One fog for the life of the scene, changed in place. three builds each material's fog from the fog object it
  // first saw; a new object every hour left the materials with the first one, so the far ground and sea kept the
  // grey of the first sky whatever the hour (plan 020, B5: a night horizon measured grey, 119-116-119).
  const fog = new THREE.Fog("#E9ECE7", 1.55, 3.4);
  scene.fog = fog;
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x8e98a4);
  const cards: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicNodeMaterial>[] = [];
  const card = (x: number, y: number, z: number, width: number, height: number, strength: number) => {
    const material = new THREE.MeshBasicNodeMaterial();
    const q = uv().sub(0.5).mul(2).abs().pow(4);
    const feather = q.x.add(q.y).pow(0.25).smoothstep(0.7, 1).oneMinus();
    material.colorNode = float(0.42).add(feather.mul(strength));
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    studio.add(mesh);
    cards.push(mesh);
  };
  card(-3.6, 5.0, 3.1, 5.4, 6.6, 8.0);
  card(4.4, 3.6, 2.6, 3.6, 5.8, 6.0);
  card(0.2, 6.0, -0.6, 4.6, 1.8, 2.2);
  card(0.8, 1.6, -5.4, 2.6, 3.6, 1.35);
  card(-6.0, 0.5, -1.4, 1.4, 4.6, -0.16);
  card(6.0, 0.6, -1.2, 1.4, 4.6, -0.14);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(studio, 0.015, 0.1, 40, { size: 256 });
  cards.forEach((mesh) => {
    mesh.geometry.dispose();
    mesh.material.dispose();
  });
  scene.environment = target.texture;
  scene.environmentIntensity = 0.82;
  const hemi = new THREE.HemisphereLight(0xf4f7fb, 0x6d6e74, 0.13);
  scene.add(hemi);
  // The decor sets a base look; the time of day modifies it, never accumulating.
  const base = {
    background: "#E9ECE7",
    near: 1.55,
    far: 3.4,
    environment: 0.82,
    hemiSky: "#f4f7fb",
    hemiGround: "#6d6e74",
    hemi: 0.13,
  };
  let day: Daylight = daylight(undefined);
  const color = new THREE.Color();
  const tinted = (hex: string, tint: Rgb) =>
    new THREE.Color(hex).multiply(color.setRGB(tint[0], tint[1], tint[2], THREE.SRGBColorSpace));
  /**
   * Plan 020, B5: the village's sky. By day each season lends its colour to the horizon (blossom, summer blue, amber,
   * frost); rain and snow grey it. Above the horizon the sky deepens: the bent world (world-bend.ts) shows a strip of
   * it at the top of the picture, painted from the horizon's colour to a deeper one, so hour and season read there.
   * The fog keeps the horizon's colour, so the far ground melts into it.
   */
  let village: { season: Season; weather: "clear" | "rain" | "snow" } | null = null;
  const horizon = uniform(new THREE.Color()),
    zenith = uniform(new THREE.Color());
  const gradient = mix(zenith, horizon, smoothstep(0, 0.22, screenUV.y));
  const apply = () => {
    const sky = new THREE.Color(base.background).lerp(
      color.setRGB(day.sky[0], day.sky[1], day.sky[2], THREE.SRGBColorSpace),
      day.skyAmount,
    );
    if (village) {
      // The season shows by day and fades with the light; bad weather greys whatever the hour.
      sky.lerp(new THREE.Color(SEASON_SKY[village.season]), 0.7 * (1 - day.skyAmount));
      if (village.weather !== "clear")
        sky.lerp(new THREE.Color(village.weather === "snow" ? "#e3e7ee" : "#c9c3cc"), 0.5);
      // At night the village's sky turns an ink blue, deeper than the decor's grey-navy, as the light fades.
      sky.lerp(NIGHT_INK, day.night * 0.8);
      horizon.value.copy(sky);
      // Above the horizon: the season's deeper colour by day, a lilac twilight at dawn and dusk, ink at night.
      const above = new THREE.Color(village.weather === "clear" ? SEASON_ZENITH[village.season] : "#a9a6b4")
        .lerp(TWILIGHT, Math.min(1, day.skyAmount * 1.4))
        .lerp(NIGHT_INK, day.night);
      zenith.value.copy(sky).lerp(above, 0.6);
      scene.backgroundNode = gradient;
    } else scene.backgroundNode = null;
    scene.background = sky;
    // In the village the bent world (world-bend.ts) puts its horizon 1.3 m ahead; past it the camera only sees the sea
    // bed through the clear sea, lit like the ground. The fog closes in so that it melts into the sky's colour there,
    // the player and everything in reach staying clear of it.
    fog.color.copy(scene.backgroundNode ? horizon.value : sky);
    fog.near = village ? VILLAGE_FOG.near : base.near;
    fog.far = village ? VILLAGE_FOG.far : base.far;
    scene.fog = fog;
    scene.environmentIntensity = base.environment * day.envGain;
    hemi.color.copy(tinted(base.hemiSky, day.hemiTint));
    hemi.groundColor.copy(tinted(base.hemiGround, day.hemiTint));
    hemi.intensity = base.hemi * day.hemiGain;
  };
  let salon = false,
    candy = false,
    basin = false,
    extent = 1;
  const decor = () => {
    Object.assign(
      base,
      candy
        ? // The candy diorama sits in a warm sugared-cream studio; pastel sugar needs less grey studio light.
          // A larger decor (the town) pushes the fog back, but its far side still melts the ground's edge into the sky.
          {
            background: "#f3e6d3",
            near: extent > 1 ? 6 : 3.4,
            far: extent > 1 ? 12 : 8,
            environment: 0.45,
            hemiSky: "#fff4e6",
            hemiGround: "#c9a98a",
            hemi: 0.32,
          }
        : {
            background: salon ? "#e7dece" : "#E9ECE7",
            near: basin ? 3.2 : 1.55,
            far: basin ? 7 : 3.4,
            environment: 0.82,
            hemiSky: salon ? "#fff3de" : "#f4f7fb",
            hemiGround: salon ? "#9a8267" : "#6d6e74",
            hemi: 0.13,
          },
    );
    apply();
  };
  return {
    setSalon(active) {
      salon = active;
      decor();
    },
    setCandy(active, size = 1) {
      candy = active;
      extent = size;
      decor();
    },
    setBasin(active) {
      basin = active;
      decor();
    },
    setDaylight(next) {
      day = next;
      apply();
    },
    setSky(next) {
      if (next?.season === village?.season && next?.weather === village?.weather) return;
      village = next;
      apply();
    },
    setPresetEnvironment(level) {
      if (!candy) {
        base.environment = level;
        apply();
      }
    },
    dispose() {
      scene.remove(hemi);
      target.dispose();
      pmrem.dispose();
    },
  };
}
