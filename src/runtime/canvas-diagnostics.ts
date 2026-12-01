import { Vector2, type WebGPURenderer } from "three/webgpu";
import { browserEnvironment, type DiagnosticsCollector, type DiagnosticReport } from "../diagnostics/metrics.ts";
import type { BenchmarkGpuSampleListener } from "../services/comparison.ts";
import type { EngineHost } from "../engines/host.ts";
import type { SceneDocument, TransactionId } from "../app/index.ts";
import type { SurfaceTouch } from "../gel-touch.ts";
import type { JellyBody } from "../physics/world.ts";
import type { MascotFaces } from "../graphics/mascot.ts";
import type { FaceCues } from "../graphics/expression.ts";
import type { ReadingAttention } from "../services/scene-reading.ts";
import type { RenderQuality } from "../services/quality.ts";
import type { RuntimeUi } from "../ui/runtime-ui.ts";
import { inBasin, submergedFraction } from "../physics/water.ts";
import { distribution } from "../diagnostics/metrics.ts";
import { hasBasin } from "../app/floor.ts";

type Counter = { liveCount(): number };
export type CanvasDiagnosticsPorts = {
  dataset: DOMStringMap;
  host: Pick<EngineHost, "metrics" | "samples" | "objectId" | "hybrid" | "tethers">;
  input: { grab: unknown };
  salon: { group: { visible: boolean }; meshCount: number };
  contactShadows: { mesh: { count: number } };
  mascotFaces: Pick<MascotFaces, "pose" | "report">;
  mascotBubbles: Counter;
  freeBubbles: Counter;
  inclusions: Counter;
  eatenLetters: Counter;
  quality: { getSettings(): RenderQuality };
  pokes: ReadonlyMap<number, readonly number[]>;
  mascotBody: () => JellyBody | null;
  readingAttention: (id: number) => ReadingAttention | undefined;
  welcomeCue: (id: number) => FaceCues["companion"];
  memory: () => { geometries: number; textures: number };
  state: () => { document: Readonly<SceneDocument>; time: number; paused: boolean; touch: SurfaceTouch | null };
  ui: () => Pick<RuntimeUi, "setMascotFaces" | "setDiagnostics"> | null;
};

