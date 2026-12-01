import type { ExportedFrame, FrameSequenceManifest, FrameSequenceSink } from "./export.ts";
import { checkAbort } from "./abort.ts";

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of data) c = CRC_TABLE[(c ^ byte) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Bounded ZIP with stored PNG payloads. The budget includes all ZIP metadata.
 * A sink is single-use; abort also invalidates an in-flight asynchronous byte read.
 */
export class PngZipSink implements FrameSequenceSink {
  private parts: BlobPart[] = [];
  private directory: ArrayBuffer[] = [];
  private offset = 0;
  private directoryBytes = 0;
  private files = 0;
  private frames = 0;
  private writing = false;
  private generation = 0;
  private state: "open" | "complete" | "aborted" = "open";
  private readonly byteLimit: number;
  blob: Blob | null = null;

  constructor(byteLimit = 256 * 1024 * 1024) {
    if (!Number.isSafeInteger(byteLimit) || byteLimit <= 0 || byteLimit > 0xffffffff) {
      throw new Error("Le budget ZIP doit être un nombre entier positif d’octets, inférieur à 4 Go.");
    }
    this.byteLimit = byteLimit;
  }

  async writeFrame(frame: ExportedFrame, signal: AbortSignal): Promise<void> {
    checkAbort(signal);
    this.assertOpen();
    if (this.writing) throw new Error("Une image est déjà en cours d’écriture.");
    if (
      !Number.isInteger(frame.index) ||
      frame.index !== this.frames ||
      frame.index >= 65534 ||
      frame.filename !== `frame-${String(frame.index).padStart(6, "0")}.png` ||
      !Number.isFinite(frame.atMs) ||
      frame.atMs < 0
    ) {
      throw new Error("Nom ou ordre d’image invalide pour la séquence PNG.");
    }
    if (frame.png.type !== "image/png" || frame.png.size === 0) throw new Error("L’image doit être un PNG non vide.");
    this.writing = true;
    try {
      await this.add(frame.filename, frame.png, signal);
      this.assertOpen();
      this.frames++;
      checkAbort(signal);
    } catch (error) {
      if (signal.aborted) await this.abort();
      throw error;
    } finally {
      this.writing = false;
    }
  }

  private assertOpen(): void {
    if (this.state !== "open")
      throw new Error(this.state === "aborted" ? "L’archive a été annulée." : "L’archive est déjà terminée.");
  }

  private async add(name: string, blob: Blob, signal?: AbortSignal): Promise<void> {
    this.assertOpen();
    if (this.files >= 65535) throw new Error("Le nombre maximal de fichiers ZIP est atteint.");
    const generation = this.generation;
    const nameBytes = new TextEncoder().encode(name);
    const localLength = 30 + nameBytes.length;
    const centralLength = 46 + nameBytes.length;
    const finalBytes = this.offset + localLength + blob.size + this.directoryBytes + centralLength + 22;
    if (finalBytes > this.byteLimit || finalBytes > 0xffffffff) {
      throw new Error(
        `La séquence dépasse le budget de ${this.byteLimit.toLocaleString("fr-FR")} octets, métadonnées ZIP incluses. Raccourcis l’enregistrement.`,
      );
    }
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (signal) checkAbort(signal);
    this.assertOpen();
    if (generation !== this.generation) throw new Error("L’écriture a été annulée.");
    if (bytes.byteLength !== blob.size) throw new Error("La taille de l’image lue est incohérente.");
    const crc = crc32(bytes);
    const local = new Uint8Array(localLength),
      lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 names; stored method remains zero.
    lv.setUint16(12, 0x0021, true); // Deterministic valid DOS date: 1980-01-01.
    lv.setUint32(14, crc, true);
    lv.setUint32(18, bytes.length, true);
    lv.setUint32(22, bytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);

    const central = new Uint8Array(centralLength),
      cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(14, 0x0021, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, bytes.length, true);
    cv.setUint32(24, bytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, this.offset, true);
    central.set(nameBytes, 46);
    this.parts.push(local.buffer as ArrayBuffer, blob);
    this.directory.push(central.buffer as ArrayBuffer);
    this.offset += local.length + bytes.length;
    this.directoryBytes += central.length;
    this.files++;
  }

  async complete(manifest: FrameSequenceManifest): Promise<void> {
    this.assertOpen();
    if (this.writing) throw new Error("Une image est encore en cours d’écriture.");
    if (
      manifest.format !== "jelly-png-sequence" ||
      manifest.version !== 1 ||
      manifest.loop !== false ||
      manifest.filenamePattern !== "frame-000000.png" ||
      manifest.frameCount !== this.frames ||
      this.frames === 0 ||
      ![manifest.width, manifest.height].every((value) => Number.isInteger(value) && value > 0 && value <= 8192) ||
      !Number.isInteger(manifest.fps) ||
      manifest.fps < 1 ||
      manifest.fps > 120 ||
      !Number.isFinite(manifest.durationMs) ||
      manifest.durationMs < 0 ||
      manifest.durationMs > 120000
    ) {
      throw new Error("Le manifeste ne correspond pas aux images écrites.");
    }
    this.writing = true;
    try {
      await this.add("manifest.json", new Blob([JSON.stringify(manifest, null, 2)], { type: "application/json" }));
      this.assertOpen();
      const end = new Uint8Array(22),
        view = new DataView(end.buffer);
      view.setUint32(0, 0x06054b50, true);
      view.setUint16(8, this.files, true);
      view.setUint16(10, this.files, true);
      view.setUint32(12, this.directoryBytes, true);
      view.setUint32(16, this.offset, true);
      this.blob = new Blob([...this.parts, ...this.directory, end.buffer], { type: "application/zip" });
      this.parts = [];
      this.directory = [];
      this.state = "complete";
    } catch (error) {
      await this.abort();
      throw error;
    } finally {
      this.writing = false;
    }
  }

  async abort(): Promise<void> {
    this.generation++;
    this.state = "aborted";
    this.parts = [];
    this.directory = [];
    this.blob = null;
    this.offset = this.directoryBytes = this.files = this.frames = 0;
  }
}
