import * as THREE from "three/webgpu";
import { abs, cameraPosition, color, dot, float, fract, mix, normalWorld, normalize, positionWorld, pow, reflector, sin, smoothstep, uniform, vec2 } from "three/tsl";
import { BASIN, waterSample } from "../physics/water.ts";
import type { BodySample } from "../sdf/field.ts";
import type { QualityMode } from "../app/types.ts";
import type { WaterField, WaterSample } from "../physics/water-field.ts";

const SEGMENTS = 160, RINGS = 64;
function waterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  for (let ring = 0; ring <= RINGS; ring++) for (let sector = 0; sector <= SEGMENTS; sector++) {
    const angle = sector / SEGMENTS * Math.PI * 2, radius = ring / RINGS;
    positions.push(Math.cos(angle) * radius * BASIN.rx, BASIN.level, Math.sin(angle) * radius * BASIN.rz);
    normals.push(0, 1, 0);
  }
  for (let ring = 0; ring < RINGS; ring++) for (let sector = 0; sector < SEGMENTS; sector++) {
    const a = ring * (SEGMENTS + 1) + sector, b = a + SEGMENTS + 1;
    indices.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(indices); geometry.computeBoundingSphere();
  return geometry;
}

/** Ceramic bowl, submerged mosaic, caustics and a refractive reflecting waterline. */
export class Basin {
  readonly group = new THREE.Group();
  readonly water: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalNodeMaterial>;
  private readonly ambientClock = uniform(0);
  private readonly reflection = reflector({ resolutionScale: .5, bounces: false, generateMipmaps: false, samples: 1 });
  private readonly resources: THREE.Mesh[] = [];
  private lastTime = -1;
  private lastReduced = false;
  private lastRevision = -1;
  private lastField: WaterField | null = null;
  private disposed = false;
  constructor() {
    this.group.name = "basin"; this.group.visible = false;
    // Lathed coping has a rounded lip, a real inside wall and a sealed bottom.
    const profile = [[1.03,0],[1.09,.003],[1.13,.014],[1.13,.078],[1.12,.087],[1.09,.094],[1.045,.096],[1.015,.094],[1,.088],[1,.022],[.985,.015],[.94,.012],[0,.012]];
    const bowlGeometry = new THREE.LatheGeometry(profile.map(([x,y]) => new THREE.Vector2(x!,y!)), 128);
    bowlGeometry.scale(BASIN.rx, 1, BASIN.rz);
    const ceramic = new THREE.MeshPhysicalNodeMaterial({ color: "#e8e2d5", roughness: .28, clearcoat: .32, clearcoatRoughness: .23, side: THREE.DoubleSide });
    const grain = sin(positionWorld.x.mul(1800)).mul(sin(positionWorld.z.mul(1700))).mul(.009).add(1);
    ceramic.colorNode = color(new THREE.Color("#ece5d8")).mul(grain);
    const bowl = new THREE.Mesh(bowlGeometry, ceramic); bowl.name = "ceramic-basin"; bowl.castShadow = true; bowl.receiveShadow = true;
    this.add(bowl);

    const floorGeometry = new THREE.CircleGeometry(1, 128); floorGeometry.rotateX(-Math.PI / 2); floorGeometry.scale(BASIN.rx * .985, 1, BASIN.rz * .985);
    const mosaic = new THREE.MeshPhysicalNodeMaterial({ roughness: .36, clearcoat: .24, clearcoatRoughness: .16 });
    const tileUv = vec2(positionWorld.x, positionWorld.z).div(.011);
    const cell = tileUv.floor(), tile = fract(tileUv);
    const variation = fract(sin(dot(cell, vec2(127.1,311.7))).mul(43758.5453));
    const edge = smoothstep(.025,.08,tile.x).mul(float(1).sub(smoothstep(.92,.975,tile.x))).mul(smoothstep(.025,.08,tile.y)).mul(float(1).sub(smoothstep(.92,.975,tile.y)));
    const tiles = mix(color(new THREE.Color("#4a9c94")), color(new THREE.Color("#87c4b8")), variation);
    mosaic.colorNode = mix(color(new THREE.Color("#b8d0c4")), tiles, edge);
    // Moving, thin light filaments give the submerged tiles a readable water depth.
    const p = positionWorld;
    const a = sin(p.x.mul(100).add(sin(p.z.mul(74).add(this.ambientClock.mul(.7))).mul(1.8)).sub(this.ambientClock.mul(.55)));
    const b = sin(p.z.mul(112).add(sin(p.x.mul(65).sub(this.ambientClock.mul(.8))).mul(1.6)).add(this.ambientClock.mul(.42)));
    const caustic = pow(abs(a.mul(b)), 14).mul(.20);
    const ambientCaustic = color(new THREE.Color("#bdeee3")).mul(caustic);
    mosaic.emissiveNode = ambientCaustic;
    const floor = new THREE.Mesh(floorGeometry, mosaic); floor.name = "submerged-mosaic"; floor.position.y = BASIN.bottom + .0002; floor.receiveShadow = true;
    this.add(floor);

    const waterMaterial = new THREE.MeshPhysicalNodeMaterial({ color: "#effaf7", roughness: .045, metalness: 0, transmission: .98, thickness: .045, ior: 1.333, attenuationColor: "#82c9bc", attenuationDistance: .22, clearcoat: 0, envMapIntensity: .60, transparent: true, opacity: .52, depthWrite: false });
    waterMaterial.name = "basin-water";
    const facing = abs(dot(normalWorld, normalize(cameraPosition.sub(positionWorld)))).clamp(0,1);
    const fresnel = float(.0204).add(pow(float(1).sub(facing),5).mul(.9796));
    this.reflection.uvNode = this.reflection.uvNode!.add(vec2(normalWorld.x,normalWorld.z).mul(.022));
    const crests = smoothstep(.0005, .004, positionWorld.y.sub(BASIN.level));
    // A narrow capillary crest concentrates reflected light; never opaque foam.
    waterMaterial.emissiveNode = this.reflection.rgb.mul(fresnel.mul(.85)).add(color(new THREE.Color("#d3fff4")).mul(crests.clamp(0,2).mul(.55)));
    mosaic.emissiveNode = ambientCaustic.add(color(new THREE.Color("#bdeee3")).mul(crests.clamp(0,2).mul(1.20)));
    // Reflection target's +Z is the plane normal. The mesh is already in world XZ.
    this.reflection.target.rotation.x = -Math.PI / 2; this.reflection.target.position.y = BASIN.level;
    this.group.add(this.reflection.target);
    this.water = new THREE.Mesh(waterGeometry(), waterMaterial); this.water.name = "water-surface";
    this.water.frustumCulled = false; this.water.renderOrder = 3;
    this.add(this.water);
  }
  private add(mesh: THREE.Mesh): void { mesh.layers.set(0); this.resources.push(mesh); this.group.add(mesh); }
  setActive(active: boolean): void {
    if (this.group.visible === active) return;
    this.group.visible = active; this.lastTime = -1; this.lastField = null;
  }
  update(_bodies: readonly BodySample[], time: number, reduced: boolean, quality: QualityMode, field: WaterField | null = null): void {
    if (!this.group.visible || this.disposed) return;
    this.reflection.reflector.resolutionScale = quality === "eco" ? .3 : .5;
    if (time === this.lastTime && reduced === this.lastReduced && field === this.lastField && (field?.revision ?? 0) === this.lastRevision) return;
    this.lastTime = time; this.lastReduced = reduced; this.lastField = field; this.lastRevision = field?.revision ?? 0;
    this.ambientClock.value = reduced ? 0 : time;
    const sample: WaterSample = { height: BASIN.level, dx: 0, dz: 0, vy: 0 };
    const positions = this.water.geometry.getAttribute("position") as THREE.BufferAttribute;
    const normals = this.water.geometry.getAttribute("normal") as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i++) {
      if (field) field.sample(positions.getX(i), positions.getZ(i), sample);
      else Object.assign(sample, waterSample(positions.getX(i), positions.getZ(i), time, reduced));
      positions.setY(i, sample.height);
      const length = Math.hypot(sample.dx, 1, sample.dz);
      normals.setXYZ(i, -sample.dx / length, 1 / length, -sample.dz / length);
    }
    positions.needsUpdate = true; normals.needsUpdate = true;
  }
  dispose(): void {
    if (this.disposed) return; this.disposed = true;
    this.group.removeFromParent(); this.lastField = null;
    for (const mesh of this.resources) { mesh.geometry.dispose(); const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]; materials.forEach(material => material.dispose()); }
    for (const target of this.reflection.reflector.renderTargets.values()) target.dispose();
    this.reflection.reflector.renderTargets.clear();
  }
}
