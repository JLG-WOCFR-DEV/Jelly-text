import * as THREE from "three/webgpu";
import { color, float, mix, positionWorld, smoothstep, uniform, vec2, vec3 } from "three/tsl";
import { fountainMaterial, riverMaterial } from "./water-material.ts";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { TOWN, TOWN_SCALE } from "../physics/town-layout.ts";
import { loadSalon, type SalonDecor } from "./salon.ts";
import { probeField, type ProbeData } from "./irradiance-probes.ts";
import { sightLine } from "./sight-line.ts";
import { worldBend } from "./world-bend.ts";
import { daylight, type Daylight } from "./daylight.ts";
import { TownNight, TOWN_NIGHT_PALETTE, townLampTint } from "./town-night.ts";
import { TOWN_ART } from "../physics/town-art.ts";
import { trimTownLegacy, prepareTownArt, lightTownArt, type TownArtLight } from "./town-art.ts";
import { IslandLand } from "./island-land.ts";
import { SEASON_PALETTE, type Season } from "./seasons.ts";
import { ISLAND_DEPTH, ISLAND_WIDTH, SHELF, TILE, townIsland } from "#world/island.ts";

/** How far the sea bed reaches past the island (metres): past the fog, and dropped below the horizon by the bend. */
export const SEABED_REACH = 3.5;
/** The width of its bands from north to south (metres): a band sags 1 mm under the bend's curve. */
export const SEABED_BAND = 0.2;

/** Baked irradiance is stored at half scale (scripts/bake-town.py); this restores it and sets its weight against the live lights. */
const LIGHTMAP_GAIN = 2 * 1.1;

const floatUniform = () => uniform(0);

/**
 * The mini-town: the Blender model (src/assets/town.glb, loaded on first use) lit by its baked
 * lightmap (sky occlusion and coloured bounces from Cycles, on the second UV set), its rose river
 * flowing along the S, the fountain's expanding rings and droplets, and the DA v2 candy additions.
 * Animations run on the simulation clock; reduced motion keeps only gentle firefly drift.
 */
export class TownLand {
  readonly group = new THREE.Group();
  private decor: SalonDecor | null = null;
  private details: SalonDecor | null = null;
  private readonly detailLights: TownArtLight[] = [];
  private loading: Promise<void> | null = null;
  private readonly flowTime = floatUniform();
  private readonly island = new IslandLand(townIsland(), this.flowTime);
  private readonly owned: THREE.Mesh[] = [];
  private readonly droplets: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private disposed = false;
  private readonly url: string;
  private readonly detailsUrl: string | null;
  private readonly lightmapUrl: string | null;
  private readonly nightLightmapUrl: string | null;
  private readonly loadProbes: (() => Promise<ProbeData>) | null;
  private probes = false;
  private readonly onLoaded: () => void;
  private lightmap: THREE.Texture | null = null;
  private nightLightmap: THREE.Texture | null = null;
  private nightLoading: Promise<void> | null = null;
  private readonly baked: THREE.MeshStandardMaterial[] = [];
  private readonly windows: THREE.MeshStandardMaterial[] = [];
  private frost = false;
  private readonly night = floatUniform();
  private readonly lampPools: THREE.Mesh[] = [];
  private readonly atmosphere = new TownNight();
  private eco = false;
  private readonly statueLight = new THREE.PointLight("#ffd66c", 0, 1.1, 2);
  private day: Daylight = daylight(undefined);
  private shakeStart = -10;
  private shaken: {
    attribute: THREE.BufferAttribute;
    base: Float32Array;
    indices: number[];
    dx: number;
    dz: number;
  }[] = [];
  shakeCanopy(index: number, time: number) {
    const tree = TOWN.trees[index];
    if (!tree || !this.decor) return;
    this.restoreCanopy();
    this.shakeStart = time;
    this.decor.group.updateWorldMatrix(true, true);
    this.decor.group.traverse((n) => {
      if (!(n instanceof THREE.Mesh) || ![n.material].flat().some((m) => m.name === "Cotton candy")) return;
      const a = n.geometry.getAttribute("position") as THREE.BufferAttribute,
        base = new Float32Array(a.array),
        indices: number[] = [];
      for (let i = 0; i < a.count; i++) {
        const p = n.localToWorld(new THREE.Vector3(a.getX(i), a.getY(i), a.getZ(i)));
        if (Math.hypot(p.x - tree[0] * TOWN_SCALE, p.z - tree[1] * TOWN_SCALE) < 0.12 * TOWN_SCALE) indices.push(i);
      }
      const origin = n.worldToLocal(new THREE.Vector3()),
        delta = n.worldToLocal(new THREE.Vector3(0.004, 0, 0.002)).sub(origin);
      if (indices.length) this.shaken.push({ attribute: a, base, indices, dx: delta.x, dz: delta.z });
    });
  }
  private restoreCanopy() {
    for (const s of this.shaken) {
      for (const i of s.indices) s.attribute.setXYZ(i, s.base[i * 3]!, s.base[i * 3 + 1]!, s.base[i * 3 + 2]!);
      s.attribute.needsUpdate = true;
    }
    this.shaken = [];
  }

