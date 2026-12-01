import {
  createDocumentCommandReplay,
  type JellyRuntimeAdapter,
  type SceneDocument,
  type AppCommand,
} from "../app/index.ts";
import type { EngineHost, EngineCheckpoint } from "../engines/host.ts";
import type { GrabState } from "../physics/world.ts";
import { releaseMascotControl } from "../physics/mascot-control.ts";
import { ReplayClock, type RecordedClip, type RecordedIntent } from "../services/recording.ts";
import { FrameSequenceExporter } from "../services/export.ts";
import { PngZipSink } from "../services/zip.ts";
import { exportDimensions } from "../graphics/capture-size.ts";
import { checkAbort } from "../services/abort.ts";

export type RuntimeReplayPorts = {
  host: Pick<
    EngineHost,
    "hybrid" | "physicalId" | "capture" | "restore" | "apply" | "samples" | "beginGrab" | "endGrab" | "step" | "dispose"
  >;
  capabilities: JellyRuntimeAdapter["getCapabilities"];
  document: () => Readonly<SceneDocument>;
  applyDocument: (
    command: AppCommand,
    next: Readonly<SceneDocument>,
    previous: Readonly<SceneDocument>,
  ) => Promise<void>;
  advanceTime: (seconds: number) => void;
  prepare: (document: Readonly<SceneDocument>) => Promise<void>;
  paused: () => boolean;
  setPaused: (paused: boolean) => void;
  setPlaying: (playing: boolean) => void;
  presentPlayback: (seconds: number, duration: number) => void;
  nextFrame: (signal: AbortSignal) => Promise<number>;
  capture: (width: number, height: number, signal: AbortSignal) => Promise<Blob>;
  aspect: () => number;
  progress: (message: string) => void;
};

