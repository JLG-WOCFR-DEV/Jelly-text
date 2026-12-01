import type { WebGPURenderer } from "three/webgpu";
import { ThreeGpuAdapter } from "../graphics/gpu-adapter.ts";
import { FIELD_WGSL, SCENE_FLOATS, packGpuScene } from "../sdf/gpu-field.ts";
import { bodySdf, evalDistance, evalField, FLAVOR_OPTICS, type BodySample, type Tether } from "../sdf/field.ts";
import { createCage } from "../physics/cage.ts";
import { MESH, SMOOTH } from "../constants.ts";
import { smin } from "../sdf/ops.ts";
import { BRICK_CELLS } from "../sdf/bricks.ts";
import { mascotGelColor } from "../sdf/mascot-optics.ts";
import { MASCOT_SHAPES } from "../sdf/mascot-shapes.ts";

type Vec3 = [number, number, number];
export type GpuFieldCheckScene = {
  name: string;
  samples: number;
  surfaceSamples: number;
  maxDistanceError: number;
  maxOpticalError: number;
  finite: boolean;
  seamError: number;
  passed: boolean;
};
export type GpuFieldCheckReport = {
  schemaVersion: 1;
  kind: "gpu-field-validation";
  passed: boolean;
  startedAt: string;
  finishedAt: string;
  device: string | null;
  distanceTolerance: number;
  opticalTolerance: number;
  scenes: GpuFieldCheckScene[];
  errors: string[];
};
const DISTANCE_TOLERANCE = 3e-6,
  OPTICAL_TOLERANCE = 2e-4;
