import { createDefaultDocument, LIGHT_PRESETS, validateScene } from "../app/index.ts";
import type { SceneDocument } from "../app/types.ts";
import { DEFAULT_FLAVOR } from "../flavors.ts";
import { FrameSequenceExporter } from "./export.ts";
import type { FrameSequenceManifest } from "./export.ts";
import { GestureRecorder } from "./recording.ts";
import type { RecordedClip } from "./recording.ts";
import { PngZipSink } from "./zip.ts";

export const MUTE_EXTRACT_NOTE = "Suite d’images muette sur le sol bois. Pas un fichier vidéo.";
export const MUTE_EXTRACT_SCENE = "mascot-studio-bois";

/** One blueberry mascot, wood floor, studio light, one bounce. The playground stays the source. */
export function createWoodWitnessClip(): RecordedClip<SceneDocument> {
  const scene = createDefaultDocument();
  scene.name = "Mascotte · Studio bleu";
  scene.floor = "wood";
  scene.quality = "high";
  scene.fusionMode = "off";
  scene.light = { ...LIGHT_PRESETS.soft };
  scene.text = "";
  scene.objects = [{
    id: "mascot-0",
    char: "blob",
    mascot: true,
    flavor: DEFAULT_FLAVOR,
    recipeId: "jelly",
    position: [0, 0.032, 0],
    geometry: { ...scene.defaults.geometry },
    parameters: { ...scene.defaults.parameters },
  }];
  scene.camera = { position: [0.06, 0.07, 0.13], target: [0, 0.04, 0] };
  const valid = validateScene(scene);
  const recorder = new GestureRecorder(valid, 60);
  recorder.record({ type: "bounce", objectId: "mascot-0" }, 180);
  return recorder.finish(1600);
}

export async function exportWoodWitness(options: {
  capture: (atMs: number, signal: AbortSignal) => Promise<Blob>;
  signal?: AbortSignal;
  fps?: 30 | 60;
  width?: number;
  height?: number;
}): Promise<{ blob: Blob; manifest: FrameSequenceManifest }> {
  const clip = createWoodWitnessClip();
  const exporter = new FrameSequenceExporter();
  const sink = new PngZipSink();
  const manifest = await exporter.export({
    clip,
    width: options.width ?? 1080,
    height: options.height ?? 1080,
    fps: options.fps ?? 30,
    signal: options.signal,
    sink,
    annotation: { medium: "png-sequence", note: MUTE_EXTRACT_NOTE, sceneId: MUTE_EXTRACT_SCENE },
    createEngine: () => ({
      prepare: async () => {},
      apply: async () => {},
      step: () => {},
      capture: ({ atMs, signal }) => options.capture(atMs, signal),
      dispose: () => {},
    }),
  });
  if (!sink.blob) throw new Error("Archive PNG absente.");
  return { blob: sink.blob, manifest };
}
