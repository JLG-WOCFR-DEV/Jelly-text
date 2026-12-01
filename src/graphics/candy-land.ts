import * as THREE from "three/webgpu";
import { uniform } from "three/tsl";
import { riverMaterial } from "./water-material.ts";
import { CANDY } from "../physics/candy-layout.ts";
import { loadSalon, type SalonDecor } from "./salon.ts";
import { daylight, type Daylight } from "./daylight.ts";

const LIGHTMAP_GAIN = 2 * 1.1;
type BakedUrls = { day: string; night: string };

/**
 * The candy-river diorama: the Blender model (src/assets/candy.glb, loaded on first use) and
 * the rose water flowing down its canal. The ripples move on the simulation clock, so pause and
 * replay freeze and repeat them like the physics current.
 */
export class CandyLand {
  readonly group = new THREE.Group();
  private decor: SalonDecor | null = null;
  private loading: Promise<void> | null = null;
  private readonly flowTime = uniform(0);
  private readonly water: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshPhysicalNodeMaterial>;
  private readonly ground: THREE.Mesh<THREE.CircleGeometry, THREE.MeshStandardNodeMaterial>;
  private active = false;
  private disposed = false;
  private readonly url: string;
  private readonly onLoaded: () => void;
  private readonly maps: BakedUrls | undefined;
  private day: Daylight = daylight(undefined);
  private lightmap: THREE.Texture | null = null;
  private nightLightmap: THREE.Texture | null = null;
  private nightLoading: Promise<void> | null = null;
  private readonly baked: THREE.MeshStandardMaterial[] = [];
  private readonly globes: THREE.Mesh[] = [];
  private readonly globeGeometry = new THREE.SphereGeometry(CANDY.post.cap * 0.75 * 1.13, 16, 12);
  private readonly globeMaterial = new THREE.MeshStandardNodeMaterial({
    color: "#fff2d9",
    emissive: "#ffb25c",
    emissiveIntensity: 0,
    roughness: 0.32,
  });

  constructor(url: string, onLoaded: () => void = () => {}, maps?: BakedUrls) {
    this.url = url;
    this.onLoaded = onLoaded;
    this.maps = maps;
    this.group.name = "jelly-candy";
    this.group.visible = false;
    const { river, base } = CANDY;
    const geometry = new THREE.PlaneGeometry(river.hx * 2, base.hz * 2, 1, 1).rotateX(-Math.PI / 2);
    const material = riverMaterial(this.flowTime, {
      speed: river.flow,
      bounds: [{ x0: -river.hx, x1: river.hx, z0: -base.hz, z1: base.hz }],
    });
    this.water = new THREE.Mesh(geometry, material);
    this.water.name = "candy-river";
    this.water.position.y = river.level;
    this.water.renderOrder = 2;
    this.water.receiveShadow = true;
    // A plain sugared-cream ground, like the reference, instead of the veined studio tabletop.
    this.ground = new THREE.Mesh(
      new THREE.CircleGeometry(4, 64).rotateX(-Math.PI / 2),
      new THREE.MeshStandardNodeMaterial({ color: "#efdfc7", roughness: 0.95 }),
    );
    this.ground.name = "candy-ground";
    this.ground.position.y = -0.0004;
    this.ground.receiveShadow = true;
    this.group.add(this.water, this.ground);
    for (const [x, z] of CANDY.posts) {
      const globe = new THREE.Mesh(this.globeGeometry, this.globeMaterial);
      globe.name = "candy-lamp-glow";
      globe.position.set(x, base.top + CANDY.post.height + CANDY.post.cap + CANDY.post.cap * 0.75, z);
      globe.visible = false;
      this.globes.push(globe);
      this.group.add(globe);
    }
  }

  /** Shows or hides the diorama; the first showing loads the model. */
  setActive(active: boolean): void {
    this.active = active && !this.disposed;
    this.group.visible = this.active;
    this.ensureNightMap();
    if (this.active && !this.decor && !this.loading) {
      const map = this.maps
        ? new THREE.TextureLoader().loadAsync(this.maps.day).catch(() => null)
        : Promise.resolve(null);
      this.loading = Promise.all([loadSalon(this.url).catch(() => null), map])
        .then(([decor, map]) => {
          if (this.disposed || !decor) {
            decor?.dispose();
            map?.dispose();
            this.loading = null;
            return;
          }
          if (map) {
            this.prepareMap(map);
            this.lightmap = map;
          }
          decor.group.name = "jelly-candy-model";
          // The grey studio reflections would wash out the sugar colours.
          decor.group.traverse((node) => {
            if (node instanceof THREE.Mesh)
              for (const m of [node.material].flat()) {
                if ("envMapIntensity" in m) (m as THREE.MeshStandardMaterial).envMapIntensity = 0.5;
                if (map && node.geometry.getAttribute("uv1") && m instanceof THREE.MeshStandardMaterial) {
                  m.lightMap = map;
                  m.needsUpdate = true;
                  this.baked.push(m);
                }
              }
          });
          decor.setActive(true);
          this.decor = decor;
          this.group.add(decor.group);
          this.setDaylight(this.day);
          this.onLoaded();
        })
        .catch(() => {
          this.loading = null;
        });
    }
  }

  isLoaded(): boolean {
    return !!this.decor;
  }

  private prepareMap(map: THREE.Texture): void {
    map.channel = 1;
    map.flipY = false;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
  }
  private ensureNightMap(): void {
    if (!this.active || this.disposed || this.day.night <= 0 || !this.maps || this.nightLoading || this.nightLightmap)
      return;
    this.nightLoading = new THREE.TextureLoader()
      .loadAsync(this.maps.night)
      .then((map) => {
        if (this.disposed) {
          map.dispose();
          return;
        }
        this.prepareMap(map);
        this.nightLightmap = map;
        this.setDaylight(this.day);
        this.onLoaded();
      })
      .catch(() => {
        this.nightLoading = null;
      });
  }
  setDaylight(day: Daylight): void {
    this.day = day;
    this.ensureNightMap();
    const night = day.night > 0.5 ? this.nightLightmap : null;
    for (const m of this.baked) {
      const map = night ?? this.lightmap;
      if (m.lightMap !== map) {
        m.lightMap = map;
        m.needsUpdate = true;
      }
      m.lightMapIntensity = LIGHTMAP_GAIN * (night ? 0.35 + 0.65 * (day.night - 0.5) * 2 : day.bakedGain);
    }
    for (const globe of this.globes) globe.visible = day.night > 0.02;
    this.globeMaterial.emissiveIntensity = day.night * 3;
  }
  lightmapState(): { baked: boolean; nightMap: boolean; globes: number } {
    return {
      baked: this.baked.length > 0,
      nightMap: !!this.nightLightmap && this.baked.some((m) => m.lightMap === this.nightLightmap),
      globes: this.active ? this.globes.filter((g) => g.visible).length : 0,
    };
  }

  update(simTime: number, reduced: boolean): void {
    if (!reduced) this.flowTime.value = simTime;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.decor?.dispose();
    this.lightmap?.dispose();
    this.nightLightmap?.dispose();
    this.globeGeometry.dispose();
    this.globeMaterial.dispose();
    this.water.geometry.dispose();
    this.water.material.dispose();
    this.ground.geometry.dispose();
    this.ground.material.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }
}
