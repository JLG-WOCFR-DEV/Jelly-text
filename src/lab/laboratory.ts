import { BufferGeometry } from "three/webgpu";
import type { MpmLaboratory as Core, LabMetrics, LabObjectProxy } from "./laboratory-core.ts";
export type { LabGrab, LabObjectProxy, LabMetrics, LabCheckpoint } from "./laboratory-core.ts";

/** Stable engine contract. GPU kernels and resources arrive at the explicit laboratory entry. */
export class MpmLaboratory {
  private core: Core | null = null;
  private disposed = false;
  private initializing = false;
  private readonly emptyGeometry = new BufferGeometry();
  private emptyDisposed = false;
  private readonly emptyProxies: LabObjectProxy[] = [];
  private readonly emptyMetrics: LabMetrics = {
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
    stepSeconds: 1 / 960,
    nominalCfl: null,
    failure: null,
  };
  private timing: Parameters<Core["beginTiming"]> | null = null;
  get geometry() {
    return this.core?.geometry ?? this.emptyGeometry;
  }
  get proxies() {
    return this.core?.proxies ?? this.emptyProxies;
  }
  get metrics() {
    return this.core?.metrics ?? this.emptyMetrics;
  }
  async init(...args: Parameters<Core["init"]>): Promise<void> {
    if (this.core || this.disposed || this.initializing)
      throw new Error("Le laboratoire a déjà été initialisé ou détruit.");
    this.initializing = true;
    try {
      const { MpmLaboratory } = await import("./laboratory-core.ts");
      if (this.disposed) throw new Error("Le laboratoire a été détruit pendant son chargement.");
      this.core = new MpmLaboratory();
      this.disposeEmpty();
      if (this.timing) this.core.beginTiming(...this.timing);
      await this.core.init(...args);
    } catch (error) {
      this.dispose();
      throw error;
    } finally {
      this.initializing = false;
    }
  }
  beginTiming(...args: Parameters<Core["beginTiming"]>): void {
    this.timing = args;
    this.core?.beginTiming(...args);
  }
  async flushTimings(): Promise<void> {
    await this.core?.flushTimings();
  }
  step(...args: Parameters<Core["step"]>): void {
    if (!Number.isFinite(args[0]) || args[0] < 0 || args[0] > 120)
      throw new Error("Pas de temps volumétrique invalide.");
    this.core?.step(...args);
  }
  updateSurface(): boolean {
    return this.core?.updateSurface() ?? false;
  }
  updateAppearance(...args: Parameters<Core["updateAppearance"]>): void {
    this.core?.updateAppearance(...args);
  }
  sampleDiagnostics(...args: Parameters<Core["sampleDiagnostics"]>): void {
    this.core?.sampleDiagnostics(...args);
  }
  async readDiagnostics(): Promise<void> {
    await this.core?.readDiagnostics();
  }
  captureGPU(): ReturnType<Core["captureGPU"]> {
    if (!this.core) throw new Error("Le laboratoire n'est pas prêt pour un checkpoint.");
    return this.core.captureGPU();
  }
  restoreGPU(...args: Parameters<Core["restoreGPU"]>): void {
    if (!this.core) throw new Error("Checkpoint invalide, libéré ou appartenant à un autre laboratoire.");
    this.core.restoreGPU(...args);
  }
  private disposeEmpty(): void {
    if (!this.emptyDisposed) {
      this.emptyDisposed = true;
      this.emptyGeometry.dispose();
    }
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.core?.dispose();
    this.disposeEmpty();
    this.timing = null;
  }
}
