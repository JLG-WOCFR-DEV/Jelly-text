// GPU implementation, imported only when the volumetric laboratory is initialized.
import * as THREE from "three/webgpu";
import { triTable } from "three/addons/objects/MarchingCubes.js";
import { ThreeGpuAdapter } from "../graphics/gpu-adapter.ts";
import { GpuStageTimer, type GpuTimingSample } from "../graphics/gpu-timing.ts";
import type { SceneDocument } from "../app/types.ts";
import {
  LAB_BUDGETS,
  LAB_CFL_LIMIT,
  LAB_DOMAIN,
  LAB_STEP_CANDIDATES,
  PARTICLE_FLOATS,
  flavorOptics,
  labMaterialConstants,
  labMaterialForRecipe,
  labTimeStepForScene,
  seedLaboratory,
} from "./seed.ts";
import type { LabMaterial, LabProfile, SeededLab } from "./seed.ts";
import { DENSITY_WGSL, MPM_WGSL, makeSurfaceWGSL } from "./shaders.ts";

export interface LabGrab {
  objectId: string;
  localPoint: [number, number, number];
  target: [number, number, number];
}
export interface LabObjectProxy {
  id: string;
  char: string;
  /** GPU centroid from a small asynchronous readback, for approximate laboratory picking only. */
  position: [number, number, number];
  min: [number, number, number];
  max: [number, number, number];
}
export interface LabMetrics {
  profile: LabProfile;
  particles: number;
  gridSize: number;
  activeCells: number;
  activeNodes: number;
  vertices: number | null;
  allocatedBufferBytes: number;
  /** Completed GPU steps, sampled with diagnostics; not wall time. */
  simulationTime: number;
  flags: number;
  error: string | null;
  nearBoundary: boolean;
  spacing: number;
  stepSeconds: number;
  nominalCfl: number | null;
  failure: { particle: number; determinant: number; speed: number; affineMagnitude: number; atStep: number } | null;
}
/** Opaque GPU-owned state. Valid only until disposal of this checkpoint or its original laboratory. */
export interface LabCheckpoint {
  dispose(): void;
}
type LabDocument = Pick<SceneDocument, "objects">;
type Encoder = ReturnType<GPUDevice["createCommandEncoder"]>;
type PassSet = { group: GPUBindGroup; pipelines: GPUComputePipeline[] };
type CheckpointState = {
  particles: GPUBuffer;
  stats: GPUBuffer;
  parameters: ArrayBuffer;
  document: LabDocument;
  proxies: LabObjectProxy[];
  metrics: LabMetrics;
  accumulator: number;
  bytes: number;
};

const STATS_BYTES = 208;
const PARAMS_BYTES = 224;
const FLAG_MESSAGES: Readonly<Record<number, string>> = {
  1: "La déformation volumétrique est devenue instable. Relancez la scène avec une matière plus souple.",
  2: "Le transfert de quantité de mouvement dépasse le budget numérique. Relancez la scène.",
  4: "Une particule a quitté le domaine de calcul. Relancez la scène.",
  8: "L'accumulation de densité a dépassé le budget numérique. Relancez la scène.",
  16: "La surface dépasse le budget de sommets de ce profil. Relancez avec un profil supérieur ou une scène plus simple.",
  32: "Une cellule contient trop de particules pour le transfert borné. Mettez en pause et relancez une scène moins concentrée.",
};