const CHECK_WGSL = /* wgsl */ `
struct Result { distanceColor:vec4f, attenuation:vec4f };
@group(0) @binding(1) var<storage,read_write> result:array<Result>;
@group(0) @binding(2) var<storage,read> samples:array<vec4f>;
@compute @workgroup_size(64) fn verifyField(@builtin(global_invocation_id) id:vec3u){
  if(id.x>=params.dirty){return;}
  let p=samples[id.x].xyz;let optics=opticalField(p);
  result[id.x].distanceColor=vec4f(distanceField(p),optics.color);
  result[id.x].attenuation=vec4f(optics.atten,0.0);
}`;
function body(id: number, char: string, x = 0, extra: Partial<BodySample> = {}): BodySample {
  return {
    id,
    char,
    flavor: "lime",
    px: x,
    py: 0.06,
    pz: 0,
    squash: 1,
    scale: 1,
    slurp: 0,
    grabbing: false,
    grabLocalX: 0,
    grabLocalY: 0,
    grabLocalZ: 0,
    grabDispX: 0,
    grabDispY: 0,
    grabDispZ: 0,
    fusion: 0,
    radius: 0.055,
    shapeBlend: 0.001,
    ...extra,
  };
}
function fixtures(): { name: string; bodies: BodySample[]; links: Tether[] }[] {
  const cage = createCage(0.045, 0.055, 0.018);
  for (let i = 0; i < 8; i++) {
    (cage.displacements as number[])[i * 3] = i & 2 ? 0.004 : -0.004;
    (cage.displacements as number[])[i * 3 + 1] = i & 1 ? 0.003 : -0.003;
  }
  const a = body(1, "O", -0.034, { flavor: "strawberry", shapeBlend: 0.012 }),
    b = body(2, "O", 0.034, { flavor: "blueberry", shapeBlend: 0.012 });
  const link: Tether = {
    a: 1,
    b: 2,
    ax: -0.012,
    ay: 0.06,
    az: 0,
    bx: 0.02,
    by: 0.067,
    bz: 0.003,
    radius: 0.006,
    blend: 0.008,
    flavorA: a.flavor,
    flavorB: b.flavor,
  };
  return [
    ...["blob", "O", "B", "8", "J", "S", "2", "?", "!", "É", "Ç"].map((char) => ({
      name: `glyph-${char}`,
      bodies: [body(1, char)],
      links: [],
    })),
    {
      name: "geometry-and-squash",
      bodies: [body(1, "B", 0, { squash: 0.72, geometry: { size: 1.2, thickness: 1.8, roundness: 1.5 } })],
      links: [],
    },
    { name: "cage-inverse", bodies: [body(1, "O", 0, { cage })], links: [] },
    {
      name: "grab-fallback",
      bodies: [
        body(1, "J", 0, {
          grabbing: true,
          grabLocalX: 0.02,
          grabLocalY: 0.025,
          grabLocalZ: 0,
          grabDispX: 0.012,
          grabDispY: 0.008,
          grabDispZ: 0.003,
        }),
      ],
      links: [],
    },
    { name: "smooth-optical-union", bodies: [a, b], links: [] },
    { name: "tether-optical-projection", bodies: [a, b], links: [link] },
    { name: "brick-shared-boundary", bodies: [body(1, "O", MESH.cell * BRICK_CELLS)], links: [] },
    { name: "mascot-drop", bodies: [body(1, "blob", 0, { mascot: true })], links: [] },
    { name: "mascot-yaw", bodies: [body(1, "blob", 0, { mascot: true, yaw: Math.PI / 2 })], links: [] },
    ...MASCOT_SHAPES.slice(1).flatMap(({ id }) => [
      { name: `shape-${id}`, bodies: [body(1, "blob", 0, { mascot: true, mascotShape: id })], links: [] },
      {
        name: `shape-${id}-deformed`,
        bodies: [
          body(1, "blob", 0, {
            mascot: true,
            mascotShape: id,
            squash: 0.72,
            yaw: 0.8,
            cage,
            dents: [{ point: [-0.035, 0, 0] as const, normal: [1, 0, 0] as const, radius: 0.038, depth: 0.01 }],
          }),
        ],
        links: [],
      },
      {
        name: `shape-${id}-fusion`,
        bodies: [
          body(1, "blob", 0, { mascot: true, mascotShape: id, shapeBlend: 0.012 }),
          body(2, "O", 0.04, { shapeBlend: 0.012 }),
        ],
        links: [],
      },
    ]),
    ...[0, Math.PI / 2].map((yaw) => ({
      name: `obstacle-pressure-${yaw}`,
      bodies: [
        body(1, "blob", 0, {
          mascot: true,
          yaw,
          dents: [
            { point: [-0.042, 0, 0] as const, normal: [1, 0, 0] as const, radius: 0.04, depth: 0.014 },
            { point: [0.042, 0, 0] as const, normal: [-1, 0, 0] as const, radius: 0.04, depth: 0.014 },
          ],
        }),
      ],
      links: [],
    })),
    {
      name: "one-side-recovered",
      bodies: [
        body(1, "blob", 0, {
          mascot: true,
          dents: [
            { point: [-0.042, 0, 0], normal: [1, 0, 0], radius: 0.04, depth: 0 },
            { point: [0.042, 0, 0], normal: [-1, 0, 0], radius: 0.04, depth: 0.009 },
          ],
        }),
      ],
      links: [],
    },
  ];
}
function samplePositions(bodies: BodySample[]): Vec3[] {
  const points: Vec3[] = [];
  // Stable stratified positions near the glyphs. f32 coercion matches GPU input.
  const center = bodies.reduce((sum, b) => sum + b.px, 0) / bodies.length;
  for (let z = 0; z < 4; z++)
    for (let y = 0; y < 6; y++)
      for (let x = 0; x < 7; x++) points.push([center + (x - 3) * 0.015, 0.06 + (y - 2.5) * 0.017, (z - 1.5) * 0.01]);
  // Two adjacent bricks must evaluate their common world-space face identically.
  const boundary = MESH.cell * BRICK_CELLS;
  for (let i = 0; i < 9; i++) {
    const y = (i - 4) * MESH.cell + 0.06;
    points.push([0 + BRICK_CELLS * MESH.cell, y, 0], [boundary + 0 * MESH.cell, y, 0]);
  }
  return points.map((p) => p.map(Math.fround) as Vec3);
}
/** Explicit diagnostic readback. The normal renderer never needs these buffers. */
function bodyPigmentReference(p: Vec3, bodies: BodySample[]): number[] {
  let distance = 1e9,
    color = [1, 1, 1],
    atten = [1, 1, 1];
  for (const body of bodies) {
    if (body.slurp >= 0.98) continue;
    const d = bodySdf(...p, body),
      k = body.shapeBlend ?? SMOOTH.kMin + (SMOOTH.kMax - SMOOTH.kMin) * body.fusion;
    const weight = k >= 0.000001 ? Math.max(0, Math.min(1, 0.5 + (0.5 * (distance - d)) / k)) : d <= distance ? 1 : 0;
    const optics = FLAVOR_OPTICS[body.flavor],
      pigment = body.mascot ? mascotGelColor(optics.color) : optics.color;
    color = color.map((value, i) => value + (pigment[i]! - value) * weight);
    atten = atten.map((value, i) => value + (optics.absorption[i]! - value) * weight);
    distance = smin(distance, d, k);
  }
  return [...color, ...atten];
}
export async function verifyGpuField(renderer: WebGPURenderer): Promise<GpuFieldCheckReport> {
  const report: GpuFieldCheckReport = {
    schemaVersion: 1,
    kind: "gpu-field-validation",
    passed: false,
    startedAt: new Date().toISOString(),
    finishedAt: "",
    device: null,
    distanceTolerance: DISTANCE_TOLERANCE,
    opticalTolerance: OPTICAL_TOLERANCE,
    scenes: [],
    errors: [],
  };
  const buffers: GPUBuffer[] = [];
  let readback: GPUBuffer | undefined;
  try {
    const device = new ThreeGpuAdapter(renderer).device;
    const adapterInfo = (device as GPUDevice & { adapterInfo?: { description?: string } }).adapterInfo;
    report.device = adapterInfo?.description ?? null;
    const make = (size: number, usage: number, label: string) => {
      const buffer = device.createBuffer({ size, usage, label });
      buffers.push(buffer);
      return buffer;
    };
    const staging = new Float32Array(SCENE_FLOATS);
    const scene = make(staging.byteLength, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, "diagnostic field scene");
    const output = make(256 * 32, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC, "diagnostic field results");
    const positions = make(256 * 16, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, "diagnostic field positions");
    const params = make(48, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, "diagnostic field params");
    readback = make(256 * 32, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST, "diagnostic field readback");
    const module = device.createShaderModule({ code: FIELD_WGSL + CHECK_WGSL, label: "field parity checks" });
    const compilation = await module.getCompilationInfo();
    const errors = compilation.messages.filter((message) => message.type === "error");
    if (errors.length)
      throw new Error(errors.map((message) => `WGSL ${message.lineNum}: ${message.message}`).join("\n"));
    const layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "read-only-storage" } },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
        { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: "read-only-storage" } },
        { binding: 8, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" } },
      ],
    });
    const pipeline = await device.createComputePipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      compute: { module, entryPoint: "verifyField" },
    });
    const bindGroup = device.createBindGroup({
      layout,
      entries: [
        { binding: 0, resource: { buffer: scene } },
        { binding: 1, resource: { buffer: output } },
        { binding: 2, resource: { buffer: positions } },
        { binding: 8, resource: { buffer: params } },
      ],
    });
    for (const fixture of fixtures()) {
      const points = samplePositions(fixture.bodies),
        positionData = new Float32Array(points.length * 4);
      points.forEach((p, i) => positionData.set(p, i * 4));
      staging.fill(0);
      packGpuScene(staging, fixture.bodies, fixture.links, [], []);
      const parameterData = new ArrayBuffer(48);
      new Uint32Array(parameterData).set([fixture.bodies.length, fixture.links.length, points.length, 0]);
      new Float32Array(parameterData)[4] = MESH.cell;
      device.queue.writeBuffer(scene, 0, staging);
      device.queue.writeBuffer(positions, 0, positionData);
      device.queue.writeBuffer(params, 0, parameterData);
      const encoder = device.createCommandEncoder(),
        pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bindGroup);
      pass.dispatchWorkgroups(Math.ceil(points.length / 64));
      pass.end();
      encoder.copyBufferToBuffer(output, 0, readback, 0, points.length * 32);
      device.queue.submit([encoder.finish()]);
      await readback.mapAsync(GPUMapMode.READ);
      const actual = new Float32Array(readback.getMappedRange()).slice(0, points.length * 8);
      readback.unmap();
      let maxDistanceError = 0,
        maxOpticalError = 0,
        surfaceSamples = 0,
        seamError = 0;
      const finite = actual.every(Number.isFinite) && points.every((point) => point.every(Number.isFinite));
      points.forEach((p, i) => {
        const distance = evalDistance(...p, fixture.bodies, fixture.links);
        maxDistanceError = Math.max(maxDistanceError, Math.abs(actual[i * 8]! - distance));
        if (Math.abs(distance) < 0.012) {
          surfaceSamples++;
          const hit = evalField(...p, fixture.bodies, fixture.links);
          // Mascot pigment has headroom before blending, including mixed unions.
          const expected =
            fixture.links.length === 0 && fixture.bodies.some((body) => body.mascot)
              ? bodyPigmentReference(p, fixture.bodies)
              : [hit.colorR, hit.colorG, hit.colorB, hit.attenR, hit.attenG, hit.attenB];
          expected.forEach((value, k) => {
            maxOpticalError = Math.max(maxOpticalError, Math.abs(actual[i * 8 + k + 1]! - value));
          });
        }
      });
      for (let i = 168; i < points.length; i += 2)
        for (let k = 0; k < 7; k++)
          seamError = Math.max(seamError, Math.abs(actual[i * 8 + k]! - actual[(i + 1) * 8 + k]!));
      const passed =
        finite &&
        surfaceSamples > 0 &&
        maxDistanceError <= DISTANCE_TOLERANCE &&
        maxOpticalError <= OPTICAL_TOLERANCE &&
        seamError === 0;
      report.scenes.push({
        name: fixture.name,
        samples: points.length,
        surfaceSamples,
        maxDistanceError,
        maxOpticalError,
        finite,
        seamError,
        passed,
      });
      if (!passed)
        report.errors.push(
          `${fixture.name}: distance=${maxDistanceError}, optics=${maxOpticalError}, seam=${seamError}, finite=${finite}`,
        );
    }
    report.passed = report.scenes.every((scene) => scene.passed) && report.scenes.length > 0;
  } catch (error) {
    report.errors.push(error instanceof Error ? error.message : String(error));
  } finally {
    try {
      readback?.unmap();
    } catch {
      /* Already unmapped or device lost. */
    }
    for (const buffer of buffers) buffer.destroy();
    report.finishedAt = new Date().toISOString();
  }
  return report;
}
