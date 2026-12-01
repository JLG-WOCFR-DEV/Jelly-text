import * as THREE from "three/webgpu";
import { exportDimensions, capturePng } from "../src/graphics/capture.ts";
import { PngZipSink } from "../src/services/zip.ts";
import type { ExportedFrame, FrameSequenceManifest } from "../src/services/export.ts";
function assert(value: unknown, message: string): void {
  if (!value) throw new Error(message);
}
function equal(a: unknown, b: unknown, message: string): void {
  assert(JSON.stringify(a) === JSON.stringify(b), `${message}: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`);
}
async function rejects(fn: () => unknown | Promise<unknown>, message: string): Promise<void> {
  let rejected = false;
  try {
    await fn();
  } catch {
    rejected = true;
  }
  assert(rejected, message);
}
const pngBytes = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aTqkAAAAASUVORK5CYII="),
  (c) => c.charCodeAt(0),
);
const png = new Blob([pngBytes], { type: "image/png" });
const signal = new AbortController().signal;
const frame = (index: number, blob: Blob = png): ExportedFrame => ({
  index,
  atMs: (index * 1000) / 30,
  filename: `frame-${String(index).padStart(6, "0")}.png`,
  png: blob,
});
const manifest = (frameCount: number): FrameSequenceManifest => ({
  format: "jelly-png-sequence",
  version: 1,
  width: 1080,
  height: 1080,
  fps: 30,
  durationMs: (Math.max(0, frameCount - 1) * 1000) / 30,
  frameCount,
  filenamePattern: "frame-000000.png",
  loop: false,
});

