import * as THREE from "three/webgpu";
import { TOWN, TOWN_SCALE as K } from "../physics/town-layout.ts";
import { dayEvents, rainEnabled } from "#sim/events.ts";
import { villageSeason } from "#sim/herbarium.ts";
import { LEVEL_TOP, groundHeight, townIsland } from "#world/island.ts";

/** How much of the island the weather fills round what the camera looks at (metres), and with how many flakes. */
export const WEATHER = { reach: 1.8, drops: 420, height: 0.6 } as const;
/** Sprinkles of every colour of the shop: the rain is vermicelli. */
const SPRINKLES = ["#f39ab6", "#8fd3c4", "#f6d36b", "#b6a0e8", "#ffffff", "#f7a96c"] as const;
const FORWARD = new THREE.Vector3(0, 0, 1);
/** A number from 0 to 1 per index, the same every time, scattered. */
const scatter = (n: number, k: number): number => {
  let h = Math.imul((n * 2654435761) ^ (k * 40503), 2246822519);
  h ^= h >>> 15;
  return ((Math.imul(h, 3266489917) ^ (h >>> 13)) >>> 0) / 4294967296;
};

/**
 * Plan 020, B5: what falls on the village on a rainy day, over all of the island and not only the town. The drops
 * fill a square that follows what the camera looks at; each keeps its place in the square as the square moves
 * (it wraps), so walking never pulls the rain along. In the frost season the rain is sugar snow: white crystals that
 * fall slowly and sway. Under reduced motion, or in eco quality, it does not fall (`rainEnabled`).
 */
export class VillageEvents {
  readonly group = new THREE.Group();
  private rain = new THREE.InstancedMesh(
    new THREE.CapsuleGeometry(0.0011, 0.007, 2, 6),
    new THREE.MeshStandardNodeMaterial({ roughness: 0.4 }),
    WEATHER.drops,
  );
  /** Sugar crystals: faceted and faintly blue, so they read against the white ground of the frost season, not only against the sea. */
  private snow = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.0036),
    new THREE.MeshStandardNodeMaterial({ color: "#dfe8ff", roughness: 0.35, metalness: 0.1 }),
    WEATHER.drops,
  );
  private umbrellas = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.045, 0.018, 8),
    new THREE.MeshStandardNodeMaterial({ color: "#d9af76" }),
    3,
  );
  private stall = new THREE.Group();
  private matrix = new THREE.Matrix4();
  private turn = new THREE.Quaternion();
  private scale = new THREE.Vector3(1, 1, 1);
  private spot = new THREE.Vector3();
  private centre = { x: 0, z: 0 };
  /** What falls now: nothing, vermicelli rain or sugar snow. For the sky and for recettes. */
  weather: "clear" | "rain" | "snow" = "clear";
  constructor() {
    for (const [x, y, z, w, h, d, c] of [
      [-0.12, 0.045, -0.68, 0.16, 0.04, 0.06, "#bd8959"],
      [-0.12, 0.13, -0.68, 0.18, 0.025, 0.08, "#eb9cb6"],
      [-0.19, 0.08, -0.68, 0.008, 0.12, 0.008, "#684b38"],
      [-0.05, 0.08, -0.68, 0.008, 0.12, 0.008, "#684b38"],
    ] as const) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardNodeMaterial({ color: c }));
      m.position.set(x, TOWN.base.top * K + y, z);
      this.stall.add(m);
    }
    const colour = new THREE.Color();
    for (let i = 0; i < WEATHER.drops; i++) this.rain.setColorAt(i, colour.set(SPRINKLES[i % SPRINKLES.length]!));
    this.rain.frustumCulled = this.snow.frustumCulled = this.umbrellas.frustumCulled = false;
    this.rain.name = "village-rain";
    this.snow.name = "village-snow";
    this.group.add(this.rain, this.snow, this.umbrellas, this.stall);
  }
  /** Each frame from the runtime: the point the camera looks at, round which the weather falls. */
  follow(x: number, z: number) {
    this.centre.x = x;
    this.centre.z = z;
  }
  update(
    day: string,
    time: number,
    eco: boolean,
    reduced: boolean,
    people: readonly { x: number; y: number; z: number }[],
  ) {
    const falling = rainEnabled(day, eco, reduced),
      frost = villageSeason(day) === "frost";
    this.weather = falling ? (frost ? "snow" : "rain") : "clear";
    this.rain.visible = this.weather === "rain";
    this.snow.visible = this.weather === "snow";
    this.umbrellas.visible = this.weather === "rain";
    this.stall.visible = dayEvents(day).market;
    // Nothing to place when nothing falls, or when the group is hidden (the salon on a rainy day: Astra's review of B5).
    if (!falling || !this.group.visible) return;
    const mesh = frost ? this.snow : this.rain,
      island = townIsland(),
      { reach, height } = WEATHER,
      speed = frost ? 0.12 : 0.55;
    for (let i = 0; i < WEATHER.drops; i++) {
      // Its place in a square of the world that tiles the plane: the square round the camera shows the same drops wherever it is.
      const x =
          this.centre.x + (((((scatter(i, 1) * reach - this.centre.x) % reach) + reach * 1.5) % reach) - reach / 2),
        z = this.centre.z + (((((scatter(i, 2) * reach - this.centre.z) % reach) + reach * 1.5) % reach) - reach / 2);
      // The ground is read where the flake is drawn, after its sway: read before, a crystal swaying over a plateau's edge fell into the step (Astra's review of B5).
      const sway = frost ? Math.sin(time * 1.7 + i) * 0.012 : 0,
        ground = groundHeight(island, x + sway, z) ?? LEVEL_TOP[0] - 0.04,
        fall = ((time * speed) / height + scatter(i, 3)) % 1,
        y = ground + (1 - fall) * height;
      this.spot.set(x + sway, y, z);
      this.turn.setFromAxisAngle(FORWARD, frost ? time * (0.6 + scatter(i, 4)) : 0.25);
      this.matrix.compose(this.spot, this.turn, this.scale);
      mesh.setMatrixAt(i, this.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    this.umbrellas.count = frost ? 0 : Math.min(3, people.length);
    people.slice(0, 3).forEach((p, i) => {
      this.matrix.makeTranslation(p.x, p.y + 0.09, p.z);
      this.umbrellas.setMatrixAt(i, this.matrix);
    });
    this.umbrellas.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.group.traverse((n) => {
      if (n instanceof THREE.Mesh) {
        if (n instanceof THREE.InstancedMesh) n.dispose();
        n.geometry.dispose();
        (n.material as THREE.Material).dispose();
      }
    });
    this.group.removeFromParent();
  }
}
