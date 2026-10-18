import * as THREE from "three/webgpu";
import { attribute, cameraPosition, color, dot, float, max, mix, normalize, normalWorld, positionWorld, pow, sin, smoothstep, uniform, vec3 } from "three/tsl";
import { LETTER } from "../constants.ts";
import { mascotRestPoint, mascotShapeBounds, sdMascotUnit } from "../sdf/mascot-shapes.ts";
import { TOWN, TOWN_SCALE } from "../physics/town-layout.ts";
import { loadSalon, type SalonDecor } from "./salon.ts";
import { probeField, type ProbeData } from "./irradiance-probes.ts";
import { daylight, type Daylight } from "./daylight.ts";

/** Baked irradiance is stored at half scale (scripts/bake-town.py); this restores it and sets its weight against the live lights. */
const LIGHTMAP_GAIN = 2 * 1.1;

const vec3Uniform = () => uniform(new THREE.Vector3(.5, .8, .3)), floatUniform = () => uniform(0);
type Vec3Uniform = ReturnType<typeof vec3Uniform>; type FloatUniform = ReturnType<typeof floatUniform>;

/** Local thickness of the ghost along the inward normal, metres, from its own distance field. */
function ghostThickness(point: readonly number[], normal: readonly number[], scale: number): number {
  const unit = point.map(value => value / LETTER.height);
  let inside = false;
  for (let t = .02; t < 2.6; t += .03) {
    const d = sdMascotUnit(unit[0]! - normal[0]! * t, unit[1]! - normal[1]! * t, unit[2]! - normal[2]! * t, "ghost");
    if (d < 0) inside = true;
    else if (inside) return t * LETTER.height * scale;
  }
  return 2.6 * LETTER.height * scale;
}

/**
 * The glowing barley-sugar ghost on the fountain. Subsurface scattering is approximated in the
 * shader, with no extra pass: light coming from behind passes through the thin parts (ears, edges)
 * as a warm glow, a wrapped diffuse softens the terminator, and the dense core keeps a faint inner light.
 */
export function createGhostStatue(scale: number, lightDirection: Vec3Uniform, glowTime: FloatUniform, night: FloatUniform = floatUniform()): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(1, 96, 72);
  const position = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = mascotRestPoint(position.getX(i), position.getY(i), position.getZ(i), "ghost");
    position.setXYZ(i, x * scale, y * scale, z * scale);
  }
  geometry.computeVertexNormals();
  const normals = geometry.attributes.normal as THREE.BufferAttribute;
  const thickness = new Float32Array(position.count);
  let thickest = 1e-6;
  for (let i = 0; i < position.count; i++) {
    const p = [position.getX(i) / scale, position.getY(i) / scale, position.getZ(i) / scale];
    thickness[i] = ghostThickness(p, [normals.getX(i), normals.getY(i), normals.getZ(i)], scale);
    thickest = Math.max(thickest, thickness[i]!);
  }
  for (let i = 0; i < thickness.length; i++) thickness[i] = Math.min(1, thickness[i]! / thickest);
  geometry.setAttribute("thickness", new THREE.BufferAttribute(thickness, 1));

  const material = new THREE.MeshPhysicalNodeMaterial({ roughness: .22, clearcoat: .9, clearcoatRoughness: .1 });
  const thick = attribute<"float">("thickness", "float");
  const N = normalWorld, V = normalize(cameraPosition.sub(positionWorld)), L = normalize(lightDirection);
  // Back-lit transmission through thin parts (distorted by the normal), the classic fast SSS term.
  const through = pow(max(dot(V, L.add(N.mul(.35)).negate()), 0), float(3)).mul(float(1).sub(thick).pow(1.5));
  const wrap = max(dot(N, L).add(.55).div(1.55), 0);
  const inner = float(1).sub(thick.mul(.6)).mul(float(.55).add(sin(glowTime.mul(.9)).mul(.1)));
  // Light scattered back out near the silhouette, where the sugar is thin: a warm halo from any view.
  const halo = pow(float(1).sub(max(dot(N, V), 0)), float(2.2)).mul(float(1).sub(thick).pow(.8));
  material.colorNode = mix(color("#ffd3e2"), color("#f2679c"), thick).mul(wrap.mul(.5).add(.35));
  const day = color("#ffb27a").mul(through.mul(3.2)).add(color("#ffa08c").mul(halo.mul(1.25))).add(color("#ff5c9e").mul(inner));
  // At night a light inside the sugar: it escapes where the sugar is thin (ears, rim, the flared hem)
  // and glows deep pink in the dense core, slowly breathing. Bright enough to bloom and light the square.
  const breath = float(.9).add(sin(glowTime.mul(.7)).mul(.1));
  const glow = color("#ff6fae").mul(float(1).sub(thick).pow(1.2).mul(1.9)).add(color("#ff2f7f").mul(float(1).sub(thick.mul(.5)).mul(.6))).add(color("#ffa98a").mul(halo.mul(.9)));
  material.emissiveNode = day.add(glow.mul(breath).mul(night));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "ghost-statue"; mesh.castShadow = true; mesh.receiveShadow = false;
  return mesh;
}

