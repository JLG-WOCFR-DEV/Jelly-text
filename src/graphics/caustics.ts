import * as THREE from "three/webgpu";
import {
  Fn,
  If,
  Loop,
  Discard,
  attribute,
  clamp,
  dot,
  float,
  length,
  max,
  min,
  mix,
  mrt,
  normalWorldGeometry,
  positionWorld,
  pow,
  refract,
  smoothstep,
  texture,
  uniform,
  uniformArray,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { OPTICAL } from "../constants.ts";
import type { Bounds } from "../sdf/bricks.ts";
import { bodyBounds } from "../sdf/bricks.ts";
import type { BodySample } from "../sdf/field.ts";
import type { GroundLightOf } from "./ground-light.ts";

/** Single entry/exit chord approximation; not multi-bounce path tracing. */
export class CausticField {
  readonly texture: THREE.Texture;
  readonly bounds = uniform(new THREE.Vector4(-0.3, -0.3, 0.6, 0.6));
  readonly direction = uniform(new THREE.Vector3(-0.4, -1, -0.2).normalize());
  readonly intensity = uniform(1);
  private readonly groundCentres = Array.from({ length: 128 }, () => new THREE.Vector4());
  private readonly groundLooks = Array.from({ length: 128 }, () => new THREE.Vector4(1, 1, 1, 1));
  private readonly centres = uniformArray<"vec4">(this.groundCentres, "vec4");
  private readonly looks = uniformArray<"vec4">(this.groundLooks, "vec4");
  private readonly groundCount = uniform(0, "int");
  private readonly target: THREE.RenderTarget;
  private readonly entry: THREE.RenderTarget;
  private readonly exit: THREE.RenderTarget;
  private readonly lightCamera = new THREE.OrthographicCamera(-0.3, 0.3, 0.3, -0.3, 0.001, 4);
  private readonly floorCamera = new THREE.OrthographicCamera(-0.3, 0.3, 0.3, -0.3, 0.001, 3);
  private readonly front = new THREE.MeshBasicNodeMaterial();
  private readonly back = new THREE.MeshBasicNodeMaterial();
  private readonly projectionMaterial = new THREE.MeshBasicNodeMaterial();
  private readonly projectionScene = new THREE.Scene();
  private readonly projection: THREE.Mesh;
  private size = 512;
  private dirty = true;
  private readonly lightPosition = new THREE.Vector3(-0.3, 0.6, 0.2);
  private captureBounds: Bounds = { min: [-0.1, 0, -0.1], max: [0.1, 0.2, 0.1] };
  constructor() {
    const options = {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
    };
    this.target = new THREE.RenderTarget(this.size, this.size, options);
    this.entry = new THREE.RenderTarget(this.size, this.size, { ...options, count: 3 });
    this.exit = new THREE.RenderTarget(this.size, this.size, { ...options, count: 3 });
    [this.entry, this.exit].forEach((t) =>
      t.textures.forEach((tex, i) => {
        tex.name = ["output", "surfaceNormal", "absorption"][i]!;
        tex.generateMipmaps = false;
        tex.colorSpace = THREE.NoColorSpace;
      }),
    );
    this.texture = this.target.texture;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = THREE.NoColorSpace;
    [this.front, this.back].forEach((m) => {
      m.toneMapped = false;
      m.fog = false;
      m.outputNode = vec4(positionWorld, 1);
      m.mrtNode = mrt({
        output: vec4(positionWorld, 1),
        surfaceNormal: vec4(normalWorldGeometry, 1),
        absorption: vec4(attribute<"vec4">("jellyAtten", "vec4").xyz, 1),
      });
    });
    this.front.side = THREE.FrontSide;
    this.back.side = THREE.BackSide;
    this.lightCamera.layers.set(1);
    this.lightCamera.up.set(0, 0, -1);
    this.floorCamera.position.set(0, 1, 0);
    this.floorCamera.up.set(0, 0, -1);
    this.floorCamera.lookAt(0, 0, 0);
    const source = varying(vec3(0), "causticSource");
    const destination = varying(vec3(0), "causticDestination");
    const energy = varying(vec3(0), "causticEnergy");
    const valid = varying(float(0), "causticValidity");
    this.projectionMaterial.positionNode = Fn(() => {
      const p = texture(this.entry.texture, uv()).level(float(0));
      const q = texture(this.exit.texture, uv()).level(float(0));
      const rawN = texture(this.entry.textures[1]!, uv()).level(float(0)).xyz;
      const n = rawN.div(max(length(rawN), 0.00001));
      const rawExit = texture(this.exit.textures[1]!, uv()).level(float(0)).xyz;
      const nExit = rawExit.div(max(length(rawExit), 0.00001));
      const atten = texture(this.entry.textures[2]!, uv()).level(float(0)).xyz;
      const inside = refract(this.direction, n, float(1 / OPTICAL.ior));
      const chord = length(q.xyz.sub(p.xyz));
      const path = chord.div(max(dot(inside, this.direction), 0.4));
      const exitPoint = p.xyz.add(inside.mul(path));
      const outgoing = refract(inside, nExit.negate(), float(OPTICAL.ior));
      const travel = exitPoint.y.negate().div(min(outgoing.y, -0.025));
      const projected = exitPoint.add(outgoing.mul(travel));
      source.assign(p.xyz);
      destination.assign(projected);
      const incidence = max(0, dot(n, this.direction.negate()));
      energy.assign(
        pow(max(atten, vec3(0.00001)), vec3(path.div(OPTICAL.attenuationDistance)))
          .mul(incidence)
          .mul(this.intensity)
          .mul(0.12),
      );
      valid.assign(p.a.mul(q.a));
      If(outgoing.y.greaterThan(-0.025).or(chord.greaterThan(0.18)), () => {
        valid.assign(0);
      });
      return vec3(projected.x, 0, projected.z);
    })();
    this.projectionMaterial.fragmentNode = Fn(() => {
      If(valid.lessThan(0.99), () => {
        Discard();
      });
      const before = length(source.dFdx().cross(source.dFdy()));
      const after = max(length(destination.dFdx().cross(destination.dFdy())), 0.000000001);
      // Bounded concentration avoids singular focus and keeps energy changes local.
      const concentration = clamp(before.div(after), 0, 18);
      return vec4(energy.mul(concentration), 1);
    })();
    this.projectionMaterial.transparent = true;
    this.projectionMaterial.blending = THREE.AdditiveBlending;
    this.projectionMaterial.depthTest = false;
    this.projectionMaterial.depthWrite = false;
    this.projectionMaterial.side = THREE.DoubleSide;
    this.projectionMaterial.toneMapped = false;
    this.projectionMaterial.fog = false;
    this.projection = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 255, 255), this.projectionMaterial);
    this.projection.frustumCulled = false;
    this.projectionScene.add(this.projection);
    this.updateBounds(this.captureBounds);
  }
  setSize(size: 256 | 512 | 1024): void {
    if (size === this.size) return;
    this.size = size;
    [this.target, this.entry, this.exit].forEach((t) => t.setSize(size, size));
    this.dirty = true;
  }
  setLight(position: THREE.Vector3, target: THREE.Vector3, intensity: number): void {
    this.lightPosition.copy(position);
    this.direction.value.copy(target).sub(position).normalize();
    this.intensity.value = intensity;
    this.updateBounds(this.captureBounds);
    this.dirty = true;
  }
  updateBounds(b: Bounds): void {
    this.captureBounds = b;
    const centre = new THREE.Vector3(...b.min).add(new THREE.Vector3(...b.max)).multiplyScalar(0.5);
    const radius = Math.max(0.08, new THREE.Vector3(...b.max).sub(new THREE.Vector3(...b.min)).length() * 0.55);
    this.lightCamera.position.copy(centre).addScaledVector(this.direction.value, -1.2);
    this.lightCamera.lookAt(centre);
    this.lightCamera.left = -radius;
    this.lightCamera.right = radius;
    this.lightCamera.top = radius;
    this.lightCamera.bottom = -radius;
    this.lightCamera.updateProjectionMatrix();
    const spread = Math.max(0.025, b.max[1] * 0.4),
      d = this.direction.value;
    const dx = (-b.max[1] * d.x) / Math.min(-0.15, d.y),
      dz = (-b.max[1] * d.z) / Math.min(-0.15, d.y);
    const minX = b.min[0] + Math.min(0, dx) - spread,
      maxX = b.max[0] + Math.max(0, dx) + spread;
    const minZ = b.min[2] + Math.min(0, dz) - spread,
      maxZ = b.max[2] + Math.max(0, dz) + spread;
    this.bounds.value.set(minX, minZ, maxX - minX, maxZ - minZ);
    this.floorCamera.position.set((minX + maxX) / 2, 1, (minZ + maxZ) / 2);
    this.floorCamera.lookAt((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
    this.floorCamera.left = -(maxX - minX) / 2;
    this.floorCamera.right = (maxX - minX) / 2;
    this.floorCamera.top = (maxZ - minZ) / 2;
    this.floorCamera.bottom = -(maxZ - minZ) / 2;
    this.floorCamera.updateProjectionMatrix();
    this.dirty = true;
  }
  invalidate(): void {
    this.dirty = true;
  }
  /** Receiver-side modulation reuses the captured texture: even idle breathing adds no render pass. */
  updateGround(bodies: readonly BodySample[], lightOf: GroundLightOf, pool = false): void {
    let count = 0;
    for (const body of bodies) {
      if (!body.mascot || body.slurp >= 0.98 || count === this.groundCentres.length) continue;
      const light = lightOf(body),
        b = bodyBounds(body),
        d = this.direction.value;
      const radius = Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]) * 0.85;
      this.groundCentres[count]!.set(
        body.px - (body.py * d.x) / Math.min(-0.15, d.y),
        body.pz - (body.py * d.z) / Math.min(-0.15, d.y),
        radius,
        0,
      );
      const wet = pool ? 0.25 : 1;
      this.groundLooks[count]!.set(
        light.tint[0] * light.intensity * wet,
        light.tint[1] * light.intensity * wet,
        light.tint[2] * light.intensity * wet,
        light.scale,
      );
      count++;
    }
    this.groundCount.value = count;
  }
  sampleGround(position = positionWorld) {
    return Fn(() => {
      const point = vec2(position.x, position.z),
        lookup = point.toVar(),
        tint = vec3(1).toVar(),
        nearest = float(1).toVar();
      Loop({ start: 0, end: this.groundCount, type: "int" }, ({ i }) => {
        const centre = vec4(this.centres.element(i)),
          look = vec4(this.looks.element(i));
        const distance = length(point.sub(centre.xy)).div(max(0.001, centre.z));
        If(distance.lessThan(nearest), () => {
          const weight = float(1).sub(smoothstep(0.55, 1, distance));
          const scale = mix(float(1), look.w, weight);
          nearest.assign(distance);
          lookup.assign(centre.xy.add(point.sub(centre.xy).div(scale)));
          tint.assign(mix(vec3(1), look.xyz, weight));
        });
      });
      const b = this.bounds,
        sampleUv = vec2(lookup.x.sub(b.x).div(b.z), float(1).sub(lookup.y.sub(b.y).div(b.w)));
      const inside = sampleUv.x
        .greaterThanEqual(0)
        .and(sampleUv.x.lessThanEqual(1))
        .and(sampleUv.y.greaterThanEqual(0))
        .and(sampleUv.y.lessThanEqual(1));
      return texture(this.texture, sampleUv).rgb.mul(tint).mul(inside.select(1, 0));
    })();
  }
  render(renderer: THREE.WebGPURenderer, scene: THREE.Scene, _jelly: THREE.Mesh, force = false): void {
    if (!this.dirty && !force) return;
    // The village's sky is a background node (environment.ts): drawn into these passes, its pipeline lacks their second output.
    const override = scene.overrideMaterial,
      background = scene.background,
      backgroundNode = scene.backgroundNode,
      fog = scene.fog,
      target = renderer.getRenderTarget(),
      currentMrt = renderer.getMRT();
    const color = renderer.getClearColor(new THREE.Color()),
      alpha = renderer.getClearAlpha();
    try {
      scene.background = null;
      scene.backgroundNode = null;
      scene.fog = null;
      renderer.setClearColor(0, 0);
      renderer.setMRT(null);
      scene.overrideMaterial = this.front;
      renderer.setRenderTarget(this.entry);
      renderer.clear();
      renderer.render(scene, this.lightCamera);
      scene.overrideMaterial = this.back;
      renderer.setRenderTarget(this.exit);
      renderer.clear();
      renderer.render(scene, this.lightCamera);
      renderer.setRenderTarget(this.target);
      renderer.clear();
      renderer.render(this.projectionScene, this.floorCamera);
      this.dirty = false;
    } finally {
      scene.overrideMaterial = override;
      scene.background = background;
      scene.backgroundNode = backgroundNode;
      scene.fog = fog;
      renderer.setMRT(currentMrt);
      renderer.setRenderTarget(target);
      renderer.setClearColor(color, alpha);
    }
  }
  dispose(): void {
    this.target.dispose();
    this.entry.dispose();
    this.exit.dispose();
    this.front.dispose();
    this.back.dispose();
    this.projection.geometry.dispose();
    this.projectionMaterial.dispose();
  }
}