/** GPU-only MLS-MPM after deterministic CPU seeding. Construction allocates no particle/GPU arrays. */
export class MpmLaboratory {
  readonly geometry = new THREE.BufferGeometry();
  readonly proxies: LabObjectProxy[] = [];
  readonly metrics: LabMetrics = {
    profile: "standard",
    particles: 0,
    gridSize: 0,
    activeCells: 0,
    activeNodes: 0,
    vertices: null,
    allocatedBufferBytes: 0,
    simulationTime: 0,
    flags: 0,
    error: null,
    nearBoundary: false,
    spacing: 0,
    failure: null,
    stepSeconds: LAB_STEP_CANDIDATES[1],
    nominalCfl: null,
  };
  private device: GPUDevice | null = null;
  private adapter: ThreeGpuAdapter | null = null;
  private resources: GPUBuffer[] = [];
  private parameters: GPUBuffer | null = null;
  private particleBuffer: GPUBuffer | null = null;
  private rawGrid: GPUBuffer | null = null;
  private activeDispatchBuffer: GPUBuffer | null = null;
  private rawDensity: GPUBuffer | null = null;
  private stats: GPUBuffer | null = null;
  private drawBuffer: GPUBuffer | null = null;
  private readback: GPUBuffer | null = null;
  private simulation: PassSet | null = null;
  private dispatchActive: PassSet | null = null;
  private density: PassSet | null = null;
  private surface: PassSet | null = null;
  private seed: SeededLab | null = null;
  private parametersCPU = new ArrayBuffer(PARAMS_BYTES);
  private document: LabDocument | null = null;
  private overrideMaterial: LabMaterial | undefined;
  private accumulator = 0;
  private dirty = false;
  private disposed = false;
  private initializing = false;
  private lastDiagnostics = -Infinity;
  private reading: Promise<void> | null = null;
  private checkpoints = new Map<LabCheckpoint, CheckpointState>();
  private checkpointBytes = 0;
  private timer: GpuStageTimer | null = null;
  private onGpuTiming: ((sample: GpuTimingSample) => void) | null = null;

  beginTiming(timestampMs: number, listener: (sample: GpuTimingSample) => void): void {
    this.onGpuTiming = listener;
    this.timer?.beginFrame(timestampMs);
  }
  async flushTimings(): Promise<void> {
    await this.timer?.read();
  }

  async init(
    renderer: THREE.WebGPURenderer,
    document: LabDocument,
    options: { profile?: LabProfile; material?: LabMaterial } = {},
  ): Promise<void> {
    if (this.device || this.disposed || this.initializing)
      throw new Error("Le laboratoire a déjà été initialisé ou détruit.");
    this.initializing = true;
    try {
      const profile = options.profile ?? "standard";
      if (options.material && !["gel", "viscous"].includes(options.material))
        throw new Error("Matière volumétrique inconnue.");
      // Validate the whole scene before any GPU buffer or renderer attribute is allocated.
      const seed = seedLaboratory(document, profile);
      const timeStep = labTimeStepForScene(document, profile, options.material);
      const adapter = new ThreeGpuAdapter(renderer);
      this.adapter = adapter;
      const device = adapter.device;
      if (device.limits.maxStorageBuffersPerShaderStage < 8)
        throw new Error("Le laboratoire nécessite huit buffers de stockage par passe.");
      this.device = device;
      this.timer = new GpuStageTimer(device, (sample) => this.onGpuTiming?.(sample));
      this.seed = seed;
      this.document = structuredClone(document);
      this.overrideMaterial = options.material;
      const nodes = seed.gridSize ** 3;
      const budget = LAB_BUDGETS[profile];
      const requestedBuffers = [
        seed.particles.byteLength,
        seed.count * 64,
        seed.count * 4,
        nodes * 16,
        nodes * 16,
        nodes * 28,
        nodes * 32,
        triTable.byteLength,
        budget.maxVertices * 16,
        STATS_BYTES,
        PARAMS_BYTES,
      ];
      if (
        requestedBuffers.some(
          (bytes) => bytes > device.limits.maxBufferSize || bytes > device.limits.maxStorageBufferBindingSize,
        )
      ) {
        throw new Error("Ce profil dépasse la taille de buffer autorisée par le GPU. Choisissez un profil plus léger.");
      }
      const make = (size: number, usage: number, label: string): GPUBuffer => {
        const buffer = device.createBuffer({ size, usage, label });
        this.resources.push(buffer);
        this.metrics.allocatedBufferBytes += size;
        return buffer;
      };
      this.particleBuffer = make(
        seed.particles.byteLength,
        GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
        "mpm particles",
      );
      this.rawGrid = make(nodes * 16, GPUBufferUsage.STORAGE, "mpm cell lists and active nodes");
      const velocities = make(nodes * 16, GPUBufferUsage.STORAGE, "mpm grid velocities");
      const transfers = make(seed.count * 64, GPUBufferUsage.STORAGE, "mpm prepared affine transfers");
      const links = make(seed.count * 4, GPUBufferUsage.STORAGE, "mpm particle cell links");
      const indirectUsage = GPUBufferUsage.INDIRECT;
      this.activeDispatchBuffer = make(16, GPUBufferUsage.STORAGE | indirectUsage, "mpm active node dispatch");
      this.rawDensity = make(
        nodes * 28,
        GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        "mpm optical density accumulators",
      );
      const field = make(nodes * 32, GPUBufferUsage.STORAGE, "mpm reconstructed optical field");
      const table = make(
        triTable.byteLength,
        GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        "mpm marching cubes table",
      );
      this.stats = make(
        STATS_BYTES,
        GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
        "mpm diagnostic counters",
      );
      this.parameters = make(PARAMS_BYTES, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, "mpm parameters");
      this.readback = make(
        STATS_BYTES + 32,
        GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
        "mpm diagnostic readback",
      );
      const attributes = ["position", "normal", "jellyColor", "jellyAtten"].map((name) => {
        const attribute = new THREE.StorageBufferAttribute(budget.maxVertices, 4);
        this.geometry.setAttribute(name, attribute);
        this.metrics.allocatedBufferBytes += budget.maxVertices * 16;
        const buffer = adapter.storage(attribute);
        return buffer;
      });
      const draw = new THREE.IndirectStorageBufferAttribute(new Uint32Array(8), 8);
      this.drawBuffer = adapter.indirect(draw);
      this.metrics.allocatedBufferBytes += 32;
      this.geometry.setIndirect(draw, [0]);
      this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.21, 0), 0.4);
      this.geometry.boundingBox = new THREE.Box3(
        new THREE.Vector3(...LAB_DOMAIN.min),
        new THREE.Vector3(...LAB_DOMAIN.max),
      );
      device.queue.writeBuffer(this.particleBuffer, 0, seed.particles);
      device.queue.writeBuffer(table, 0, triTable);