/** Owns clip gesture state. All physics advances through the caller's simulation clock. */
export function createRuntimeReplay(ports: RuntimeReplayPorts) {
  const { host } = ports;
  let commandReplay: ReturnType<typeof createDocumentCommandReplay> | null = null;
  let replayGrab: GrabState | null = null;
  let replayWalk: { x: number; z: number; running?: boolean; active?: boolean } | null = null;
  let replayWalkId: string | null = null;
  let replayJumpPending = false;
  let replaySimulationPaused = false;
  let playClock: ReplayClock | null = null,
    playTime = 0;
  const success = () => ({ ok: true as const });
  const fail = (message: string) => ({ ok: false as const, code: "recoverable-error" as const, message });
  const applyIntent = async (intent: RecordedIntent): Promise<void> => {
    if (intent.type === "command") {
      if (!commandReplay) {
        const localAdapter: JellyRuntimeAdapter = {
          getCapabilities: ports.capabilities,
          captureCheckpoint: () => host.capture(),
          restoreCheckpoint: async (c, d) => host.restore(c as EngineCheckpoint, d),
          applyDocument: async (c, n, p) => {
            await ports.applyDocument(c, n, p);
          },
          perform: (c) => (c.type === "setPaused" ? success() : fail("Commande non rejouable dans ce clip.")),
        };
        commandReplay = createDocumentCommandReplay(localAdapter, structuredClone(ports.document()));
      }
      await commandReplay.apply(intent);
      // Only an explicit clip pause stops physics. A structural edit's internal pause
      // does not suspend the replay transport or swallow the rest of the recording.
      if (intent.command.type === "setPaused") replaySimulationPaused = intent.command.paused === true;
      return;
    }
    const id = host.physicalId(intent.objectId);
    if (id === null) throw new Error(`Objet du geste introuvable : ${intent.objectId}`);
    if (intent.type === "walk") {
      for (const body of host.hybrid?.world.bodies ?? [])
        if (body.id !== id || intent.active === false) releaseMascotControl(body);
      replayWalk = { x: intent.x, z: intent.z, running: intent.running, active: intent.active };
      replayWalkId = intent.objectId;
      return;
    }
    if (intent.type === "jump") {
      replayJumpPending = true;
      replayWalkId = intent.objectId;
      return;
    }
    if (intent.type === "bounce") {
      host.hybrid?.world.bounce([id]);
      return;
    }
    if (intent.type === "grab-start") {
      for (const body of host.hybrid?.world.bodies ?? []) releaseMascotControl(body);
      replayWalk = null;
      replayJumpPending = false;
      const object = host.samples().find((b) => b.id === id);
      if (!object) throw new Error("Point d’attache introuvable.");
      host.beginGrab(
        id,
        object.px + intent.localPoint[0],
        object.py + intent.localPoint[1],
        object.pz + intent.localPoint[2],
      );
      replayGrab = {
        bodyId: id,
        targetX: intent.target[0],
        targetY: intent.target[1],
        targetZ: intent.target[2],
        velX: 0,
        velY: 0,
        velZ: 0,
      };
    } else if (intent.type === "grab-move" && replayGrab) {
      [replayGrab.targetX, replayGrab.targetY, replayGrab.targetZ] = intent.target;
    } else if (intent.type === "grab-end") {
      host.endGrab(replayGrab);
      replayGrab = null;
    }
  };
  const replayLocomotion = (): void => {
    if (!host.hybrid || !replayWalkId || (!replayWalk && !replayJumpPending)) return;
    const id = host.physicalId(replayWalkId);
    if (id === null) return;
    const body = host.hybrid.world.bodies.find((item) => item.id === id);
    if (!body) return;
    if (replayWalk?.active === false && !replayJumpPending) releaseMascotControl(body);
    else
      body.control = {
        x: replayWalk?.x ?? 0,
        z: replayWalk?.z ?? 0,
        running: replayWalk?.running ?? false,
        jump: replayJumpPending || !!body.control?.jump,
      };
    replayJumpPending = false;
  };
  const stepReplay = (seconds: number) => {
    if (!replaySimulationPaused) {
      replayLocomotion();
      host.step(seconds, replayGrab);
      ports.advanceTime(seconds);
    }
  };
  const newClock = (source: RecordedClip<SceneDocument>) =>
    new ReplayClock(source, { apply: applyIntent, step: stepReplay });
  const reset = (): void => {
    replayGrab = null;
    replayWalk = null;
    replayWalkId = null;
    replayJumpPending = false;
    replaySimulationPaused = false;
    commandReplay = null;
  };
  const advanceTransport = async (dt: number, source: RecordedClip<SceneDocument>): Promise<boolean> => {
    if (!playClock) return false;
    playTime = Math.min(source.durationMs, playTime + dt * 1000);
    await playClock.advanceTo(playTime);
    return playClock.complete;
  };
  const play = async (source: RecordedClip<SceneDocument>, signal: AbortSignal) => {
    await ports.prepare(source.scene);
    playClock = newClock(source);
    playTime = 0;
    ports.setPlaying(true);
    ports.setPaused(false);
    // Both stamps come from the frame clock to avoid a backwards first target.
    let previous = await ports.nextFrame(signal);
    try {
      while (!playClock.complete) {
        const now = await ports.nextFrame(signal),
          dt = Math.max(0, (now - previous) / 1000);
        previous = now;
        if (!ports.paused()) {
          playTime = Math.min(source.durationMs, playTime + dt * 1000);
          await playClock.advanceTo(playTime, signal);
        }
        ports.presentPlayback(playTime / 1000, source.durationMs / 1000);
      }
      return { completed: true };
    } catch (error) {
      if (signal.aborted) return { cancelled: true };
      throw error;
    } finally {
      ports.setPlaying(false);
      playClock = null;
    }
  };
  const exportFrames = async (
    source: RecordedClip<SceneDocument>,
    size: Parameters<typeof exportDimensions>[0],
    fps: 30 | 60,
    signal: AbortSignal,
  ) => {
    const exporter = new FrameSequenceExporter(),
      sink = new PngZipSink(),
      dimensions = exportDimensions(size, ports.aspect());
    const manifest = await exporter.export({
      clip: source,
      ...dimensions,
      fps,
      signal,
      sink,
      createEngine: () => ({
        prepare: async (doc, s) => {
          checkAbort(s);
          await ports.prepare(doc);
        },
        apply: applyIntent,
        step: stepReplay,
        capture: ({ width, height, signal }) => ports.capture(width, height, signal),
        dispose: () => host.dispose(),
      }),
      onProgress: (p) => ports.progress(`Capture ${p.completedFrames} / ${p.totalFrames} images`),
    });
    if (!sink.blob) throw new Error("Archive PNG absente.");
    return { blob: sink.blob, filename: "jelly-animation.zip", manifest };
  };
  return {
    apply: applyIntent,
    step: stepReplay,
    clock: newClock,
    reset,
    play,
    exportFrames,
    advanceTransport,
    hasTransport: () => !!playClock,
    clearTransport: () => {
      playClock = null;
    },
  };
}

export function nextAnimationFrame(signal: AbortSignal): Promise<number> {
  return new Promise((resolve, reject) => {
    checkAbort(signal);
    const abort = () => {
      cancelAnimationFrame(id);
      reject(new DOMException("Annulé", "AbortError"));
    };
    const id = requestAnimationFrame((now) => {
      signal.removeEventListener("abort", abort);
      resolve(now);
    });
    signal.addEventListener("abort", abort, { once: true });
  });
}
