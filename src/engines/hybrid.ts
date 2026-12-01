import * as THREE from "three/webgpu";
import { JellyWorld, type WorldSnapshot, type GrabState } from "../physics/world.ts";
import { JellySurface } from "../sdf/mesher.ts";
import { bodyBounds, type Bounds } from "../sdf/bricks.ts";
import type { SceneDocument, SceneObject } from "../app/types.ts";
import { InteractiveClock, type ClockStep } from "../physics/interactive-clock.ts";
import type { SurfaceTouch } from "../gel-touch.ts";
import { sceneSolids } from "../physics/scene-solids.ts";
import { hasBasin } from "../app/floor.ts";
import { sceneWaters } from "../physics/scene-waters.ts";

export type HybridCheckpoint = {
  world: WorldSnapshot;
  ids: [string, number][];
  accumulator: number;
  /** Where the clock stands between two runs of the logic (plan 020, A6). */
  phase?: number;
};
export type HybridFrameStep = ClockStep;
/** Owns physical IDs and Three resources; never imported by UI. */
export class HybridEngine {
  readonly world = new JellyWorld();
  readonly surface: JellySurface;
  private ids = new Map<string, number>();
  private readonly clock = new InteractiveClock();
  private readonly reduced: () => boolean;
  constructor(material: THREE.Material, reduced: () => boolean) {
    this.reduced = reduced;
    this.surface = new JellySurface(material);
  }
  get mesh() {
    return this.surface.mesh;
  }
  get metrics() {
    return this.surface.metrics;
  }
  async prepare(renderer: THREE.WebGPURenderer, document: Readonly<SceneDocument>): Promise<void> {
    await this.surface.attachRenderer(renderer);
    this.load(document);
  }
  load(doc: Readonly<SceneDocument>): void {
    this.world.reset(true);
    this.world.removeBodies(this.world.bodies.map((b) => b.id));
    this.ids.clear();
    this.clock.reset();
    this.world.configureDefaults({ ...doc.defaults.parameters, ...doc.defaults.geometry, fusionMode: doc.fusionMode });
    this.world.solids = sceneSolids(doc);
    this.world.setBasin(hasBasin(doc.floor));
    this.world.setWaters(sceneWaters(doc));
    this.world.setWaterQuality(doc.quality);
    if (this.world.basin) this.world.setWaveMachine(doc.waveMachine?.mode ?? "off", this.reduced());
    for (const object of doc.objects) if (!object.prop) this.add(object, doc.fusionMode);
    this.world.setGrafts(this.graftsOf(doc));
    this.world.cursorX = doc.cursorX;
    this.surface.invalidate();
    this.refresh();
  }
  private add(object: SceneObject, mode: SceneDocument["fusionMode"]): void {
    if (object.prop) return;
    const b = this.world.spawn(object.char, object.flavor, true);
    if (!b) throw new Error(`Caractère non pris en charge : ${object.char}`);
    b.mascot = object.mascot === true;
    b.mascotShape = object.mascotShape ?? "drop";
    if (b.mascot) b.cage = b.makeCage();
    this.ids.set(object.id, b.id);
    this.world.configure({ ...object.parameters, ...object.geometry, fusionMode: mode }, [b.id]);
    [b.px, b.py, b.pz] = object.position;
    b.scale = 1;
    b.vx = b.vy = b.vz = 0;
  }
  applyDocument(next: Readonly<SceneDocument>, previous: Readonly<SceneDocument>): void {
    this.world.solids = sceneSolids(next);
    this.world.setBasin(hasBasin(next.floor));
    this.world.setWaters(sceneWaters(next));
    this.world.setWaterQuality(next.quality);
    if (this.world.basin) this.world.setWaveMachine(next.waveMachine?.mode ?? "off", this.reduced());
    const live = new Set(next.objects.map((o) => o.id));
    const removed = [...this.ids].filter(([id]) => !live.has(id));
    this.world.removeBodies(removed.map(([, id]) => id));
    removed.forEach(([id]) => this.ids.delete(id));
    this.world.configureDefaults({
      ...next.defaults.parameters,
      ...next.defaults.geometry,
      fusionMode: next.fusionMode,
    });
    for (const object of next.objects) {
      if (object.prop) {
        const existing = this.ids.get(object.id);
        if (existing !== undefined) {
          this.world.removeBodies([existing]);
          this.ids.delete(object.id);
        }
        continue;
      }
      const old = previous.objects.find((o) => o.id === object.id),
        id = this.ids.get(object.id);
      if (id === undefined) {
        this.add(object, next.fusionMode);
        continue;
      }
      const b = this.world.bodies.find((b) => b.id === id);
      if (!b) throw new Error("Objet physique manquant.");
      if (old?.char !== object.char || !!old?.mascot !== !!object.mascot) {
        this.world.removeBodies([id]);
        this.ids.delete(object.id);
        this.add(object, next.fusionMode);
        continue;
      }
      if (b.mascot && (old.mascotShape ?? "drop") !== (object.mascotShape ?? "drop")) {
        this.world.setMascotShape(id, object.mascotShape ?? "drop");
      }
      if (old.flavor !== object.flavor) this.world.setFlavor([id], object.flavor);
      if (
        JSON.stringify([old.parameters, old.geometry, previous.fusionMode]) !==
        JSON.stringify([object.parameters, object.geometry, next.fusionMode])
      )
        this.world.configure({ ...object.parameters, ...object.geometry, fusionMode: next.fusionMode }, [id]);
      if (
        JSON.stringify(old.position) !== JSON.stringify(object.position) &&
        Math.hypot(b.px - object.position[0], b.py - object.position[1], b.pz - object.position[2]) > 1e-8
      ) {
        [b.px, b.py, b.pz] = object.position;
        b.vx = b.vy = b.vz = 0;
        b.asleep = false;
      }
    }
    // Chimeras in the composition win over the live ones only when the composition itself changed them.
    const grafts = (doc: Readonly<SceneDocument>) => JSON.stringify(doc.objects.map((o) => o.graftedTo ?? null));
    if (grafts(next) !== grafts(previous)) this.world.setGrafts(this.graftsOf(next));
    this.world.cursorX = next.cursorX;
    this.refresh();
  }
  /** Composition chimeras in physics ids. */
  private graftsOf(doc: Readonly<SceneDocument>) {
    return doc.objects.flatMap((object) => {
      const guest = this.ids.get(object.id),
        host = object.graftedTo ? this.ids.get(object.graftedTo.host) : undefined;
      return object.graftedTo && guest !== undefined && host !== undefined
        ? [{ host, guest, seat: object.graftedTo.seat }]
        : [];
    });
  }
  /** Live chimeras in composition ids, ready for `syncGrafts`. */
  grafts(): { id: string; host: string; seat: [number, number, number, number] }[] {
    return this.world.grafts().flatMap((item) => {
      const id = this.objectId(item.guest),
        host = this.objectId(item.host);
      return id && host ? [{ id, host, seat: item.seat }] : [];
    });
  }
  /** Exact progress for replay, capture and benchmark trajectories. */
  step(seconds: number, grab: GrabState | null, touch: SurfaceTouch | null = null): number {
    return this.clock.exact(seconds, () => this.world.step(grab, this.reduced(), touch));
  }
  /**
   * One interactive frame (plan 020, A6). `logic` runs every four substeps whatever the frame's length, with the
   * number of substeps already run in this frame. A frame brings up to a quarter of a second; a machine that cannot keep up after a
   * normal frame's worth of substeps and 24 ms of work drops what it still owes instead of falling further behind.
   */
  stepInteractive(
    seconds: number,
    grab: GrabState | null,
    logic?: (seconds: number, ran: number) => void,
    touch: SurfaceTouch | null = null,
    overloaded?: () => boolean,
  ): HybridFrameStep {
    const started = performance.now();
    return this.clock.frame(
      seconds,
      () => this.world.step(grab, this.reduced(), touch),
      logic,
      overloaded ?? (() => performance.now() - started > 24),
    );
  }
  refresh(): boolean {
    return this.surface.update(this.world.samples(), this.world.tethers());
  }
  objectId(physicalId: number): string | null {
    return [...this.ids].find(([, id]) => id === physicalId)?.[0] ?? null;
  }
  physicalId(id: string): number | null {
    return this.ids.get(id) ?? null;
  }
  positions(): { id: string; position: [number, number, number] }[] {
    return this.world.bodies.flatMap((b) => {
      const id = this.objectId(b.id);
      return id ? [{ id, position: [b.px, b.py, b.pz] as [number, number, number] }] : [];
    });
  }
  bounds(): Bounds {
    const samples = this.world.samples();
    if (!samples.length) return { min: [-0.1, 0, -0.1], max: [0.1, 0.1, 0.1] };
    const boxes = samples.map(bodyBounds);
    return {
      min: [0, 1, 2].map((k) => Math.min(...boxes.map((b) => b.min[k]!))) as Bounds["min"],
      max: [0, 1, 2].map((k) => Math.max(...boxes.map((b) => b.max[k]!))) as Bounds["max"],
    };
  }
  capture(): HybridCheckpoint {
    return { world: this.world.snapshot(), ids: [...this.ids], ...this.clock.capture() };
  }
  /** With the restored composition, chimeras follow it: a checkpoint taken just after a spontaneous graft still undoes it. */
  restore(checkpoint: HybridCheckpoint, doc?: Readonly<SceneDocument>): void {
    this.world.restore(checkpoint.world);
    this.ids = new Map(checkpoint.ids);
    this.clock.restore(checkpoint);
    if (doc) this.world.setGrafts(this.graftsOf(doc));
    this.surface.invalidate();
    this.refresh();
  }
  dispose(): void {
    this.surface.dispose();
  }
}
