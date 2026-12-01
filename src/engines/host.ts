import * as THREE from "three/webgpu";
import { syncJellyEnvironment } from "../graphics/jelly-material.ts";
import { HybridEngine, type HybridCheckpoint } from "./hybrid.ts";
import { MpmLaboratory, type LabGrab } from "../lab/laboratory.ts";
import { seedLaboratory, LAB_DOMAIN } from "../lab/seed.ts";
import type { AppCommand, SceneDocument } from "../app/types.ts";
import type { BodySample } from "../sdf/field.ts";
import type { GrabState } from "../physics/world.ts";
import type { Bounds } from "../sdf/bricks.ts";
import { sceneSolids } from "../physics/scene-solids.ts";

export type EngineCheckpoint = { mode: "hybrid"; state: HybridCheckpoint } | { mode: "volumetric" };
/** Exactly one live simulation and surface. The host owns all engine resource transitions. */
export class EngineHost {
  hybrid: HybridEngine | null = null;
  laboratory: MpmLaboratory | null = null;
  mesh: THREE.Mesh | null = null;
  private labGrab: LabGrab | null = null;
  private doc: Readonly<SceneDocument> | null = null;
  constructor(
    private readonly renderer: THREE.WebGPURenderer,
    private readonly scene: THREE.Scene,
    private readonly material: THREE.Material,
    private readonly reduced: () => boolean,
  ) {}
  async prepare(doc: Readonly<SceneDocument>): Promise<void> {
    // CPU-only validation runs before destroying the current engine.
    if (doc.engine === "volumetric") seedLaboratory(doc, doc.labProfile);
    this.dispose();
    this.doc = doc;
    try {
      if (doc.engine === "hybrid") {
        const hybrid = new HybridEngine(this.material, this.reduced);
        this.hybrid = hybrid;
        await hybrid.prepare(this.renderer, doc);
        this.mesh = hybrid.mesh;
      } else {
        const laboratory = new MpmLaboratory();
        this.laboratory = laboratory;
        await laboratory.init(this.renderer, doc, { profile: doc.labProfile });
        this.mesh = new THREE.Mesh(laboratory.geometry, this.material);
        this.mesh.frustumCulled = false;
        this.mesh.name = "volumetric-surface";
        laboratory.updateSurface();
      }
      this.mesh.onBeforeRender = (_renderer, scene) => syncJellyEnvironment(this.material, scene);
      this.mesh.castShadow = true;
      this.mesh.layers.enable(1);
      this.scene.add(this.mesh);
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  async apply(command: AppCommand, next: Readonly<SceneDocument>, previous: Readonly<SceneDocument>): Promise<void> {
    if (["reset", "loadScene", "applyText", "setEngine", "setLabProfile"].includes(command.type))
      await this.prepare(next);
    else if (this.hybrid) this.hybrid.applyDocument(next, previous);
    else if (this.laboratory) {
      if (command.type === "setColor") this.laboratory.updateAppearance(next);
      else if (command.type === "applyRecipe") await this.prepare(next);
      else if (!["setQuality", "setLight", "setFloor", "setCamera", "renameScene"].includes(command.type))
        throw new Error("Cette édition exige de préparer une nouvelle scène hybride.");
    }
    this.doc = next;
  }
  step(seconds: number, grab: GrabState | null): void {
    if (this.hybrid) this.hybrid.step(seconds, grab);
    else if (this.laboratory) {
      if (this.labGrab && grab) this.labGrab.target = [grab.targetX, grab.targetY, grab.targetZ];
      this.laboratory.step(seconds, this.labGrab);
    }
  }
  refresh(): boolean {
    if (this.hybrid) return this.hybrid.refresh();
    if (this.laboratory) return this.laboratory.updateSurface();
    return false;
  }
  beginGrab(id: number, x: number, y: number, z: number): void {
    if (this.hybrid) this.hybrid.world.beginGrab(id, x, y, z);
    else if (this.laboratory) {
      const p = this.laboratory.proxies[id - 1];
      if (p)
        this.labGrab = {
          objectId: p.id,
          localPoint: [x - p.position[0], y - p.position[1], z - p.position[2]],
          target: [x, y, z],
        };
    }
  }
  endGrab(grab: GrabState | null, cancelled = false): void {
    if (this.hybrid) {
      if (cancelled) this.hybrid.world.cancelGrab(grab);
      else this.hybrid.world.endGrab(grab);
    }
    this.labGrab = null;
  }
  objectId(id: number): string | null {
    return this.hybrid ? this.hybrid.objectId(id) : (this.laboratory?.proxies[id - 1]?.id ?? null);
  }
  physicalId(id: string): number | null {
    return this.hybrid
      ? this.hybrid.physicalId(id)
      : (this.laboratory?.proxies.findIndex((p) => p.id === id) ?? -1) + 1 || null;
  }
  samples(): readonly BodySample[] {
    if (this.hybrid) return this.hybrid.world.samples();
    // Picking proxies only; the visible surface always comes from actual GPU particles.
    return (
      this.laboratory?.proxies.map((p, i) => ({
        id: i + 1,
        char: "blob",
        flavor: this.doc?.objects.find((o) => o.id === p.id)?.flavor ?? "lime",
        px: p.position[0],
        py: p.position[1],
        pz: p.position[2],
        squash: 1,
        scale: Math.max(0.4, Math.max(...p.max.map((v, k) => v - p.min[k]!)) / 0.068),
        slurp: 0,
        grabbing: false,
        grabLocalX: 0,
        grabLocalY: 0,
        grabLocalZ: 0,
        grabDispX: 0,
        grabDispY: 0,
        grabDispZ: 0,
        fusion: 0,
        shapeBlend: 0,
        radius: 0.06,
      })) ?? []
    );
  }
  tethers() {
    return this.hybrid?.world.tethers() ?? [];
  }
  bounds(): Bounds {
    return this.hybrid?.bounds() ?? { min: [...LAB_DOMAIN.min], max: [...LAB_DOMAIN.max] };
  }
  capture(): EngineCheckpoint {
    return this.hybrid ? { mode: "hybrid", state: this.hybrid.capture() } : { mode: "volumetric" };
  }
  async restore(checkpoint: EngineCheckpoint, doc: Readonly<SceneDocument>): Promise<void> {
    if (checkpoint.mode === "hybrid" && this.hybrid) {
      this.hybrid.restore(checkpoint.state, doc);
      this.doc = doc;
    } else {
      await this.prepare(doc);
      if (checkpoint.mode === "hybrid") this.hybrid!.restore(checkpoint.state, doc);
    }
    if (this.hybrid) this.hybrid.world.solids = sceneSolids(doc);
  }
  sampleDiagnostics(now: number): void {
    this.hybrid?.surface.sampleDiagnostics(now);
    this.laboratory?.sampleDiagnostics(now);
  }
  metrics() {
    return this.hybrid
      ? {
          ...this.hybrid.metrics,
          particles: 0,
          error: this.hybrid.metrics.overflow ? "Capacité de maillage dépassée dans une brique." : null,
          nearBoundary: false,
        }
      : this.laboratory
        ? { ...this.laboratory.metrics, bricks: 0, dirtyBricks: 0 }
        : null;
  }
  dispose(): void {
    if (this.mesh) this.scene.remove(this.mesh);
    this.hybrid?.dispose();
    this.laboratory?.dispose();
    this.hybrid = null;
    this.laboratory = null;
    this.mesh = null;
    this.labGrab = null;
  }
}