  constructor(
    url: string,
    baked: { lightmap?: string; nightLightmap?: string; details?: string; probes?: () => Promise<ProbeData> } = {},
    onLoaded: () => void = () => {},
  ) {
    this.url = url;
    this.lightmapUrl = baked.lightmap ?? null;
    this.loadProbes = baked.probes ?? null;
    this.onLoaded = onLoaded;
    this.detailsUrl = baked.details ?? null;
    this.nightLightmapUrl = baked.nightLightmap ?? null;
    this.group.visible = false;
    // Everything below is authored in plan units (like the Blender model); the group makes it playable size.
    this.group.name = "jelly-town";
    this.group.visible = false;
    this.group.scale.setScalar(TOWN_SCALE);
    this.group.add(this.atmosphere.group);
    // Plan 019, phase 2: the town is the central district of an island, drawn in world metres.
    this.island.group.scale.setScalar(1 / TOWN_SCALE);
    this.group.add(this.island.group);
    const plan = positionWorld.div(TOWN_SCALE);
    const { river, fountain, base } = TOWN;
    // The continuous shader lets all three unchanged reaches share one draw call.
    const reaches = river.segments.map((segment) =>
      new THREE.PlaneGeometry(segment.x1 - segment.x0, segment.z1 - segment.z0)
        .rotateX(-Math.PI / 2)
        .translate((segment.x0 + segment.x1) / 2, 0, (segment.z0 + segment.z1) / 2),
    );
    const riverGeometry = mergeGeometries(reaches);
    reaches.forEach((geometry) => geometry.dispose());
    this.addOwned(
      riverGeometry,
      riverMaterial(this.flowTime, { scale: TOWN_SCALE, speed: river.speed, bounds: river.segments, bends: true }),
      [0, river.level, 0],
      "town-river",
      2,
    );
    const pool = fountainMaterial(this.flowTime, {
      scale: TOWN_SCALE,
      x: fountain.x,
      z: fountain.z,
      radius: fountain.radius - fountain.rimThickness,
    });
    this.addOwned(
      new THREE.CircleGeometry(fountain.radius - fountain.rimThickness, 64).rotateX(-Math.PI / 2),
      pool,
      [fountain.x, fountain.level, fountain.z],
      "town-fountain-water",
      2,
    );
    // The sea bed: under the island and its shelf, seen through the clear sea near the shore. From the time before the
    // island it was a disc of 14.4 m; in the game's bent world (world-bend.ts) its far part stood above the horizon, a
    // cream band at the top of the picture, grey at night, where the sky should be (plan 020, B5): two triangles do
    // not bend in their middle. It is now cut in bands from north to south, the direction the world bends in, and
    // reaches far enough past the island that the bend takes its edge below the horizon and into the fog: a shorter
    // bed drew a straight line across the sea where it ended (Astra's review of B5). In plan units, like this group.
    const bed = { x: (ISLAND_WIDTH * TILE) / 2 + SEABED_REACH, z: (ISLAND_DEPTH * TILE) / 2 + SEABED_REACH };
    // Past the beach's shelf the bed goes deep: it darkens to the syrup's own deep rose, so the open sea seen through
    // the clear water does not read as a cream floor standing at the horizon.
    const seabed = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 });
    const offshore = positionWorld.xz
      .abs()
      .sub(vec2((ISLAND_WIDTH * TILE) / 2, (ISLAND_DEPTH * TILE) / 2))
      .max(0)
      .length();
    seabed.colorNode = mix(color("#efdfc7"), color("#9c4a6c"), smoothstep(SHELF * 0.6, SHELF * 1.4, offshore));
    this.addOwned(
      new THREE.PlaneGeometry(
        (bed.x * 2) / TOWN_SCALE,
        (bed.z * 2) / TOWN_SCALE,
        1,
        Math.ceil((bed.z * 2) / SEABED_BAND),
      ).rotateX(-Math.PI / 2),
      seabed,
      [0, -0.0004, 0],
      "town-ground",
      0,
      true,
    );
    // The statue's night glow reaches the square: one shadowless light, dark by day.
    this.statueLight.position.set(fountain.x, base.top + TOWN_ART.fountain.pedestalHeight + 0.05, fountain.z);
    this.statueLight.name = "town-statue-glow";
    this.group.add(this.statueLight);
    // The night alternates rose and turquoise globes, with matching halos and ground pools.
    for (const [index, lamp] of TOWN.lamps.entries()) {
      const tint = new THREE.Color(townLampTint(index));
      const pool = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const reach = plan.xz
        .sub(vec3(lamp.x, 0, lamp.z).xz)
        .length()
        .div(0.105);
      pool.colorNode = color(tint).mul(
        float(1)
          .sub(smoothstep(0, 1, reach))
          .pow(2)
          .mul(this.night)
          .mul(0.32),
      );
      this.lampPools.push(
        this.addOwned(
          new THREE.CircleGeometry(0.105, 32).rotateX(-Math.PI / 2),
          pool,
          [lamp.x, base.top + 0.0015, lamp.z],
          "town-lamp-pool",
          3,
        ),
      );
    }
    // Droplets arcing from the statue's crown into the pool.
    this.droplets = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.0028, 8, 6),
      new THREE.MeshStandardNodeMaterial({ color: "#ff9cc2", roughness: 0.15, transparent: true, opacity: 0.85 }),
      DROPS,
    );
    this.droplets.name = "town-fountain-droplets";
    this.droplets.frustumCulled = false;
    this.group.add(this.droplets);
    this.owned.push(this.droplets);
    this.placeDroplets(0);
    // The town's own sheets (ground, river) and the island's (land, rivers, sea), now that they stand in their place.
    worldBend.tessellate(this.group);
  }

  private addOwned(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    at: readonly number[],
    name: string,
    order: number,
    receive = false,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(at[0]!, at[1]!, at[2]!);
    mesh.renderOrder = order;
    mesh.receiveShadow = receive || order === 2;
    this.group.add(mesh);
    this.owned.push(mesh);
    return mesh;
  }

  private placeDroplets(time: number): void {
    const { fountain, base } = TOWN;
    const crown = base.top + TOWN_ART.fountain.pedestalHeight - 0.003;
    for (let i = 0; i < DROPS; i++) {
      const jet = i % JETS,
        phase = (time * 0.9 + Math.floor(i / JETS) / (DROPS / JETS)) % 1;
      const angle = (jet / JETS) * Math.PI * 2,
        reach = fountain.radius * 0.62;
      const radius = TOWN_ART.fountain.plateRadius + (reach - TOWN_ART.fountain.plateRadius) * phase;
      const x = fountain.x + Math.cos(angle) * radius,
        z = fountain.z + Math.sin(angle) * radius;
      const y = crown - (crown - fountain.level) * phase * phase;
      this.matrix.makeTranslation(x, Math.max(fountain.level, y), z);
      this.droplets.setMatrixAt(i, this.matrix);
    }
    this.droplets.instanceMatrix.needsUpdate = true;
  }

  setActive(active: boolean): void {
    this.group.visible = active && !this.disposed;
    this.applyNightCost();
    probeField.setActive(this.probes && this.group.visible);
    this.ensureNightLightmap();
    if (this.group.visible && !this.decor && !this.loading) {
      const lightmap = this.lightmapUrl
        ? new THREE.TextureLoader().loadAsync(this.lightmapUrl).catch(() => null)
        : Promise.resolve(null);
      const probes = this.loadProbes ? this.loadProbes().catch(() => null) : Promise.resolve(null);
      const details = this.detailsUrl ? loadSalon(this.detailsUrl) : Promise.resolve(null);
      this.loading = Promise.all([loadSalon(this.url), lightmap, probes, details])
        .then(([decor, map, field, art]) => {
          if (this.disposed) {
            decor.dispose();
            art?.dispose();
            map?.dispose();
            return;
          }
          this.probes = !!field && probeField.load(field, TOWN_SCALE);
          probeField.setActive(this.probes && this.group.visible);
          decor.group.name = "jelly-town-model";
          if (art) {
            trimTownLegacy(decor.group);
            art.group.name = "jelly-town-candy-details";
            this.detailLights.push(...prepareTownArt(art.group));
            art.setActive(true);
            this.details = art;
            this.group.add(art.group);
          }
          if (map) {
            map.channel = 1;
            map.flipY = false;
            map.colorSpace = THREE.SRGBColorSpace;
            map.anisotropy = 4;
            this.lightmap = map;
          }
          decor.group.traverse((node) => {
            if (!(node instanceof THREE.Mesh)) return;
            const baked = !!map && !!node.geometry.getAttribute("uv1");
            for (const m of [node.material].flat()) {
              if (!(m instanceof THREE.MeshStandardMaterial)) continue;
              if (baked) {
                m.lightMap = map;
                m.lightMapIntensity = LIGHTMAP_GAIN;
                m.needsUpdate = true;
                this.baked.push(m);
              }
              if (m.name === "Cotton candy") {
                m.color.set(SEASON_PALETTE[this.season].canopy);
                this.canopies.push(m);
              }
              if (m.name === "Shop window") {
                m.emissive.set(this.frost ? "#ffd3a1" : TOWN_NIGHT_PALETTE.window);
                this.windows.push(m);
              }
            }
          });
          // Whatever of the model stands between the game camera and the player opens up (sight-line.ts).
          sightLine.veil(decor.group);
          if (art) sightLine.veil(art.group);
          // The island's trees and gumdrops wear the town's own materials, found here once it has loaded.
          const named = new Map<string, THREE.MeshStandardMaterial>();
          decor.group.traverse((node) => {
            if (node instanceof THREE.Mesh)
              for (const m of [node.material].flat())
                if (m instanceof THREE.MeshStandardMaterial && !named.has(m.name)) named.set(m.name, m);
          });
          const islandCanopy = this.island.dress(townIsland(), (name) => named.get(name) ?? null);
          if (islandCanopy) {
            islandCanopy.color.set(SEASON_PALETTE[this.season].canopy);
            this.canopies.push(islandCanopy);
          }
          decor.setActive(true);
          this.decor = decor;
          this.group.add(decor.group);
          // In place at last: the model's wide faces (its base, its paths) are cut into strips, to follow the bend of the game's world.
          worldBend.tessellate(decor.group);
          if (art) worldBend.tessellate(art.group);
          this.setDaylight(this.day);
          this.onLoaded();
        })
        .catch(() => {
          this.loading = null;
        });
    }
  }

  private ensureNightLightmap(): void {
    if (
      !this.group.visible ||
      this.day.night <= 0 ||
      !this.nightLightmapUrl ||
      this.nightLightmap ||
      this.nightLoading ||
      this.disposed
    )
      return;
    this.nightLoading = new THREE.TextureLoader()
      .loadAsync(this.nightLightmapUrl)
      .then((map) => {
        if (this.disposed) {
          map.dispose();
          return;
        }
        map.channel = 1;
        map.flipY = false;
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = 4;
        this.nightLightmap = map;
        this.setDaylight(this.day);
        this.onLoaded();
      })
      .catch(() => {
        this.nightLoading = null;
      });
  }

  /** Time of day: the baked bounce light fades at night while windows, lamps and the statue light up. */
  setDaylight(day: Daylight): void {
    this.day = day;
    this.night.value = day.night;
    this.atmosphere.setNight(day.night);
    lightTownArt(this.detailLights, day.night);
    this.ensureNightLightmap();
    const nightMap = day.night > 0.5 ? this.nightLightmap : null;
    // Snow under the night's blue light turns brighter than the baked town, which knows no season: the island's snow
    // dims with the night to keep the seam (Astra's review of B4; the town's baked light barely shows at night).
    this.island.setSnowNight(this.season === "frost" ? day.night : 0);
    for (const m of this.baked) {
      const map = nightMap ?? this.lightmap;
      if (m.lightMap !== map) {
        m.lightMap = map;
        m.needsUpdate = true;
      }
      m.lightMapIntensity = LIGHTMAP_GAIN * (nightMap ? 0.35 + 0.65 * (day.night - 0.5) * 2 : day.bakedGain);
    }
    for (const m of this.windows) m.emissiveIntensity = day.night * 1.8;
    this.statueLight.intensity = day.night * 0.04;
    this.applyNightCost();
  }

  private applyNightCost(): void {
    const visible = !this.eco && this.day.night > 0.02;
    this.statueLight.visible = visible;
    for (const pool of this.lampPools) pool.visible = visible;
  }
  setEco(eco: boolean): void {
    if (eco !== this.eco) {
      this.eco = eco;
      this.atmosphere.setEco(eco);
      this.applyNightCost();
    }
  }
  private season: Season = "strawberry";
  private readonly canopies: THREE.MeshStandardMaterial[] = [];
  /** The island's meadows and the town's cotton-candy canopies take the season's colours. */
  setSeason(season: Season): void {
    if (this.season === season) return;
    this.season = season;
    this.island.setSeason(season);
    for (const m of this.canopies) m.color.set(SEASON_PALETTE[season].canopy);
    this.setDaylight(this.day);
  }
  get currentSeason(): Season {
    return this.season;
  }
  setFrost(active: boolean): void {
    if (this.frost === active) return;
    this.frost = active;
    for (const m of this.windows) m.emissive.set(active ? "#ffd3a1" : TOWN_NIGHT_PALETTE.window);
  }
  nightAtmosphere(): { swarms: number; fireflies: number; chimneys: number } {
    return this.group.visible ? this.atmosphere.state() : { swarms: 0, fireflies: 0, chimneys: 0 };
  }
  nightEffects(): { pointLights: number; lampPools: number } {
    return {
      pointLights: Number(this.group.visible && this.statueLight.visible && this.statueLight.intensity > 0),
      lampPools: this.group.visible ? this.lampPools.filter((pool) => pool.visible).length : 0,
    };
  }

  isLoaded(): boolean {
    return !!this.decor;
  }
  setFestival(active: boolean) {
    this.atmosphere.setFestival(active);
  }
  fireflies() {
    return this.group.visible
      ? this.atmosphere.targets().map((f) => ({ ...f, x: f.x * TOWN_SCALE, y: f.y * TOWN_SCALE, z: f.z * TOWN_SCALE }))
      : [];
  }

  /** `light` points from the scene towards the key light. */
  update(simTime: number, reduced: boolean, _light: THREE.Vector3): void {
    if (!this.group.visible) return;
    this.atmosphere.update(simTime, reduced);
    if (this.shaken.length) {
      const age = simTime - this.shakeStart;
      if (reduced || age > 1) this.restoreCanopy();
      else
        for (const s of this.shaken) {
          const w = Math.sin(age * 30) * Math.exp(-age * 5);
          for (const i of s.indices)
            s.attribute.setXYZ(i, s.base[i * 3]! + s.dx * w, s.base[i * 3 + 1]!, s.base[i * 3 + 2]! + s.dz * w);
          s.attribute.needsUpdate = true;
        }
    }
    if (reduced) return;
    this.flowTime.value = simTime;
    this.placeDroplets(simTime);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    probeField.setActive(false);
    sightLine.unveil(this.group);
    this.atmosphere.dispose();
    this.island.dispose();
    this.decor?.dispose();
    this.details?.dispose();
    this.lightmap?.dispose();
    this.nightLightmap?.dispose();
    this.detailLights.length = 0;
    for (const mesh of this.owned) {
      mesh.geometry.dispose();
      for (const m of [mesh.material].flat()) m.dispose();
    }
    this.group.removeFromParent();
    this.group.clear();
  }
}
const JETS = TOWN_ART.fountain.jets,
  DROPS = 48;