/**
 * The mini-town: the Blender model (src/assets/town.glb, loaded on first use) lit by its baked
 * lightmap (sky occlusion and coloured bounces from Cycles, on the second UV set), its rose river
 * flowing along the S, the fountain's still water and droplets, and the glowing ghost statue.
 * Animations run on the simulation clock; reduced motion freezes them.
 */
export class TownLand {
  readonly group = new THREE.Group();
  private decor: SalonDecor | null = null;
  private loading: Promise<void> | null = null;
  private readonly flowTime = floatUniform();
  private readonly glowTime = floatUniform();
  private readonly lightDirection = vec3Uniform();
  private readonly owned: THREE.Mesh[] = [];
  private readonly droplets: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private disposed = false;
  private readonly url: string;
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
  private readonly night = floatUniform();
  private readonly lampGlobes: THREE.Mesh[] = [];
  private readonly lampPools: THREE.Mesh[] = [];
  private eco = false;
  private readonly statueLight = new THREE.PointLight("#ff8fbd", 0, 1.1, 2);
  private day: Daylight = daylight(undefined);

  constructor(url: string, baked: { lightmap?: string; nightLightmap?: string; probes?: () => Promise<ProbeData> } = {}, onLoaded: () => void = () => {}) {
    this.url = url; this.lightmapUrl = baked.lightmap ?? null; this.loadProbes = baked.probes ?? null; this.onLoaded = onLoaded;
    this.nightLightmapUrl = baked.nightLightmap ?? null;
    this.group.visible = false;
    // Everything below is authored in plan units (like the Blender model); the group makes it playable size.
    this.group.name = "jelly-town"; this.group.visible = false; this.group.scale.setScalar(TOWN_SCALE);
    const plan = positionWorld.div(TOWN_SCALE);
    const { river, fountain, base } = TOWN;
    for (const segment of river.segments) {
      const along = segment.flow[0] !== 0 ? "x" : "z";
      const material = new THREE.MeshPhysicalNodeMaterial({ roughness: .1, clearcoat: .6, clearcoatRoughness: .08, transparent: true, depthWrite: false });
      const coord = along === "x" ? plan.x.mul(segment.flow[0]) : plan.z.mul(segment.flow[1]);
      const across = along === "x" ? plan.z : plan.x;
      const flow = this.flowTime.mul(river.speed);
      const a = sin(coord.sub(flow).mul(46).add(across.mul(11))), b = sin(coord.sub(flow.mul(1.3)).mul(29).sub(across.mul(17)).add(1.7));
      const ripple = a.add(b).mul(.25).add(.5), glint = pow(ripple, float(14));
      material.colorNode = mix(color("#e8628c"), color("#ff9cc0"), ripple.mul(.35)).add(glint.mul(.18));
      material.opacityNode = float(.74).add(glint.mul(.1));
      this.addOwned(new THREE.PlaneGeometry(segment.x1 - segment.x0, segment.z1 - segment.z0).rotateX(-Math.PI / 2), material,
        [(segment.x0 + segment.x1) / 2, river.level, (segment.z0 + segment.z1) / 2], "town-river", 2);
    }
    // The fountain pool: still water rippled by the falling droplets.
    const pool = new THREE.MeshPhysicalNodeMaterial({ roughness: .08, clearcoat: .7, transparent: true, depthWrite: false });
    const r = plan.xz.sub(vec3(fountain.x, 0, fountain.z).xz).length();
    const rings = sin(r.mul(260).sub(this.flowTime.mul(9))).mul(.5).add(.5).mul(smoothstep(.02, .09, r));
    pool.colorNode = mix(color("#f07aa0"), color("#ffb0cc"), rings.mul(.3));
    pool.opacityNode = float(.7);
    this.addOwned(new THREE.CircleGeometry(fountain.radius - fountain.rimThickness, 64).rotateX(-Math.PI / 2), pool, [fountain.x, fountain.level, fountain.z], "town-fountain-water", 2);
    this.addOwned(new THREE.CircleGeometry(8, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardNodeMaterial({ color: "#efdfc7", roughness: .95 }), [0, -.0004, 0], "town-ground", 0, true);
    // Statue on the pedestal, its base resting on the pedestal top.
    const statue = createGhostStatue(fountain.statueScale, this.lightDirection, this.glowTime, this.night);
    const bottom = mascotShapeBounds("ghost").min[1] * LETTER.height * fountain.statueScale;
    statue.position.set(fountain.x, base.top + fountain.pedestal.height - bottom - .002, fountain.z);
    this.group.add(statue); this.owned.push(statue);
    // The statue's night glow reaches the square: one shadowless light, dark by day.
    this.statueLight.position.set(fountain.x, base.top + fountain.pedestal.height + .05, fountain.z);
    this.statueLight.name = "town-statue-glow"; this.group.add(this.statueLight);
    // Street lamps: their sugar globes light up at night, with a warm pool of light on the ground.
    for (const lamp of TOWN.lamps) {
      const globe = new THREE.Mesh(new THREE.SphereGeometry(lamp.globe * 1.12, 20, 14), new THREE.MeshStandardNodeMaterial({ color: "#fff3df", emissive: "#ffc27a", emissiveIntensity: 0, roughness: .4 }));
      globe.name = "town-lamp-glow"; globe.position.set(lamp.x, base.top + lamp.height + lamp.globe, lamp.z); globe.visible = false;
      this.group.add(globe); this.owned.push(globe); this.lampGlobes.push(globe);
      const pool = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const reach = plan.xz.sub(vec3(lamp.x, 0, lamp.z).xz).length().div(.075);
      pool.colorNode = color("#ffb25c").mul(float(1).sub(smoothstep(0, 1, reach)).pow(2).mul(this.night).mul(.18));
      this.lampPools.push(this.addOwned(new THREE.CircleGeometry(.075, 32).rotateX(-Math.PI / 2), pool, [lamp.x, base.top + .0015, lamp.z], "town-lamp-pool", 3));
    }
    // Droplets arcing from the statue's crown into the pool.
    this.droplets = new THREE.InstancedMesh(new THREE.SphereGeometry(.0028, 8, 6), new THREE.MeshStandardNodeMaterial({ color: "#ff9cc2", roughness: .15, transparent: true, opacity: .85 }), DROPS);
    this.droplets.name = "town-fountain-droplets"; this.droplets.frustumCulled = false;
    this.group.add(this.droplets); this.owned.push(this.droplets);
    this.placeDroplets(0);
  }

  private addOwned(geometry: THREE.BufferGeometry, material: THREE.Material, at: readonly number[], name: string, order: number, receive = false): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name; mesh.position.set(at[0]!, at[1]!, at[2]!); mesh.renderOrder = order; mesh.receiveShadow = receive || order === 2;
    this.group.add(mesh); this.owned.push(mesh);
    return mesh;
  }

