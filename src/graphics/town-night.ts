import * as THREE from "three/webgpu";
import { cameraPosition, dot, float, max, normalWorld, normalize, positionWorld, uniform } from "three/tsl";
import { TOWN } from "../physics/town-layout.ts";
import { TOWN_ART, garlandCandyPosition } from "../physics/town-art.ts";

/** Plan-space paths: each little swarm wanders as a group, with its own loose orbit. */
const SWARMS = [
  { x: 0.34, y: 0.15, z: -0.15, rx: 0.045, rz: 0.1 },
  { x: -0.12, y: 0.14, z: 0.24, rx: 0.035, rz: 0.09 },
  { x: -0.34, y: 0.17, z: 0.07, rx: 0.07, rz: 0.045 },
  { x: 0.49, y: 0.16, z: 0.06, rx: 0.065, rz: 0.055 },
  { x: -0.38, y: 0.19, z: -0.23, rx: 0.055, rz: 0.065 },
] as const;
const PER_SWARM = 9,
  ECO_PER_SWARM = 3;
export const TOWN_NIGHT_PALETTE = Object.freeze({
  turquoise: 0x70f2df,
  pink: 0xff85cf,
  ember: 0xffb4e1,
  window: 0xa6f3e8,
});
export const townLampTint = (index: number): number =>
  index % 2 === 0 ? TOWN_NIGHT_PALETTE.turquoise : TOWN_NIGHT_PALETTE.pink;

// Match the existing striped chimneys authored by candy_kit.house; no model rebuild is needed.
const CHIMNEYS = TOWN.buildings
  .filter((b) => b.kind === "house" || b.kind === "tea")
  .map((b) => {
    const tea = b.kind === "tea";
    return {
      x: b.x + b.w * (tea ? -0.34 : 0.22),
      z: b.z + b.d * (tea ? -0.34 : -0.2),
      y: TOWN.base.top + b.h + TOWN.roofRise * (tea ? 0.32 : 0.4) + 0.045 + 0.009,
    };
  });
const SOURCES = [
  ...TOWN.lamps.map((l, i) => ({
    x: l.x,
    y: TOWN.base.top + l.height + l.globe,
    z: l.z,
    radius: 0.041,
    tint: townLampTint(i),
  })),
  ...CHIMNEYS.map((c) => ({ ...c, radius: 0.022, tint: TOWN_NIGHT_PALETTE.pink })),
  ...Array.from({ length: TOWN_ART.garland.candyCount }, (_, i) => {
    const [x, y, z] = garlandCandyPosition(i);
    return { x, y, z, radius: 0.024, tint: townLampTint(i) };
  }),
];

/** Four instanced draws, no new light or texture. All movement uses accepted simulation time. */
export class TownNight {
  readonly group = new THREE.Group();
  private readonly strength = uniform(0);
  private readonly geometry = new THREE.SphereGeometry(1, 10, 8);
  private readonly haloMaterial = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  private readonly coreMaterial = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  private readonly sources: THREE.InstancedMesh;
  private readonly hearths: THREE.InstancedMesh;
  private readonly motes: THREE.InstancedMesh;
  private readonly halos: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly tint = new THREE.Color();
  private night = 0;
  private eco = false;
  private reduced = false;
  private time = 0;
  private disposed = false;
  private festival = false;
  setFestival(active: boolean) {
    if (this.festival === active) return;
    this.festival = active;
    this.place(this.time);
  }
  private perSwarm() {
    return this.eco ? ECO_PER_SWARM : PER_SWARM * (this.festival ? 2 : 1);
  }
  private flies: { id: string; x: number; y: number; z: number }[] = [];
  targets() {
    return this.group.visible ? this.flies : [];
  }

  constructor() {
    this.group.name = "town-night-atmosphere";
    this.group.visible = false;
    // A sphere's facing term makes a soft, camera-independent halo with normal depth occlusion.
    const facing = max(dot(normalWorld, normalize(cameraPosition.sub(positionWorld))), 0);
    this.haloMaterial.opacityNode = facing.pow(3).mul(this.strength).mul(0.65);
    this.coreMaterial.opacityNode = float(0.95).mul(this.strength);
    this.sources = this.instances(SOURCES.length, this.haloMaterial, "town-light-halos");
    this.hearths = this.instances(CHIMNEYS.length, this.coreMaterial, "town-chimney-embers");
    const capacity = SWARMS.length * PER_SWARM * 2 + CHIMNEYS.length * 2;
    this.motes = this.instances(capacity, this.coreMaterial, "town-firefly-cores");
    this.halos = this.instances(capacity, this.haloMaterial, "town-firefly-halos");
    this.place(0);
  }

