import type { WebGPURenderer } from "three/webgpu";
import { createDefaultDocument } from "../app/scene.ts";
import { MpmLaboratory } from "./laboratory.ts";
import type { LabMetrics } from "./laboratory.ts";
import type { LabMaterial, LabProfile } from "./seed.ts";
import { LAB_STEP_CANDIDATES } from "./seed.ts";

export interface LaboratoryGPUCheck {
  version: 1;
  passed: boolean;
  profile: LabProfile;
  material: LabMaterial;
  particleCount: number;
  initialVertices: number | null;
  finalVertices: number | null;
  simulationTime: number;
  stepSeconds: number;
  nominalCfl: number | null;
  initialCentroid: number[];
  finalCentroid: number[];
  flags: number;
  resourcesReleased: boolean;
  errors: string[];
  failure: LabMetrics["failure"];
}

/** Real GPU smoke test; the interactive engine must be suspended before invoking it. */
export async function verifyLaboratoryGPU(
  renderer: WebGPURenderer,
  options: { profile?: LabProfile; material?: LabMaterial; seconds?: number } = {},
): Promise<LaboratoryGPUCheck> {
  const profile = options.profile ?? "light",
    material = options.material ?? "gel";
  const seconds = options.seconds ?? 0.5;
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 5) throw new Error("Invalid GPU verification duration");
  const report: LaboratoryGPUCheck = {
    version: 1,
    passed: false,
    profile,
    material,
    particleCount: 0,
    initialVertices: null,
    finalVertices: null,
    simulationTime: 0,
    stepSeconds: LAB_STEP_CANDIDATES[1],
    nominalCfl: null,
    initialCentroid: [],
    finalCentroid: [],
    flags: 0,
    resourcesReleased: false,
    errors: [],
    failure: null,
  };
  const lab = new MpmLaboratory();
  try {
    const document = createDefaultDocument();
    await lab.init(renderer, document, { profile, material });
    report.particleCount = lab.metrics.particles;
    report.stepSeconds = lab.metrics.stepSeconds;
    report.nominalCfl = lab.metrics.nominalCfl;
    report.initialVertices = lab.metrics.vertices;
    report.initialCentroid = [...lab.proxies[0].position];
    const frames = Math.ceil(seconds * 60);
    for (let frame = 0; frame < frames; frame++) {
      lab.step(Math.min(1 / 60, seconds - frame / 60));
      // Surface reconstruction remains GPU resident. Sample periodically to stop on an explicit numerical error.
      lab.updateSurface();
      if (frame % 10 === 9 || frame === frames - 1) {
        await lab.readDiagnostics();
        report.finalVertices = lab.metrics.vertices;
        report.simulationTime = lab.metrics.simulationTime;
        report.finalCentroid = [...lab.proxies[0].position];
        report.flags = lab.metrics.flags;
        report.failure = lab.metrics.failure;
        if (lab.metrics.error) throw new Error(lab.metrics.error);
      }
    }
    report.finalVertices = lab.metrics.vertices;
    report.simulationTime = lab.metrics.simulationTime;
    report.finalCentroid = [...lab.proxies[0].position];
    report.flags = lab.metrics.flags;
    if (!report.initialVertices || !report.finalVertices)
      report.errors.push("Particle density did not produce a visible surface");
    if (!(report.finalCentroid[1] < report.initialCentroid[1] - 0.001))
      report.errors.push("Gravity did not lower the GPU particle centroid");
    if (Math.abs(report.simulationTime - seconds) > lab.metrics.stepSeconds + 1e-7)
      report.errors.push("GPU completed step count differs from requested simulated duration");
    if (report.finalCentroid.some((value) => !Number.isFinite(value))) report.errors.push("Non-finite GPU centroid");
    report.passed = report.errors.length === 0 && report.flags === 0;
  } catch (error) {
    report.errors.push(error instanceof Error ? error.message : String(error));
  } finally {
    report.flags = lab.metrics.flags;
    lab.dispose();
    report.resourcesReleased = lab.metrics.allocatedBufferBytes === 0;
    if (!report.resourcesReleased) report.passed = false;
  }
  return report;
}
