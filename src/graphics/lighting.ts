import * as THREE from "three/webgpu";
import type { SceneDocument } from "../app/types.ts";
import type { CausticField } from "./caustics.ts";
import { daylight } from "./daylight.ts";
export interface SceneLightingOptions {
  eco?: boolean;
}

export class SceneLighting {
  readonly light = new THREE.DirectionalLight(0xeef2f8, 1);
  readonly rim = new THREE.DirectionalLight(0xd7e4ff, 0.26);
  readonly target = new THREE.Object3D();
  private readonly scene: THREE.Scene;
  private readonly caustics: CausticField;
  private eco: boolean;
  constructor(scene: THREE.Scene, caustics: CausticField, options: SceneLightingOptions = {}) {
    this.scene = scene;
    this.caustics = caustics;
    this.eco = Boolean(options.eco);
    this.light.target = this.target;
    this.light.castShadow = !this.eco;
    const shadowSize = this.eco ? 512 : 1024;
    this.light.shadow.mapSize.set(shadowSize, shadowSize);
    this.light.shadow.intensity = 0.14;
    this.light.shadow.bias = -0.0001;
    this.light.shadow.normalBias = 0.0002;
    Object.assign(this.light.shadow.camera, { left: -0.6, right: 0.6, top: 0.6, bottom: -0.6, near: 0.01, far: 2 });
    this.light.shadow.camera.updateProjectionMatrix();
    this.light.shadow.autoUpdate = false;
    this.rim.target = this.target;
    this.rim.castShadow = false;
    scene.add(this.light, this.rim, this.target);
  }
  private extent = 1;
  /** Ground point the shadow map is centred on; the island is too wide for one map, so the map follows the view. */
  private readonly focus = new THREE.Vector3();
  private settings: SceneDocument["light"] | null = null;
  setEco(eco: boolean): void {
    if (eco === this.eco) return;
    this.eco = eco;
    this.light.castShadow = !eco;
    const shadowSize = eco ? 512 : 1024;
    if (this.light.shadow.mapSize.x !== shadowSize || this.light.shadow.mapSize.y !== shadowSize) {
      this.light.shadow.mapSize.set(shadowSize, shadowSize);
      this.light.shadow.map?.dispose();
      this.light.shadow.map = null;
    }
    if (!eco) this.invalidateShadow();
  }
  /** Re-centres the sun's shadow on (x, z), in 30 cm steps so a walk redraws the map only now and then. */
  follow(x: number, z: number): void {
    const fx = Math.round(x / 0.3) * 0.3,
      fz = Math.round(z / 0.3) * 0.3;
    if (fx === this.focus.x && fz === this.focus.z) return;
    this.focus.set(fx, 0, fz);
    if (this.settings) this.apply(this.settings);
  }
  invalidateShadow(): void {
    if (!this.eco) this.light.shadow.needsUpdate = true;
  }
  /** Decor size relative to the table (1): the key light backs off and its shadow covers the whole decor. */
  setExtent(extent: number, settings: SceneDocument["light"]): void {
    if (extent === this.extent) return;
    this.extent = extent;
    const camera = this.light.shadow.camera,
      half = 0.6 * extent;
    Object.assign(camera, { left: -half, right: half, top: half, bottom: -half, near: 0.01, far: 2 * extent });
    camera.updateProjectionMatrix();
    this.apply(settings);
  }
  private shadowBase = 0.14;
  /** The decor's shadow strength by day; the night softens it. */
  setShadowStrength(strength: number, settings: SceneDocument["light"]): void {
    this.shadowBase = strength;
    this.apply(settings);
  }
  /** Image-based light level that goes with a light preset. */
  static environmentLevel(settings: SceneDocument["light"]): number {
    return settings.preset === "back" ? 0.65 : settings.preset === "side" ? 0.75 : 0.88;
  }
  apply(settings: SceneDocument["light"]): void {
    this.settings = settings;
    const day = daylight(settings.hour);
    // By day the sun follows the chosen light, lower and swung along its path at dawn and dusk; at night the moon.
    const azimuth = day.moon ? settings.azimuth + 140 : settings.azimuth + day.azimuthShift,
      elevation = day.moon ? 48 : Math.min(settings.elevation, Math.max(3, day.elevationCap));
    const az = THREE.MathUtils.degToRad(azimuth),
      el = THREE.MathUtils.degToRad(elevation);
    const d = 0.7 * this.extent;
    this.light.position
      .set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d)
      .add(this.focus);
    this.target.position.copy(this.focus);
    this.light.intensity = settings.intensity * day.sunGain;
    this.light.color
      .set(0xeef2f8)
      .multiply(new THREE.Color().setRGB(day.sunTint[0], day.sunTint[1], day.sunTint[2], THREE.SRGBColorSpace));
    this.light.shadow.intensity = this.shadowBase * (1 - 0.45 * day.night);
    const back = az + Math.PI;
    this.rim.position
      .set(
        Math.sin(back) * Math.cos(el * 0.45) * 0.75,
        Math.max(0.12, Math.sin(el) * 0.32),
        Math.cos(back) * Math.cos(el) * 0.75,
      )
      .add(this.focus);
    this.rim.intensity = (settings.preset === "back" ? 0.06 : settings.preset === "side" ? 0.18 : 0.26) * day.sunGain;
    this.caustics.setLight(this.light.position, this.target.position, this.light.intensity);
    this.scene.environmentRotation.y = THREE.MathUtils.degToRad(settings.azimuth);
    this.invalidateShadow();
  }
  dispose(): void {
    this.scene.remove(this.light, this.rim, this.target);
    this.light.dispose();
    this.rim.dispose();
  }
}