  private placeDroplets(time: number): void {
    const { fountain, base } = TOWN;
    const crown = base.top + fountain.pedestal.height + .072 * fountain.statueScale * .92;
    for (let i = 0; i < DROPS; i++) {
      const jet = i % JETS, phase = ((time * .9 + Math.floor(i / JETS) / (DROPS / JETS)) % 1);
      const angle = jet / JETS * Math.PI * 2, reach = fountain.radius * .62;
      const x = fountain.x + Math.cos(angle) * reach * phase, z = fountain.z + Math.sin(angle) * reach * phase;
      const y = crown + .03 * phase - (crown + .03 - fountain.level) * phase * phase;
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
      const lightmap = this.lightmapUrl ? new THREE.TextureLoader().loadAsync(this.lightmapUrl).catch(() => null) : Promise.resolve(null);
      const probes = this.loadProbes ? this.loadProbes().catch(() => null) : Promise.resolve(null);
      this.loading = Promise.all([loadSalon(this.url), lightmap, probes]).then(([decor, map, field]) => {
        if (this.disposed) { decor.dispose(); map?.dispose(); return; }
        this.probes = !!field && probeField.load(field, TOWN_SCALE); probeField.setActive(this.probes && this.group.visible);
        decor.group.name = "jelly-town-model";
        if (map) { map.channel = 1; map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; this.lightmap = map; }
        decor.group.traverse(node => {
          if (!(node instanceof THREE.Mesh)) return;
          const baked = !!map && !!node.geometry.getAttribute("uv1");
          for (const m of [node.material].flat()) {
            if (!(m instanceof THREE.MeshStandardMaterial)) continue;
            if (baked) { m.lightMap = map; m.lightMapIntensity = LIGHTMAP_GAIN; m.needsUpdate = true; this.baked.push(m); }
            if (m.name === "Shop window") { m.emissive.set("#ffb866"); this.windows.push(m); }
          }
        });
        decor.setActive(true); this.decor = decor; this.group.add(decor.group); this.setDaylight(this.day); this.onLoaded();
      }).catch(() => { this.loading = null; });
    }
  }