// Independent bit-by-bit CRC oracle, not the implementation's lookup table.
function crcReference(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
assert(
  crcReference(new TextEncoder().encode("123456789")) === 0xcbf43926,
  "independent CRC matches published reference vector",
);
async function parseZip(blob: Blob): Promise<Map<string, Uint8Array>> {
  const bytes = new Uint8Array(await blob.arrayBuffer()),
    view = new DataView(bytes.buffer),
    end = bytes.length - 22;
  assert(end >= 0 && view.getUint32(end, true) === 0x06054b50, "EOCD is present exactly at archive end");
  assert(view.getUint16(end + 4, true) === 0 && view.getUint16(end + 6, true) === 0, "archive uses one disk");
  const count = view.getUint16(end + 10, true),
    size = view.getUint32(end + 12, true),
    start = view.getUint32(end + 16, true);
  assert(
    view.getUint16(end + 8, true) === count && start + size === end,
    "central directory offsets and count agree with EOCD",
  );
  const files = new Map<string, Uint8Array>();
  let position = start,
    expectedLocal = 0;
  for (let i = 0; i < count; i++) {
    assert(view.getUint32(position, true) === 0x02014b50, "central directory entry signature");
    const method = view.getUint16(position + 10, true),
      flags = view.getUint16(position + 8, true),
      crc = view.getUint32(position + 16, true),
      length = view.getUint32(position + 20, true),
      plain = view.getUint32(position + 24, true);
    const nameLength = view.getUint16(position + 28, true),
      extra = view.getUint16(position + 30, true),
      comment = view.getUint16(position + 32, true),
      local = view.getUint32(position + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(position + 46, position + 46 + nameLength));
    assert(method === 0 && plain === length, "PNG ZIP entries use stored payloads");
    assert(local === expectedLocal, "local offsets identify contiguous records");
    assert(view.getUint32(local, true) === 0x04034b50, "local entry signature");
    assert(
      view.getUint16(local + 6, true) === flags && view.getUint16(local + 8, true) === method,
      "local and central flags/method agree",
    );
    assert(
      view.getUint32(local + 14, true) === crc &&
        view.getUint32(local + 18, true) === length &&
        view.getUint32(local + 22, true) === plain,
      "local CRC and lengths agree",
    );
    const localNameLength = view.getUint16(local + 26, true),
      localExtra = view.getUint16(local + 28, true);
    assert(
      new TextDecoder().decode(bytes.subarray(local + 30, local + 30 + localNameLength)) === name,
      "local and central filenames agree",
    );
    const payloadStart = local + 30 + localNameLength + localExtra,
      payload = bytes.slice(payloadStart, payloadStart + length);
    assert(crcReference(payload) === crc, "payload CRC is independently verified");
    assert(!files.has(name), "archive contains no duplicate names");
    files.set(name, payload);
    expectedLocal = payloadStart + length;
    position += 46 + nameLength + extra + comment;
  }
  assert(position === end && expectedLocal === start, "directory and payload regions have exact lengths");
  return files;
}
const zip = new PngZipSink();
await zip.writeFrame(frame(0), signal);
await zip.writeFrame(frame(1), signal);
const expectedManifest = manifest(2);
await zip.complete(expectedManifest);
assert(zip.blob?.type === "application/zip", "complete publishes ZIP MIME type");
const entries = await parseZip(zip.blob!);
equal([...entries.keys()], ["frame-000000.png", "frame-000001.png", "manifest.json"], "archive names");
equal([...entries.get("frame-000000.png")!], [...pngBytes], "PNG bytes preserved verbatim");
equal(
  JSON.parse(new TextDecoder().decode(entries.get("manifest.json"))),
  expectedManifest,
  "manifest metadata roundtrips through ZIP",
);
const exact = new PngZipSink(zip.blob!.size);
await exact.writeFrame(frame(0), signal);
await exact.writeFrame(frame(1), signal);
await exact.complete(expectedManifest);
assert(exact.blob!.size === zip.blob!.size, "exact final archive byte budget accepted");
const short = new PngZipSink(zip.blob!.size - 1);
await short.writeFrame(frame(0), signal);
await short.writeFrame(frame(1), signal);
await rejects(() => short.complete(expectedManifest), "manifest and EOCD obey final byte budget");
assert(short.blob === null, "overbudget completion never publishes archive");
const small = new PngZipSink(png.size + 1);
await rejects(
  () => small.writeFrame(frame(0), signal),
  "capacity counts ZIP headers and directory, not only PNG payload",
);
await rejects(() => zip.writeFrame(frame(2), signal), "completed archive is immutable");
await rejects(() => zip.complete(expectedManifest), "cannot complete twice");
const badName = new PngZipSink();
await rejects(
  () => badName.writeFrame({ ...frame(0), filename: "../outside.png" }, signal),
  "reject path-bearing filenames",
);
await rejects(
  () => badName.writeFrame({ ...frame(0), filename: "frame-000001.png" }, signal),
  "filename must match frame index",
);
await rejects(() => badName.writeFrame(frame(2), signal), "frame sequence cannot skip indices");
await badName.writeFrame(frame(0), signal);
await rejects(() => badName.writeFrame(frame(0), signal), "duplicate frame index rejected");
await rejects(() => badName.complete(manifest(2)), "manifest cannot claim unwritten frames");
await badName.complete(manifest(1));
assert((await parseZip(badName.blob!)).size === 2, "validation failure leaves prior entries valid");
const cancelled = new PngZipSink();
await cancelled.writeFrame(frame(0), signal);
await cancelled.abort();
assert(cancelled.blob === null, "abort clears partial publication");
await cancelled.abort();
await rejects(() => cancelled.complete(manifest(1)), "aborted sink cannot become a completed archive");
const preabort = new AbortController();
preabort.abort();
const untouched = new PngZipSink();
await rejects(() => untouched.writeFrame(frame(0), preabort.signal), "preaborted write rejected");
await untouched.writeFrame(frame(0), signal);
await untouched.complete(manifest(1));
let releaseRead: ((value: ArrayBuffer) => void) | undefined;
class SlowBlob extends Blob {
  override arrayBuffer(): Promise<ArrayBuffer> {
    return new Promise((resolve) => {
      releaseRead = resolve;
    });
  }
}
const racing = new PngZipSink(),
  pending = racing.writeFrame(frame(0, new SlowBlob([pngBytes], { type: "image/png" })), signal);
await racing.abort();
releaseRead!(pngBytes.buffer.slice(0) as ArrayBuffer);
await rejects(() => pending, "abort during byte read cannot resurrect partial data");
assert(racing.blob === null, "late async write cannot publish after abort");
let releaseConcurrent: ((value: ArrayBuffer) => void) | undefined;
class ConcurrentBlob extends Blob {
  override arrayBuffer(): Promise<ArrayBuffer> {
    return new Promise((resolve) => {
      releaseConcurrent = resolve;
    });
  }
}
const serial = new PngZipSink(),
  firstWrite = serial.writeFrame(frame(0, new ConcurrentBlob([pngBytes], { type: "image/png" })), signal);
await rejects(() => serial.writeFrame(frame(0), signal), "concurrent writes cannot duplicate frame index");
await rejects(() => serial.complete(manifest(1)), "cannot finalize a pending frame");
releaseConcurrent!(pngBytes.buffer.slice(0) as ArrayBuffer);
await firstWrite;
await serial.complete(manifest(1));
assert((await parseZip(serial.blob!)).size === 2, "rejected concurrent operation preserves valid pending write");
await rejects(() => new PngZipSink(NaN), "invalid byte budget rejected");
await rejects(() => new PngZipSink(0), "empty byte budget rejected");

for (const size of [1080, 2160] as const) {
  equal(exportDimensions(size, 1), { width: size, height: size }, "square dimensions");
  equal(exportDimensions(size, 2), { width: size, height: size / 2 }, "landscape dimensions");
  equal(exportDimensions(size, 0.5), { width: size / 2, height: size }, "portrait dimensions");
}
for (const ratio of [0, -1, NaN, Infinity, 0.2, 4.1])
  await rejects(() => exportDimensions(1080, ratio), "invalid export ratio rejected");
await rejects(() => exportDimensions(720 as 1080, 1), "unsupported long-side size rejected");

let width = 800,
  height = 600,
  dpr = 2,
  target: unknown = { name: "original" },
  renders = 0;
const oldTarget = target,
  camera = new THREE.PerspectiveCamera(36, 4 / 3, 0.01, 8);
let encode: (callback: BlobCallback) => void = (callback) => queueMicrotask(() => callback(png));
const renderer = {
  backend: { device: { limits: { maxTextureDimension2D: 8192 } } },
  getSize: (v: THREE.Vector2) => v.set(width, height),
  getPixelRatio: () => dpr,
  getRenderTarget: () => target,
  setPixelRatio: (value: number) => {
    dpr = value;
  },
  setSize: (w: number, h: number) => {
    width = w;
    height = h;
  },
  setRenderTarget: (value: unknown) => {
    target = value;
  },
  domElement: { toBlob: (callback: BlobCallback) => encode(callback) },
} as unknown as THREE.WebGPURenderer;
const restored = () => {
  equal([width, height, dpr, camera.aspect], [800, 600, 2, 4 / 3], "capture restores size, DPR and camera aspect");
  assert(target === oldTarget, "capture restores render target");
};
const capture = () =>
  capturePng(
    renderer,
    camera,
    () => {
      renders++;
      equal([width, height, dpr, camera.aspect], [1080, 540, 1, 2], "capture uses requested viewport");
    },
    1080,
    540,
    signal,
  );
assert((await capture()).size === png.size, "successful capture returns PNG");
restored();
encode = (callback) => callback(null);
await rejects(capture, "empty encoder result rejected");
restored();
encode = (callback) => callback(new Blob([], { type: "image/png" }));
await rejects(capture, "zero-byte encoder result rejected");
restored();
encode = () => {
  throw new Error("encoder failure");
};
await rejects(capture, "encoder exception rejected");
restored();
await rejects(
  () =>
    capturePng(
      renderer,
      camera,
      () => {
        throw new Error("render failed");
      },
      1080,
      540,
      signal,
    ),
  "render failure rejected",
);
restored();
const during = new AbortController();
encode = (callback) => {
  during.abort();
  queueMicrotask(() => callback(png));
};
await rejects(
  () => capturePng(renderer, camera, () => {}, 1080, 540, during.signal),
  "abort after encoding restores viewer",
);
restored();
const previousRenders = renders;
await rejects(
  () => capturePng(renderer, camera, () => renders++, 1080, 540, preabort.signal),
  "preaborted capture rejected before mutation",
);
assert(renders === previousRenders, "aborted capture never renders");
restored();
await rejects(() => capturePng(renderer, camera, () => {}, 9000, 1, signal), "GPU texture limit checked");
await rejects(() => capturePng(renderer, camera, () => {}, 8000, 8000, signal), "pixel allocation limit checked");
restored();
encode = (callback) => callback(png);
for (const dimensions of [
  [0, 540],
  [-1, 540],
  [NaN, 540],
  [1080, 0],
  [1080, -1],
  [1080, NaN],
  [1080.5, 540],
  [1080, 540.5],
]) {
  let touched = false;
  await rejects(
    () =>
      capturePng(
        renderer,
        camera,
        () => {
          touched = true;
        },
        dimensions[0]!,
        dimensions[1]!,
        signal,
      ),
    "capture dimensions must be finite positive integers",
  );
  assert(!touched, "invalid dimensions rejected before rendering");
  restored();
}
console.log(
  "verify-capture: ok (ZIP parser, CRC, local/central offsets, names, manifest, capacity, abort race, capture dimensions and cleanup)",
);
