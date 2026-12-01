// Development-only GPU readback. Never imported by the application entry point.
import type * as THREE from "three/webgpu";
import { evalDistance, NO_TETHERS, type BodySample, type Tether } from "../src/sdf/field.ts";
import { MAX_BRICKS, VERTICES_PER_BRICK } from "../src/sdf/bricks.ts";

export async function inspectSurface(
  renderer: THREE.WebGPURenderer,
  geometry: THREE.BufferGeometry,
  bodies: readonly BodySample[],
  tethers: readonly Tether[] = NO_TETHERS,
) {
  // Compare readback against the same field that produced the mesh, including
  // physical necks. Freeze inputs before asynchronous GPU reads.
  bodies = structuredClone(bodies);
  tethers = structuredClone(tethers);
  const counts = new Uint32Array(await renderer.getArrayBufferAsync(geometry.getIndirect()!));
  const ranges: { first: number; count: number; factor: number }[] = [];
  for (let slot = 0; slot < MAX_BRICKS; slot++) {
    const o = slot * 8;
    if (counts[o + 4]) throw new Error(`Overflow in brick ${slot}`);
    if (counts[o]) ranges.push({ count: counts[o]!, first: counts[o + 2]!, factor: counts[o + 7]! });
  }
  ranges.sort((a, b) => a.first - b.first);
  let end = 0;
  for (const r of ranges) {
    if (r.first < end || r.count % 3 || r.first + r.count > MAX_BRICKS * VERTICES_PER_BRICK)
      throw new Error("Invalid or overlapping draw ranges");
    end = r.first + r.count;
  }
  if (!end) return { vertices: 0, ranges: 0, valid: true };
  const [position, normal, color] = await Promise.all(
    ["position", "normal", "jellyColor"].map(
      async (name) =>
        new Float32Array(
          await renderer.getArrayBufferAsync(geometry.getAttribute(name) as THREE.BufferAttribute, null, 0, end * 16),
        ),
    ),
  );
  let maxSurfaceError = 0,
    maxNormalError = 0;
  const fineErrors: number[] = [],
    coarseErrors: number[] = [],
    edges = new Map<string, number>();
  // Weld by distance, not rounded keys: almost equal float32 coordinates can
  // land on opposite quantization boundaries without an actual geometric crack.
  const bins = new Map<string, { id: number; p: number[] }[]>();
  const ids = new Map<number, string>();
  let nextId = 0;
  const vertexKey = (i: number): string => {
    const cached = ids.get(i);
    if (cached !== undefined) return cached;
    const p = Array.from(position!.slice(i * 4, i * 4 + 3)),
      cell = p.map((v) => Math.floor(v / 1e-6));
    for (let z = -1; z <= 1; z++)
      for (let y = -1; y <= 1; y++)
        for (let x = -1; x <= 1; x++) {
          const key = [cell[0]! + x, cell[1]! + y, cell[2]! + z].join(",");
          for (const candidate of bins.get(key) ?? [])
            if (Math.hypot(...p.map((v, k) => v - candidate.p[k]!)) < 1e-6) {
              const id = String(candidate.id);
              ids.set(i, id);
              return id;
            }
        }
    const key = cell.join(","),
      bucket = bins.get(key) ?? [],
      id = nextId++;
    bucket.push({ id, p });
    bins.set(key, bucket);
    ids.set(i, String(id));
    return String(id);
  };
  const distance = (ids: number[]) => {
    const p = [0, 0, 0];
    for (const id of ids) for (let k = 0; k < 3; k++) p[k]! += position![id * 4 + k]! / ids.length;
    return Math.abs(evalDistance(p[0]!, p[1]!, p[2]!, bodies, tethers));
  };
  for (const r of ranges) {
    for (let i = r.first; i < r.first + r.count; i++) {
      if (![0, 1, 2].every((k) => Number.isFinite(position![i * 4 + k]) && Number.isFinite(normal![i * 4 + k])))
        throw new Error("Non-finite GPU vertex");
      maxNormalError = Math.max(maxNormalError, Math.abs(Math.hypot(...normal!.slice(i * 4, i * 4 + 3)) - 1));
      if (color![i * 4 + 3]! < -0.9) maxSurfaceError = Math.max(maxSurfaceError, distance([i]));
    }
    for (let i = r.first; i < r.first + r.count; i += 3) {
      if (color![i * 4 + 3]! < -0.9) fineErrors.push(distance([i, i + 1, i + 2]));
      const keys = [vertexKey(i), vertexKey(i + 1), vertexKey(i + 2)];
      if (new Set(keys).size < 3) continue;
      for (let e = 0; e < 3; e++) {
        const key = [keys[e], keys[(e + 1) % 3]].sort().join("/");
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    if (r.factor === 4)
      for (let i = r.first; i < r.first + r.count; i += 12) {
        if (color![i * 4 + 3]! < -0.9) coarseErrors.push(distance([i, i + 4, i + 8]));
      }
  }
  const p95 = (values: number[]) =>
    values.length ? values.sort((a, b) => a - b)[Math.floor((values.length - 1) * 0.95)]! : null;
  const boundaryEdges = [...edges.values()].filter((n) => n === 1).length;
  return {
    valid: maxNormalError < 0.002 && maxSurfaceError < 0.0005 && boundaryEdges === 0,
    vertices: ranges.reduce((n, r) => n + r.count, 0),
    ranges: ranges.length,
    boundaryEdges,
    maxNormalError,
    maxSurfaceErrorMm: maxSurfaceError * 1000,
    coarseFacetP95Mm: coarseErrors.length ? p95(coarseErrors)! * 1000 : null,
    refinedFacetP95Mm: fineErrors.length ? p95(fineErrors)! * 1000 : null,
  };
}

/** Execute the production allocation shader against synthetic pressure cases.
 * No enormous scene or vertex buffers are needed to exercise the capacity guard. */
export async function inspectAllocation(renderer: THREE.WebGPURenderer) {
  const { ThreeGpuAdapter } = await import("../src/graphics/gpu-adapter.ts");
  const { FIELD_WGSL } = await import("../src/sdf/gpu-field.ts");
  const { MESH_WGSL } = await import("../src/sdf/gpu-mesher.ts");
  const adapter = new ThreeGpuAdapter(renderer),
    device = adapter.device;
  const draws = device.createBuffer({
    size: MAX_BRICKS * 32,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
  });
  const readback = device.createBuffer({
    size: MAX_BRICKS * 32,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  try {
    const module = device.createShaderModule({ code: FIELD_WGSL + MESH_WGSL });
    const layout = device.createBindGroupLayout({
      entries: [{ binding: 7, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } }],
    });
    const pipeline = await device.createComputePipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      compute: { module, entryPoint: "allocate" },
    });
    const group = device.createBindGroup({ layout, entries: [{ binding: 7, resource: { buffer: draws } }] });
    const results = [];
    for (const count of [300, 1200, 4002]) {
      const input = new Uint32Array(MAX_BRICKS * 8);
      for (let s = 0; s < MAX_BRICKS; s++) input[s * 8] = count;
      device.queue.writeBuffer(draws, 0, input);
      const encoder = device.createCommandEncoder(),
        pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(1);
      pass.end();
      encoder.copyBufferToBuffer(draws, 0, readback, 0, input.byteLength);
      device.queue.submit([encoder.finish()]);
      await readback.mapAsync(GPUMapMode.READ);
      const output = new Uint32Array(readback.getMappedRange()).slice();
      readback.unmap();
      const pool = MAX_BRICKS * VERTICES_PER_BRICK,
        factor = count * MAX_BRICKS <= pool / 4 ? 4 : 1;
      let end = 0,
        overflows = 0;
      for (let s = 0; s < MAX_BRICKS; s++) {
        const o = s * 8,
          expected = Math.min(count * factor, pool - end);
        if (
          output[o] !== 0 ||
          output[o + 2] !== end ||
          output[o + 6] !== expected ||
          output[o + 7] !== factor ||
          output[o + 4] !== Number(expected < count * factor)
        )
          throw new Error(`GPU allocation mismatch in case ${count}, slot ${s}`);
        end += expected;
        overflows += output[o + 4]!;
      }
      results.push({ baseVertices: count * MAX_BRICKS, factor, reserved: end, overflows, valid: true });
    }
    return results;
  } finally {
    readback.destroy();
    draws.destroy();
    adapter.dispose();
  }
}
