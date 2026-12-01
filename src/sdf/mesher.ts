import * as THREE from "three/webgpu";
import { syncJellyEnvironment } from "../graphics/jelly-material.ts";
import { MascotSurfaces } from "../graphics/mascot-surface.ts";
import { breathingSamples, type BreathStyle } from "../graphics/mascot-breath.ts";
import { bodyBounds, boundsOverlap, tetherBounds, type Bounds } from "./bricks.ts";
import { GpuMesher } from "./gpu-mesher.ts";
import { NO_TETHERS, type BodySample, type Tether } from "./field.ts";

export class JellySurface {
  readonly mesh: THREE.Mesh;
  readonly geometry: THREE.BufferGeometry;
  readonly source = "gpu" as const;
  private readonly gpu = new GpuMesher();
  private readonly mascots: MascotSurfaces;
  private presentation: {
    time: number;
    reduced: boolean;
    breath?: (id: number) => BreathStyle | undefined;
    tint?: (id: number) => readonly [number, number, number] | undefined;
    view?: (bounds: Bounds) => boolean;
  } = { time: 0, reduced: true };
  /** Mascots drawn with their own skin last update; only these breathe. */
  readonly isolatedMascots = new Set<number>();
  private simulatedSkins = "";
  get metrics() {
    return {
      ...this.gpu.metrics,
      vertices: this.gpu.metrics.vertices === null ? null : this.gpu.metrics.vertices + this.mascots.vertices,
      allocatedBufferBytes: this.gpu.metrics.allocatedBufferBytes + this.mascots.allocatedBufferBytes,
    };
  }
  constructor(material: THREE.Material) {
    this.geometry = this.gpu.geometry;
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.name = "jelly-surface";
    this.mesh.onBeforeRender = (_renderer, scene) => syncJellyEnvironment(material, scene);
    this.mascots = new MascotSurfaces(this.mesh);
  }
  /** Simulation clock for presentation-only motion. Reduced motion keeps the simulated pose. */
  setPresentation(
    time: number,
    reduced: boolean,
    mood: {
      breath?: (id: number) => BreathStyle | undefined;
      tint?: (id: number) => readonly [number, number, number] | undefined;
      view?: (bounds: Bounds) => boolean;
    } = {},
  ): void {
    this.presentation = { time, reduced, ...mood };
  }
  async attachRenderer(renderer: THREE.WebGPURenderer): Promise<void> {
    await this.gpu.init(renderer);
  }
  update(bodies: readonly BodySample[], tethers: readonly Tether[] = NO_TETHERS): boolean {
    // Keep the existing union whenever a mascot can blend with a neighbour.
    // The conservative padded bounds switch before visible contact. A hard
    // union (fusion off on both sides, as in the village) draws exactly the two
    // shapes, so neighbours keep their own skins and a crowd stays cheap.
    const boxes = bodies.map(bodyBounds);
    const linkBoxes = tethers.map((t) => tetherBounds(t));
    const blends = (a: BodySample, b: BodySample) => (a.shapeBlend ?? 1) > 0 || (b.shapeBlend ?? 1) > 0;
    const isolated = new Set(
      bodies
        .filter(
          (body, i) =>
            body.mascot &&
            !tethers.some((t, j) => t.a === body.id || t.b === body.id || boundsOverlap(boxes[i]!, linkBoxes[j]!)) &&
            !boxes.some(
              (box, j) =>
                j !== i && bodies[j]!.slurp < 0.98 && blends(body, bodies[j]!) && boundsOverlap(box, boxes[i]!),
            ),
        )
        .map((body) => body.id),
    );
    const changed = this.gpu.update(
      bodies.filter((body) => !isolated.has(body.id)),
      tethers,
    );
    this.isolatedMascots.clear();
    for (const id of isolated) this.isolatedMascots.add(id);
    const skins = bodies.filter((body) => isolated.has(body.id));
    const breathed = breathingSamples(
      skins,
      this.presentation.time,
      this.presentation.reduced,
      undefined,
      this.presentation.breath,
    );
    const view = this.presentation.view,
      boxOf = new Map(bodies.map((body, i) => [body.id, boxes[i]!]));
    const skinChanged = this.mascots.update(
      breathed,
      this.presentation.tint,
      view && ((body) => view(boxOf.get(body.id) ?? bodyBounds(body))),
    );
    // A breath alone redraws the skin but keeps caustics and the shadow map:
    // a 2% swell does not justify three extra passes per frame.
    const simulated =
      breathed === skins
        ? ""
        : JSON.stringify(
            skins.map((b) => [
              b.id,
              b.px,
              b.py,
              b.pz,
              b.squash,
              b.yaw,
              b.scale,
              b.slurp,
              b.flavor,
              b.mascotShape,
              b.cage?.displacements,
              b.dents,
            ]),
          );
    const mascotChanged = skinChanged && (breathed === skins || simulated !== this.simulatedSkins);
    this.simulatedSkins = simulated;
    this.mesh.visible = bodies.length > 0;
    return changed || mascotChanged;
  }
  beginTiming(nowMs: number, onSample: (sample: import("../graphics/gpu-timing.ts").GpuTimingSample) => void): void {
    this.gpu.onGpuTiming = onSample;
    this.gpu.beginTiming(nowMs);
  }
  flushTimings(): Promise<void> {
    return this.gpu.flushTimings();
  }
  sampleDiagnostics(nowMs: number): void {
    this.gpu.sampleDiagnostics(nowMs);
  }
  invalidate(): void {
    this.gpu.invalidate();
  }
  dispose(): void {
    this.mascots.dispose();
    this.gpu.dispose();
  }
}