  private ensureNightLightmap(): void {
    if (!this.group.visible || this.day.night <= 0 || !this.nightLightmapUrl || this.nightLightmap || this.nightLoading || this.disposed) return;
    this.nightLoading = new THREE.TextureLoader().loadAsync(this.nightLightmapUrl).then(map => {
      if (this.disposed) { map.dispose(); return; }
      map.channel = 1; map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
      this.nightLightmap = map; this.setDaylight(this.day); this.onLoaded();
    }).catch(() => { this.nightLoading = null; });
  }

  /** Time of day: the baked bounce light fades at night while windows, lamps and the statue light up. */
  setDaylight(day: Daylight): void {
    this.day = day; this.night.value = day.night;
    this.ensureNightLightmap();
    const nightMap = day.night > .5 ? this.nightLightmap : null;
    for (const m of this.baked) {
      const map = nightMap ?? this.lightmap;
      if (m.lightMap !== map) { m.lightMap = map; m.needsUpdate = true; }
      m.lightMapIntensity = LIGHTMAP_GAIN * (nightMap ? .35 + .65 * (day.night - .5) * 2 : day.bakedGain);
    }
    for (const m of this.windows) m.emissiveIntensity = day.night * 1.8;
    for (const globe of this.lampGlobes) { globe.visible = day.night > .02; (globe.material as THREE.MeshStandardNodeMaterial).emissiveIntensity = day.night * 3; }
    this.statueLight.intensity = day.night * .04;
    this.applyNightCost();
  }

  private applyNightCost(): void {
    const visible = !this.eco && this.day.night > .02;
    this.statueLight.visible = visible;
    for (const pool of this.lampPools) pool.visible = visible;
  }
  setEco(eco: boolean): void { if (eco !== this.eco) { this.eco=eco; this.applyNightCost(); } }
  nightEffects(): {pointLights:number;lampPools:number} {
    return {pointLights:Number(this.group.visible && this.statueLight.visible && this.statueLight.intensity > 0),lampPools:this.group.visible ? this.lampPools.filter(pool=>pool.visible).length : 0};
  }

  isLoaded(): boolean { return !!this.decor; }

  /** `light` points from the scene towards the key light. */
  update(simTime: number, reduced: boolean, light: THREE.Vector3): void {
    this.lightDirection.value.copy(light).normalize();
    if (reduced || !this.group.visible) return;
    this.flowTime.value = simTime; this.glowTime.value = simTime;
    this.placeDroplets(simTime);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    probeField.setActive(false);
    this.decor?.dispose(); this.lightmap?.dispose(); this.nightLightmap?.dispose();
    for (const mesh of this.owned) { mesh.geometry.dispose(); for (const m of [mesh.material].flat()) m.dispose(); }
    this.group.removeFromParent(); this.group.clear();
  }
}
const JETS = 6, DROPS = 48;
