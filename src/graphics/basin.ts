import * as THREE from "three/webgpu";
import {
  abs,
  cameraPosition,
  cameraViewMatrix,
  color,
  dot,
  float,
  fract,
  mix,
  normalWorldGeometry,
  normalize,
  positionWorld,
  pow,
  reflector,
  sin,
  smoothstep,
  texture,
  transformNormalByViewMatrix,
  uniform,
  vec2,
  vec3,
} from "three/tsl";
import { currentWaves } from "./water-material.ts";
import { BASIN, waterSample } from "../physics/water.ts";
import type { BodySample } from "../sdf/field.ts";
import type { QualityMode } from "../app/types.ts";
import { WaveMachineMesh } from "./wave-machine.ts";
import type { WaveMachineSnapshot } from "../physics/wave-machine.ts";
import type { WaterField, WaterSample } from "../physics/water-field.ts";
import type { CausticField } from "./caustics.ts";

function waterGeometry(eco = false): THREE.BufferGeometry {
  const SEGMENTS = eco ? 64 : 128,
    RINGS = eco ? 24 : 40;
  const positions: number[] = [],
    normals: number[] = [],
    indices: number[] = [];
  for (let ring = 0; ring <= RINGS; ring++)
    for (let sector = 0; sector <= SEGMENTS; sector++) {
      const angle = (sector / SEGMENTS) * Math.PI * 2,
        radius = ring / RINGS;
      positions.push(Math.cos(angle) * radius * BASIN.rx, BASIN.level, Math.sin(angle) * radius * BASIN.rz);
      normals.push(0, 1, 0);
    }
  for (let ring = 0; ring < RINGS; ring++)
    for (let sector = 0; sector < SEGMENTS; sector++) {
      const a = ring * (SEGMENTS + 1) + sector,
        b = a + SEGMENTS + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

/** Ceramic bowl, submerged mosaic, caustics and a refractive reflecting waterline. */
export class Basin {
  readonly group = new THREE.Group();
  readonly water: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalNodeMaterial>;
  readonly machine = new WaveMachineMesh();
  private readonly surfaces = { high: waterGeometry(), eco: waterGeometry(true) };
  private readonly surfaceData = new Uint16Array(96 * 70 * 4);
  private readonly surfaceTexture = new THREE.DataTexture(
    this.surfaceData,
    96,
    70,
    THREE.RGBAFormat,
    THREE.HalfFloatType,
  );
  private readonly reflection = reflector({ resolutionScale: 0.5, bounces: false, generateMipmaps: false, samples: 1 });
  private readonly detailTime = uniform(0);
  private readonly detailStrength = uniform(1);
  private readonly resources: THREE.Mesh[] = [];
  private lastTime = -1;
  private lastReduced = false;
  private lastRevision = -1;
  private lastField: WaterField | null = null;
  private disposed = false;
  constructor(caustics?: CausticField) {
    this.group.name = "basin";
    this.group.visible = false;
    this.group.add(this.machine.group);
    this.surfaceTexture.minFilter = THREE.LinearFilter;
    this.surfaceTexture.magFilter = THREE.LinearFilter;
    this.surfaceTexture.generateMipmaps = false;
    this.surfaceTexture.needsUpdate = true;
    const waveUv = vec2(positionWorld.x.div(BASIN.rx * 2).add(0.5), positionWorld.z.div(BASIN.rz * 2).add(0.5));
    const wave = texture(this.surfaceTexture, waveUv);
    // Lathed coping has a rounded lip, a real inside wall and a sealed bottom.
    const profile = [
      [1.03, 0],
      [1.09, 0.003],
      [1.13, 0.014],
      [1.13, 0.078],
      [1.12, 0.087],
      [1.09, 0.094],
      [1.045, 0.096],
      [1.015, 0.094],
      [1, 0.088],
      [1, 0.022],
      [0.985, 0.015],
      [0.94, 0.012],
      [0, 0.012],
    ];
    const bowlGeometry = new THREE.LatheGeometry(
      profile.map(([x, y]) => new THREE.Vector2(x!, y!)),
      128,
    );
    bowlGeometry.scale(BASIN.rx, 1, BASIN.rz);
    const ceramic = new THREE.MeshPhysicalNodeMaterial({
      color: "#e8e2d5",
      roughness: 0.28,
      clearcoat: 0.32,
      clearcoatRoughness: 0.23,
      side: THREE.DoubleSide,
    });
    const grain = sin(positionWorld.x.mul(1800))
      .mul(sin(positionWorld.z.mul(1700)))
      .mul(0.009)
      .add(1);
    ceramic.colorNode = color(new THREE.Color("#ece5d8")).mul(grain);
    const bowl = new THREE.Mesh(bowlGeometry, ceramic);
    bowl.name = "ceramic-basin";
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    this.add(bowl);

    const floorGeometry = new THREE.CircleGeometry(1, 128);
    floorGeometry.rotateX(-Math.PI / 2);
    floorGeometry.scale(BASIN.rx * 0.985, 1, BASIN.rz * 0.985);
    const mosaic = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.36, clearcoat: 0.24, clearcoatRoughness: 0.16 });
    const tileUv = vec2(positionWorld.x, positionWorld.z).add(wave.rg.mul(0.045)).div(0.011);
    const cell = tileUv.floor(),
      tile = fract(tileUv);
    const variation = fract(sin(dot(cell, vec2(127.1, 311.7))).mul(43758.5453));
    const edge = smoothstep(0.025, 0.08, tile.x)
      .mul(float(1).sub(smoothstep(0.92, 0.975, tile.x)))
      .mul(smoothstep(0.025, 0.08, tile.y))
      .mul(float(1).sub(smoothstep(0.92, 0.975, tile.y)));
    const tiles = mix(color(new THREE.Color("#4a9c94")), color(new THREE.Color("#87c4b8")), variation);
    mosaic.colorNode = mix(color(new THREE.Color("#b8d0c4")), tiles, edge);
    // Refracted filaments bend with the measured slopes; focusing follows curvature.
    const p = positionWorld;
    const a = sin(
      p.x
        .mul(100)
        .add(wave.r.mul(32))
        .add(sin(p.z.mul(74).add(wave.g.mul(28))).mul(1.8)),
    );
    const b = sin(
      p.z
        .mul(112)
        .add(wave.g.mul(32))
        .add(sin(p.x.mul(65).sub(wave.r.mul(28))).mul(1.6)),
    );
    const caustic = pow(abs(a.mul(b)), 14)
      .mul(0.12)
      .add(wave.a.max(0).clamp(0, 1).mul(0.32));
    // The opaque mosaic receives one bounded mix; the wood underneath cannot double it.
    const jellyLight = caustics?.sampleGround().mul(0.35) ?? vec3(0);
    const glow = new THREE.Color("#bdeee3");
    mosaic.emissiveNode = vec3(glow.r, glow.g, glow.b).mul(jellyLight.add(caustic).min(0.44));
    const floor = new THREE.Mesh(floorGeometry, mosaic);
    floor.name = "submerged-mosaic";
    floor.position.y = BASIN.bottom + 0.0002;
    floor.receiveShadow = true;
    this.add(floor);

    const waterMaterial = new THREE.MeshPhysicalNodeMaterial({
      color: "#d4eee7",
      roughness: 0.055,
      metalness: 0,
      transmission: 0.96,
      thickness: 0.045,
      ior: 1.333,
      attenuationColor: "#82c9bc",
      attenuationDistance: 0.22,
      clearcoat: 0,
      envMapIntensity: 1.1,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    waterMaterial.name = "basin-water";
    const detail = currentWaves(positionWorld.xz, this.detailTime.mul(0.012)).slope.mul(this.detailStrength).mul(0.12);
    // Keep the measured geometric waves; capillary normals bend both reflection and refraction.
    const surfaceNormal = normalize(normalWorldGeometry.sub(vec3(detail.x, 0, detail.y)));
    waterMaterial.normalNode = transformNormalByViewMatrix(surfaceNormal, cameraViewMatrix);
    const facing = abs(dot(surfaceNormal, normalize(cameraPosition.sub(positionWorld)))).clamp(0, 1);
    const fresnel = float(0.0204).add(pow(float(1).sub(facing), 5).mul(0.9796));
    this.reflection.uvNode = this.reflection.uvNode!.add(surfaceNormal.xz.mul(0.08));
    const crests = smoothstep(0.0001, 0.0006, positionWorld.y.sub(BASIN.level))
      .mul(float(1).sub(smoothstep(0.002, 0.012, wave.rg.length())))
      .mul(smoothstep(0, 0.008, wave.a));
    // A narrow capillary crest concentrates reflected light; never opaque foam.
    waterMaterial.emissiveNode = this.reflection.rgb
      .mul(fresnel)
      .add(color(new THREE.Color("#d3fff4")).mul(crests.mul(0.9)));
    // Reflection target's +Z is the plane normal. The mesh is already in world XZ.
    this.reflection.target.rotation.x = -Math.PI / 2;
    this.reflection.target.position.y = BASIN.level;
    this.group.add(this.reflection.target);
    this.water = new THREE.Mesh(this.surfaces.high, waterMaterial);
    this.water.name = "water-surface";
    this.water.frustumCulled = false;
    this.water.renderOrder = 3;
    this.add(this.water);
  }
  private add(mesh: THREE.Mesh): void {
    mesh.layers.set(0);
    this.resources.push(mesh);
    this.group.add(mesh);
  }
  setActive(active: boolean): void {
    if (this.group.visible === active) return;
    this.group.visible = active;
    this.lastTime = -1;
    this.lastField = null;
  }
  update(
    _bodies: readonly BodySample[],
    time: number,
    reduced: boolean,
    quality: QualityMode,
    field: WaterField | null = null,
    machine?: Readonly<WaveMachineSnapshot>,
  ): boolean {
    if (!this.group.visible || this.disposed) return false;
    const machineMoved = this.machine.update(machine);
    const geometry = quality === "eco" ? this.surfaces.eco : this.surfaces.high;
    const changedQuality = geometry !== this.water.geometry;
    this.water.geometry = geometry;
    this.reflection.reflector.resolutionScale = quality === "eco" ? 0.3 : 0.5;
    if (
      !changedQuality &&
      time === this.lastTime &&
      reduced === this.lastReduced &&
      field === this.lastField &&
      (field?.revision ?? 0) === this.lastRevision
    )
      return machineMoved;
    this.lastTime = time;
    this.lastReduced = reduced;
    this.lastField = field;
    this.lastRevision = field?.revision ?? 0;
    if (!reduced) this.detailTime.value = time;
    this.detailStrength.value = reduced ? 0 : 1;
    this.updateSurfaceTexture(field);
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
    positions.needsUpdate = true;
    normals.needsUpdate = true;
    return machineMoved;
  }
  private updateSurfaceTexture(field: WaterField | null): void {
    const data = this.surfaceData,
      half = THREE.DataUtils.toHalfFloat;
    if (!field) data.fill(0);
    else {
      const h = field.heights,
        mask = field.mask,
        nx = field.nx;
      // Reuse the CPU buffer; resize the GPU texture only on a document quality change.
      if (this.surfaceTexture.image.width !== nx) this.surfaceTexture.dispose();
      this.surfaceTexture.image.width = nx;
      this.surfaceTexture.image.height = field.nz;
      for (let i = 0; i < h.length; i++) {
        if (!mask[i]) {
          data.fill(0, i * 4, i * 4 + 4);
          continue;
        }
        const center = h[i]!,
          l = mask[i - 1] ? h[i - 1]! : center,
          r = mask[i + 1] ? h[i + 1]! : center;
        const b = mask[i - nx] ? h[i - nx]! : center,
          f = mask[i + nx] ? h[i + nx]! : center;
        data[i * 4] = half((r - l) / (2 * field.sx));
        data[i * 4 + 1] = half((f - b) / (2 * field.sz));
        data[i * 4 + 2] = half(center);
        data[i * 4 + 3] = half(
          Math.max(
            -1,
            Math.min(1, -((l + r - 2 * center) / field.sx ** 2 + (b + f - 2 * center) / field.sz ** 2) * 0.12),
          ),
        );
      }
    }
    this.surfaceTexture.needsUpdate = true;
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.removeFromParent();
    this.lastField = null;
    for (const mesh of this.resources) {
      if (mesh !== this.water) mesh.geometry.dispose();
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      materials.forEach((material) => material.dispose());
    }
    this.surfaces.high.dispose();
    this.surfaces.eco.dispose();
    this.surfaceTexture.dispose();
    this.machine.dispose();
    for (const target of this.reflection.reflector.renderTargets.values()) target.dispose();
    this.reflection.reflector.renderTargets.clear();
  }
}