      const compile = async (
        code: string,
        entries: string[],
        buffers: { binding: number; buffer: GPUBuffer; readOnly?: boolean }[],
        label: string,
      ): Promise<PassSet> => {
        const entriesLayout: GPUBindGroupLayoutEntry[] = buffers.map(({ binding, readOnly }) => ({
          binding,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: readOnly ? "read-only-storage" : "storage" },
        }));
        entriesLayout.push({ binding: 8, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" } });
        const layout = device.createBindGroupLayout({ entries: entriesLayout });
        const group = device.createBindGroup({
          layout,
          entries: [
            ...buffers.map(({ binding, buffer }) => ({ binding, resource: { buffer } })),
            { binding: 8, resource: { buffer: this.parameters! } },
          ],
        });
        const module = device.createShaderModule({ code, label });
        const info = await module.getCompilationInfo();
        const errors = info.messages.filter((message) => message.type === "error");
        if (errors.length)
          throw new Error(errors.map((message) => `${label} WGSL ${message.lineNum}: ${message.message}`).join("\n"));
        const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout] });
        const pipelines = await Promise.all(
          entries.map((entryPoint) =>
            device.createComputePipelineAsync({ layout: pipelineLayout, compute: { module, entryPoint } }),
          ),
        );
        return { group, pipelines };
      };
      this.simulation = await compile(
        MPM_WGSL,
        [
          "prepareTransfer",
          "gatherGrid",
          "g2p",
          "finishStep",
          "resetStats",
          "collectStats",
          "clearGrid",
          "activateNodes",
        ],
        [
          { binding: 0, buffer: this.particleBuffer },
          { binding: 1, buffer: this.rawGrid },
          { binding: 2, buffer: velocities },
          { binding: 3, buffer: this.stats },
          { binding: 4, buffer: transfers },
          { binding: 5, buffer: links },
        ],
        "mpm simulation",
      );
      // Separate layout: the dispatch buffer must never be storage-bound while used as INDIRECT.
      this.dispatchActive = await compile(
        MPM_WGSL,
        ["writeActiveDispatch"],
        [
          { binding: 3, buffer: this.stats },
          { binding: 7, buffer: this.activeDispatchBuffer },
        ],
        "mpm active dispatch arguments",
      );
      this.density = await compile(
        DENSITY_WGSL,
        ["scatterDensity", "resolveDensity"],
        [
          { binding: 0, buffer: this.particleBuffer, readOnly: true },
          { binding: 1, buffer: this.rawDensity },
          { binding: 2, buffer: field },
          { binding: 3, buffer: this.stats },
        ],
        "mpm optical field",
      );
      this.surface = await compile(
        makeSurfaceWGSL(budget.maxVertices),
        ["resetDraw", "polygonize", "finalizeDraw"],
        [
          { binding: 0, buffer: field, readOnly: true },
          { binding: 1, buffer: table, readOnly: true },
          ...attributes.map((buffer, index) => ({ binding: 2 + index, buffer })),
          { binding: 6, buffer: this.drawBuffer },
          { binding: 7, buffer: this.stats },
        ],
        "mpm resident surface",
      );
      this.proxies.push(
        ...document.objects.map((object, index) => ({
          id: object.id,
          char: object.char,
          position: [...object.position] as [number, number, number],
          min: [...seed.initialBounds[index].min] as [number, number, number],
          max: [...seed.initialBounds[index].max] as [number, number, number],
        })),
      );
      Object.assign(this.metrics, {
        profile,
        particles: seed.count,
        gridSize: seed.gridSize,
        spacing: seed.spacing,
        ...timeStep,
      });
      this.writeParameters(null);
      this.dirty = true;
      this.updateSurface();
      await device.queue.onSubmittedWorkDone();
      await this.readDiagnostics();
      // Initial field completion is observable before the application presents this engine.
      if (this.metrics.error) throw new Error(this.metrics.error);
      // Particle initial values are no longer kept as a CPU simulation mirror.
      seed.particles = new Float32Array(0);
    } catch (error) {
      this.dispose();
      throw error;
    } finally {
      this.initializing = false;
    }
  }

  step(seconds: number, grab: LabGrab | null = null): void {
    if (!Number.isFinite(seconds) || seconds < 0 || seconds > 120)
      throw new Error("Pas de temps volumétrique invalide.");
    if (
      !this.device ||
      !this.simulation ||
      !this.dispatchActive ||
      !this.activeDispatchBuffer ||
      this.disposed ||
      this.metrics.error
    )
      return;
    this.writeParameters(grab);
    this.accumulator += seconds;
    const fixedStep = this.metrics.stepSeconds;
    if (this.accumulator + 1e-10 < fixedStep) return;
    const encoder = this.device.createCommandEncoder();
    const pass = this.timer?.beginPass(encoder, "physics") ?? encoder.beginComputePass();
    const particles = Math.ceil(this.metrics.particles / 64),
      nodes = Math.ceil(this.metrics.gridSize ** 3 / 64);
    pass.setBindGroup(0, this.simulation.group);
    while (this.accumulator + 1e-10 >= fixedStep) {
      pass.setPipeline(this.simulation.pipelines[6]);
      pass.dispatchWorkgroups(nodes);
      pass.setPipeline(this.simulation.pipelines[0]);
      pass.dispatchWorkgroups(particles);
      // The occupied-bin count cannot exceed the particle count. Guarded threads avoid a first indirect-argument dispatch.
      pass.setPipeline(this.simulation.pipelines[7]);
      pass.dispatchWorkgroups(particles);
      pass.setPipeline(this.dispatchActive.pipelines[0]);
      pass.setBindGroup(0, this.dispatchActive.group);
      pass.dispatchWorkgroups(1);
      pass.setPipeline(this.simulation.pipelines[1]);
      pass.setBindGroup(0, this.simulation.group);
      pass.dispatchWorkgroupsIndirect(this.activeDispatchBuffer, 0);
      pass.setPipeline(this.simulation.pipelines[2]);
      pass.dispatchWorkgroups(particles);
      pass.setPipeline(this.simulation.pipelines[3]);
      pass.dispatchWorkgroups(1);
      this.accumulator = Math.max(0, this.accumulator - fixedStep);
    }
    pass.end();
    this.device.queue.submit([encoder.finish()]);
    this.dirty = true;
  }

  updateSurface(): boolean {
    if (!this.device || !this.density || !this.surface || !this.rawDensity || !this.dirty || this.disposed)
      return false;
    const encoder = this.device.createCommandEncoder();
    encoder.clearBuffer(this.rawDensity);
    const field = this.timer?.beginPass(encoder, "field") ?? encoder.beginComputePass();
    field.setBindGroup(0, this.density.group);
    field.setPipeline(this.density.pipelines[0]);
    field.dispatchWorkgroups(Math.ceil(this.metrics.particles / 64));
    field.setPipeline(this.density.pipelines[1]);
    field.dispatchWorkgroups(Math.ceil(this.metrics.gridSize ** 3 / 64));
    field.end();
    const surface = this.timer?.beginPass(encoder, "meshing") ?? encoder.beginComputePass();
    surface.setBindGroup(0, this.surface.group);
    surface.setPipeline(this.surface.pipelines[0]);
    surface.dispatchWorkgroups(1);
    surface.setPipeline(this.surface.pipelines[1]);
    surface.dispatchWorkgroups(Math.ceil((this.metrics.gridSize - 1) ** 3 / 64));
    surface.setPipeline(this.surface.pipelines[2]);
    surface.dispatchWorkgroups(1);
    surface.end();
    const timed = this.timer?.resolve(encoder);
    this.device.queue.submit([encoder.finish()]);
    if (timed) void this.timer?.read();
    this.dirty = false;
    return true;
  }

  updateAppearance(document: LabDocument): void {
    if (!this.document || !this.seed) return;
    if (
      document.objects.length !== this.seed.objectIds.length ||
      document.objects.some((object, index) => object.id !== this.seed!.objectIds[index])
    ) {
      throw new Error("Modifier les objets du laboratoire nécessite un redémarrage.");
    }
    for (const [index, object] of document.objects.entries()) {
      const previous = this.document.objects[index];
      if (
        object.char !== previous.char ||
        JSON.stringify(object.geometry) !== JSON.stringify(previous.geometry) ||
        object.position.some((value, axis) => value !== previous.position[axis])
      ) {
        throw new Error("Modifier la géométrie ou la position initiale du laboratoire nécessite un redémarrage.");
      }
      labMaterialForRecipe(object.recipeId);
      if (
        ![object.parameters.softness, object.parameters.melt].every(
          (value) => Number.isFinite(value) && value >= 0 && value <= 1,
        )
      ) {
        throw new Error("Recette ou paramètres incompatibles avec le laboratoire.");
      }
      flavorOptics(object.flavor);
    }
    const proposed = labTimeStepForScene(document, this.metrics.profile, this.overrideMaterial);
    const nominalCfl = (proposed.nominalCfl * this.metrics.stepSeconds) / proposed.stepSeconds;
    if (nominalCfl > LAB_CFL_LIMIT)
      throw new Error("Cette matière nécessite un pas plus court. Redémarrez le laboratoire pour l'appliquer.");
    this.document = structuredClone(document);
    this.metrics.nominalCfl = nominalCfl;
    this.writeParameters(null);
    this.dirty = true;
  }

  sampleDiagnostics(nowMs: number): void {
    if (this.reading || nowMs - this.lastDiagnostics < 250 || this.disposed) return;
    this.lastDiagnostics = nowMs;
    void this.readDiagnostics().catch((error) => {
      if (!this.disposed) this.metrics.error = error instanceof Error ? error.message : String(error);
    });
  }

  async readDiagnostics(): Promise<void> {
    if (this.reading) return this.reading;
    const device = this.device,
      readback = this.readback,
      stats = this.stats,
      draw = this.drawBuffer;
    if (!device || !readback || !stats || !draw || !this.simulation || this.disposed) return;
    const encoder = device.createCommandEncoder();
    this.pass(encoder, this.simulation, 4, 1);
    this.pass(encoder, this.simulation, 5, Math.ceil(this.metrics.particles / 64));
    encoder.copyBufferToBuffer(stats, 0, readback, 0, STATS_BYTES);
    encoder.copyBufferToBuffer(draw, 0, readback, STATS_BYTES, 32);
    device.queue.submit([encoder.finish()]);
    this.reading = (async () => {
      try {
        await readback.mapAsync(GPUMapMode.READ);
        if (this.disposed) return;
        const values = new Int32Array(readback.getMappedRange());
        this.metrics.flags = values[0];
        this.metrics.activeCells = values[11];
        this.metrics.activeNodes = values[12];
        this.metrics.nearBoundary = values[1] > 0;
        this.metrics.simulationTime = values[2] * this.metrics.stepSeconds;
        this.metrics.vertices = values[STATS_BYTES / 4];
        if (values[10])
          this.metrics.failure = {
            particle: values[4],
            determinant: values[5] / 1_000_000,
            speed: values[6] / 1_000_000,
            affineMagnitude: values[7] / 1000,
            atStep: values[8],
          };
        if (values[0])
          this.metrics.error = Object.entries(FLAG_MESSAGES)
            .filter(([bit]) => (values[0] & Number(bit)) !== 0)
            .map(([, message]) => message)
            .join(" ");
        for (const [index, proxy] of this.proxies.entries()) {
          const offset = 16 + index * 12,
            count = values[offset + 3];
          if (count <= 0) continue;
          for (let axis = 0; axis < 3; axis++) {
            proxy.position[axis] = values[offset + axis] / (count * 10_000);
            proxy.min[axis] = values[offset + 4 + axis] / 1_000_000;
            proxy.max[axis] = values[offset + 8 + axis] / 1_000_000;
          }
        }
      } finally {
        try {
          readback.unmap();
        } catch {
          /* Already destroyed after cancellation. */
        }
        this.reading = null;
      }
    })();
    return this.reading;
  }

  /** Capture on the same GPU queue; no particle data is copied to JavaScript. Pause the caller first. */
  captureGPU(): LabCheckpoint {
    const device = this.device,
      particles = this.particleBuffer,
      stats = this.stats;
    if (!device || !particles || !stats || !this.seed || !this.document || this.disposed || this.initializing) {
      throw new Error("Le laboratoire n'est pas prêt pour un checkpoint.");
    }
    const particleBytes = this.seed.count * PARTICLE_FLOATS * 4;
    const bytes = particleBytes + STATS_BYTES;
    if (this.checkpointBytes + bytes > 256 * 1024 * 1024)
      throw new Error("Budget de checkpoints GPU de 256 Mio atteint. Libérez les anciens checkpoints.");
    const copyParticles = device.createBuffer({
      size: particleBytes,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
      label: "mpm checkpoint particles",
    });
    let copyStats: GPUBuffer;
    try {
      copyStats = device.createBuffer({
        size: STATS_BYTES,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
        label: "mpm checkpoint counters",
      });
    } catch (error) {
      copyParticles.destroy();
      throw error;
    }
    const state: CheckpointState = {
      particles: copyParticles,
      stats: copyStats,
      parameters: this.parametersCPU.slice(0),
      document: structuredClone(this.document),
      proxies: structuredClone(this.proxies),
      metrics: { ...this.metrics },
      accumulator: this.accumulator,
      bytes,
    };
    const checkpoint: LabCheckpoint = {
      dispose: () => {
        if (!this.checkpoints.delete(checkpoint)) return;
        state.particles.destroy();
        state.stats.destroy();
        this.checkpointBytes -= state.bytes;
        this.metrics.allocatedBufferBytes -= state.bytes;
      },
    };
    this.checkpoints.set(checkpoint, state);
    this.checkpointBytes += bytes;
    this.metrics.allocatedBufferBytes += bytes;
    try {
      const encoder = device.createCommandEncoder();
      encoder.copyBufferToBuffer(particles, 0, copyParticles, 0, particleBytes);
      encoder.copyBufferToBuffer(stats, 0, copyStats, 0, STATS_BYTES);
      device.queue.submit([encoder.finish()]);
      return checkpoint;
    } catch (error) {
      checkpoint.dispose();
      throw error;
    }
  }

  restoreGPU(checkpoint: LabCheckpoint): void {
    const state = this.checkpoints.get(checkpoint);
    if (!state || !this.device || !this.particleBuffer || !this.stats || !this.parameters || this.disposed) {
      throw new Error("Checkpoint invalide, libéré ou appartenant à un autre laboratoire.");
    }
    if (this.reading) throw new Error("Attendez la lecture des diagnostics avant de restaurer le checkpoint.");
    const encoder = this.device.createCommandEncoder();
    encoder.copyBufferToBuffer(state.particles, 0, this.particleBuffer, 0, state.bytes - STATS_BYTES);
    encoder.copyBufferToBuffer(state.stats, 0, this.stats, 0, STATS_BYTES);
    this.device.queue.submit([encoder.finish()]);
    this.parametersCPU = state.parameters.slice(0);
    this.device.queue.writeBuffer(this.parameters, 0, this.parametersCPU);
    this.document = structuredClone(state.document);
    this.accumulator = state.accumulator;
    this.proxies.splice(0, this.proxies.length, ...structuredClone(state.proxies));
    const allocatedBufferBytes = this.metrics.allocatedBufferBytes;
    Object.assign(this.metrics, state.metrics, { allocatedBufferBytes });
    this.dirty = true;
    this.updateSurface();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.timer?.dispose();
    this.timer = null;
    this.onGpuTiming = null;
    for (const checkpoint of this.checkpoints.keys()) checkpoint.dispose();
    this.resources.forEach((buffer) => buffer.destroy());
    this.resources = [];
    this.geometry.dispose();
    this.adapter?.dispose();
    this.adapter = null;
    this.device = null;
    this.seed = null;
    this.document = null;
    this.proxies.length = 0;
    this.metrics.allocatedBufferBytes = 0;
  }

  private pass(encoder: Encoder, set: PassSet, index: number, workgroups: number): void {
    const pass = encoder.beginComputePass();
    pass.setPipeline(set.pipelines[index]);
    pass.setBindGroup(0, set.group);
    pass.dispatchWorkgroups(workgroups);
    pass.end();
  }

  private writeParameters(grab: LabGrab | null): void {
    if (!this.seed || !this.document || !this.device || !this.parameters) return;
    const floats = new Float32Array(this.parametersCPU),
      ints = new Uint32Array(this.parametersCPU);
    floats.fill(0);
    let grabIndex = -1;
    if (grab) {
      grabIndex = this.seed.objectIds.indexOf(grab.objectId);
      if (grabIndex < 0 || ![...grab.localPoint, ...grab.target].every(Number.isFinite))
        throw new Error("Prise volumétrique invalide.");
    }
    ints.set([this.seed.count, this.seed.gridSize, this.seed.gridSize ** 3, grabIndex + 1]);
    floats.set(
      [
        LAB_DOMAIN.min[0] - 2 * this.seed.cell,
        -2 * this.seed.cell,
        LAB_DOMAIN.min[2] - 2 * this.seed.cell,
        this.seed.cell,
      ],
      4,
    );
    floats.set([this.metrics.stepSeconds, 2.55, this.seed.atomicScale, this.seed.surfaceScale], 8);
    if (grab) {
      floats.set([...grab.target, 0.028], 12);
      floats.set([...grab.localPoint, 160], 16);
    }
    for (const [index, object] of this.document.objects.entries()) {
      const softness = object.parameters.softness;
      const melt = object.parameters.melt;
      if (![softness, melt].every((value) => Number.isFinite(value) && value >= 0 && value <= 1))
        throw new Error("Paramètres de matière volumétrique invalides.");
      const material = this.overrideMaterial ?? labMaterialForRecipe(object.recipeId);
      floats.set(labMaterialConstants(softness, melt, material), 20 + index * 4);
      const optical = flavorOptics(object.flavor);
      floats.set([...optical.color, 1], 32 + index * 4);
      floats.set([...optical.attenuation, 1], 44 + index * 4);
    }
    this.device.queue.writeBuffer(this.parameters, 0, this.parametersCPU);
  }
}