/** Publishes the existing browser recipe contract without owning simulation state. */
export function createCanvasDiagnostics(ports: CanvasDiagnosticsPorts) {
  const {
    dataset,
    host,
    input,
    salon,
    contactShadows,
    mascotFaces,
    mascotBubbles,
    freeBubbles,
    inclusions,
    eatenLetters,
    quality,
    pokes,
    readingAttention,
    welcomeCue,
  } = ports;
  const frameSamples: number[] = [];
  const paint = (): void => {
    const { document: liveDocument, time: simTime, paused, touch: liveTouch } = ports.state();
    const ui = ports.ui();
    const metrics = host.metrics();
    dataset.mesher = "gpu";
    dataset.engine = liveDocument.engine;
    dataset.bodyCount = String(liveDocument.objects.length);
    dataset.grabbing = input.grab ? "1" : "0";
    if (liveTouch) dataset.reach = String(liveTouch.bodyId);
    else delete dataset.reach;
    if (liveTouch?.caress) dataset.caress = "1";
    else delete dataset.caress;
    dataset.bricks = String(metrics?.bricks ?? 0);
    dataset.dirtyBricks = String(metrics?.dirtyBricks ?? 0);
    dataset.simulationTime = simTime.toFixed(3);
    dataset.paused = paused ? "1" : "0";
    dataset.floor = liveDocument.floor;
    dataset.floating = String(
      hasBasin(liveDocument.floor)
        ? host.samples().filter((body) => inBasin(body.px, body.pz) && submergedFraction(body) > 0.01).length
        : 0,
    );
    const waveState = host.hybrid?.world.waveMachine.state;
    dataset.waveMode = waveState?.effective ?? "off";
    dataset.wavePhase = String(waveState?.phase ?? 0);
    dataset.waveAmplitude = String(waveState?.amplitude ?? 0);
    dataset.waterEnergy = String(host.hybrid?.world.water?.energy() ?? 0);
    dataset.decorMeshes = String(salon.group.visible ? salon.meshCount : 0);
    dataset.furniture = String(ports.state().document.objects.filter((o) => o.decorItem).length);
    dataset.contactShadows = String(contactShadows.mesh.count);
    const pose = ports.mascotBody();
    const facePose = pose ? mascotFaces.pose(host.objectId(pose.id) ?? "") : undefined;
    if (facePose) {
      dataset.mouth = facePose.mouthOpen.toFixed(2);
      dataset.eyes = facePose.eyeOpen.toFixed(2);
    } else {
      delete dataset.mouth;
      delete dataset.eyes;
    }
    const attention = pose ? readingAttention(pose.id) : undefined;
    if (attention?.world) dataset.readingPhase = attention.progress.toFixed(1);
    else delete dataset.readingPhase;
    if (pose) {
      dataset.mascot = `${pose.px.toFixed(3)},${pose.py.toFixed(3)},${pose.pz.toFixed(3)},${pose.yaw.toFixed(3)}`;
      dataset.solidContacts = String(pose.dents.length);
      dataset.contactDepth = pose.dents.reduce((sum, dent) => sum + dent.depth, 0).toFixed(5);
      dataset.grounded = host.hybrid?.world.grounded(pose) ? "1" : "0";
      dataset.climbing = pose.climbing ? "1" : "0";
      dataset.running = pose.control?.running ? "1" : "0";
    } else {
      delete dataset.mascot;
      delete dataset.solidContacts;
      delete dataset.contactDepth;
      delete dataset.grounded;
      delete dataset.climbing;
      delete dataset.running;
    }
    let taps = 0;
    for (const list of pokes.values()) taps += list.length;
    dataset.taps = String(taps);
    const faces = mascotFaces.report();
    ui?.setMascotFaces(faces);
    if (faces.length) dataset.face = faces.map((item) => item.situation).join(" ");
    else delete dataset.face;
    dataset.bubbles = String(mascotBubbles.liveCount());
    dataset.freeBubbles = String(freeBubbles.liveCount());
    dataset.bubblePops = String(host.hybrid?.world.freeBubbles.pops ?? 0);
    dataset.inclusions = String(inclusions.liveCount());
    dataset.eaten = String(eatenLetters.liveCount());
    dataset.welcome = host
      .samples()
      .filter((body) => body.mascot && !readingAttention(body.id))
      .map((body) => welcomeCue(body.id)?.kind ?? "")
      .filter(Boolean)
      .join(" ");
    dataset.reading = host
      .samples()
      .filter((body) => body.mascot)
      .map((body) => readingAttention(body.id)?.kind ?? "")
      .filter(Boolean)
      .join(" ");
    const renderQuality = quality.getSettings();
    dataset.quality = liveDocument.quality;
    dataset.caustic = String(renderQuality.causticSize);
    if (metrics?.allocatedBufferBytes != null) dataset.allocated = String(metrics.allocatedBufferBytes);
    else delete dataset.allocated;
    dataset.tethers = String(host.tethers().length);
    dataset.grafts = String(host.hybrid?.world.links.filter((link) => link.graft).length ?? 0);
    dataset.geometries = String(ports.memory().geometries);
    dataset.textures = String(ports.memory().textures);
    const bodyEvent = host.hybrid?.world.lastEvent;
    if (bodyEvent) dataset.bodyEvent = `${bodyEvent.type}:${bodyEvent.id}`;
    else delete dataset.bodyEvent;
  };
  const frame = (frameMs: number, bootHitch: boolean, liveTx: { id: TransactionId } | null): void => {
    dataset.transaction = liveTx ? liveTx.id : "";
    if (!bootHitch && frameMs > 0 && frameMs < 200) {
      frameSamples.push(frameMs);
      if (frameSamples.length > 180) frameSamples.shift();
    }
    if (frameSamples.length >= 45) {
      const stats = distribution(frameSamples);
      if (stats.p95Ms !== null) dataset.p95 = stats.p95Ms.toFixed(1);
      if (stats.medianMs !== null) dataset.median = stats.medianMs.toFixed(1);
      dataset.frameSamples = String(stats.samples);
    }
  };
  const reset = (): void => {
    frameSamples.length = 0;
    delete dataset.p95;
    delete dataset.median;
    delete dataset.bodyEvent;
  };
  const report = (report: DiagnosticReport, metrics: ReturnType<EngineHost["metrics"]>): void => {
    // Median and p95 per CPU stage, readable by recipes without opening the Debug panel.
    dataset.cpuStages = JSON.stringify(
      Object.fromEntries(
        Object.entries(report.cpu)
          .filter(([, s]) => s.samples)
          .map(([k, s]) => [k, [s.medianMs, s.p95Ms]]),
      ),
    );
    if (report.gpuFrame.samples) dataset.gpuFrame = JSON.stringify([report.gpuFrame.medianMs, report.gpuFrame.p95Ms]);
    ports.ui()?.setDiagnostics(
      JSON.stringify(
        {
          engine: ports.state().document.engine,
          environment: report.environment,
          phases: {
            preparation: report.preparationFrames,
            paused: report.pausedFrames,
            steady: report.frame.samples,
          },
          rendererTrackedResources: { ...ports.memory() },
          frame: report.frame,
          cpu: report.cpu,
          gpu: report.gpu,
          resources: metrics,
        },
        null,
        2,
      ),
    );
  };
  return { paint, frame, reset, report };
}

export function canvasEnvironment(renderer: WebGPURenderer, liveDocument: Readonly<SceneDocument>) {
  const info = (renderer.backend as unknown as { device: { adapterInfo?: Record<string, string> } }).device.adapterInfo;
  const adapter = info
    ? Object.fromEntries(["vendor", "architecture", "device", "description"].map((key) => [key, info[key] ?? ""]))
    : null;
  const environment = browserEnvironment(
      { engine: liveDocument.engine, quality: liveDocument.quality, document: liveDocument },
      adapter,
    ),
    size = renderer.getSize(new Vector2());
  environment.viewport = { width: size.x, height: size.y, dpr: renderer.getPixelRatio() };
  return environment;
}

export function beginDiagnosticGpuFrame(
  host: Pick<EngineHost, "hybrid" | "laboratory">,
  measuredTimestamp: number,
  target: DiagnosticsCollector,
  listener: BenchmarkGpuSampleListener | null,
): void {
  const attach = (s: import("../graphics/gpu-timing.ts").GpuTimingSample) => {
    if (listener) listener(s);
    else target.attachGpuSample(s.timestampMs, s.gpuMs);
  };
  host.hybrid?.surface.beginTiming(measuredTimestamp, attach);
  host.laboratory?.beginTiming(measuredTimestamp, attach);
}