  private instances(count: number, material: THREE.Material, name: string): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(this.geometry, material, count);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(mesh);
    return mesh;
  }

  private at(
    mesh: THREE.InstancedMesh,
    index: number,
    x: number,
    y: number,
    z: number,
    radius: number,
    tint: number,
    energy = 1,
  ): void {
    this.matrix.makeScale(radius, radius, radius).setPosition(x, y, z);
    mesh.setMatrixAt(index, this.matrix);
    mesh.setColorAt(index, this.tint.setHex(tint).multiplyScalar(energy));
  }

  private place(time: number): void {
    const glowTime = this.reduced ? 0 : time;
    SOURCES.forEach((s, i) => {
      const lamp = i < TOWN.lamps.length;
      const chimney = i >= TOWN.lamps.length && i < TOWN.lamps.length + CHIMNEYS.length;
      const breath = chimney ? 0.9 + 0.06 * Math.sin(glowTime * 2.1 + i) + 0.04 * Math.sin(glowTime * 3.7 + i * 2) : 1;
      this.at(this.sources, i, s.x, s.y, s.z, s.radius, s.tint, (lamp ? 1.6 : 1.3) * breath);
    });
    CHIMNEYS.forEach((c, i) =>
      this.at(
        this.hearths,
        i,
        c.x,
        c.y - 0.003,
        c.z,
        0.005,
        TOWN_NIGHT_PALETTE.ember,
        2.1 + 0.2 * Math.sin(glowTime * 2.1 + i),
      ),
    );
    let index = 0;
    this.flies = [];
    const count = this.perSwarm();
    SWARMS.forEach((s, swarm) => {
      // Tiny, slow moving points remain readable with reduced motion: the group glides
      // across the scenery, without local flutter, vertical bobbing or light pulses.
      const drift = time * (this.reduced ? 0.65 : 1) * (0.12 + swarm * 0.013) + swarm * 2.4;
      const cx = s.x + Math.sin(drift) * s.rx,
        cz = s.z + Math.cos(drift * 0.83) * s.rz;
      for (let fly = 0; fly < count; fly++, index++) {
        const seed = swarm * 11.7 + fly * 2.39996,
          orbit = (this.reduced ? 0 : time) * (0.38 + fly * 0.017) + seed;
        const spread = 0.012 + (fly % 4) * 0.008;
        const x = cx + Math.cos(orbit) * spread,
          z = cz + Math.sin(orbit * 0.91) * spread;
        const y =
          s.y + (this.reduced ? 0 : Math.sin(drift * 0.7) * 0.022 + Math.sin(orbit * 1.13) * 0.017) + (fly % 3) * 0.009;
        // Slow, overlapping breathing: a cluster never blinks as one flashing light.
        const pulse = this.reduced ? 0.8 : 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(time * (1.05 + fly * 0.027) + seed));
        const tint = (fly + swarm) % 4 === 0 ? TOWN_NIGHT_PALETTE.pink : TOWN_NIGHT_PALETTE.turquoise;
        this.flies.push({ id: `${swarm}-${fly}`, x, y, z });
        this.at(this.motes, index, x, y, z, 0.0016 * (0.8 + pulse * 0.2), tint, 2.4 * pulse);
        this.at(this.halos, index, x, y, z, 0.0085, tint, 1.6 * pulse);
      }
    });
    if (!this.eco && !this.reduced)
      CHIMNEYS.forEach((c, chimney) => {
        for (let spark = 0; spark < 2; spark++, index++) {
          const phase = (time * 0.18 + spark * 0.5 + chimney * 0.137) % 1;
          const x = c.x + Math.sin(time * 0.6 + chimney) * phase * 0.012,
            y = c.y + 0.006 + phase * 0.041;
          const z = c.z + Math.cos(time * 0.43 + chimney) * phase * 0.009;
          const pulse = Math.sin(phase * Math.PI);
          this.at(this.motes, index, x, y, z, 0.0011, TOWN_NIGHT_PALETTE.ember, 1.6 * pulse);
          this.at(this.halos, index, x, y, z, 0.005, TOWN_NIGHT_PALETTE.pink, pulse);
        }
      });
    this.motes.count = this.halos.count = index;
    this.sources.count = this.eco ? TOWN.lamps.length : SOURCES.length;
    this.hearths.visible = !this.eco;
    for (const mesh of [this.sources, this.hearths, this.motes, this.halos]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  setNight(night: number): void {
    this.night = Math.max(0, Math.min(1, night));
    this.strength.value = this.night;
    this.group.visible = !this.disposed && this.night > 0.08;
  }

  setEco(eco: boolean): void {
    if (eco === this.eco) return;
    this.eco = eco;
    this.place(this.time);
  }

  update(simTime: number, reduced: boolean): void {
    if (!this.group.visible || this.disposed || (this.time === simTime && this.reduced === reduced)) return;
    this.time = simTime;
    this.reduced = reduced;
    this.place(simTime);
  }

  state(): { swarms: number; fireflies: number; chimneys: number } {
    const visible = this.group.visible;
    return {
      swarms: visible ? SWARMS.length : 0,
      fireflies: visible ? this.flies.length : 0,
      chimneys: visible && !this.eco ? CHIMNEYS.length : 0,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.visible = false;
    for (const mesh of [this.sources, this.hearths, this.motes, this.halos]) mesh.dispose();
    this.geometry.dispose();
    this.haloMaterial.dispose();
    this.coreMaterial.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }
}
