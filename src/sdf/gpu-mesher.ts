import * as THREE from "three/webgpu";
import { edgeTable, triTable } from "three/addons/objects/MarchingCubes.js";
import type { McMesh } from "./marching-cubes.ts";

/**
 * GPU marching cubes over a dense SDF field. The first completed readback
 * is returned synchronously on later frames (one-frame delay). CPU meshing
 * covers the current frame until a GPU result exists.
 */
export class GpuMesher {
  private device: GPUDevice | null = null;
  private pipeline: GPUComputePipeline | null = null;
  private bindLayout: GPUBindGroupLayout | null = null;
  private edgeBuffer: GPUBuffer | null = null;
  private triBuffer: GPUBuffer | null = null;
  private last: McMesh | null = null;
  private lastKey = "";
  private pendingKey = "";
  private busy = false;
  private maxVerts = 80_000;

  async init(renderer: THREE.WebGPURenderer): Promise<void> {
    const backend = renderer.backend as unknown as { device?: GPUDevice };
    const device = backend.device;
    if (!device) {
      return;
    }
    this.device = device;
    this.edgeBuffer = device.createBuffer({
      size: edgeTable.byteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    this.triBuffer = device.createBuffer({
      size: triTable.byteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(this.edgeBuffer, 0, edgeTable);
    device.queue.writeBuffer(this.triBuffer, 0, triTable);

    const code = GPU_MC_WGSL;
    const module = device.createShaderModule({ code });
    this.bindLayout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "read-only-storage" } },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "read-only-storage" } },
        { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: "read-only-storage" } },
        { binding: 3, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
        { binding: 4, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
        { binding: 5, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" } },
      ],
    });
    this.pipeline = device.createComputePipeline({
      layout: device.createPipelineLayout({ bindGroupLayouts: [this.bindLayout] }),
      compute: { module, entryPoint: "main" },
    });
  }

  tryPolygonize(
    field: Float32Array,
    nx: number,
    ny: number,
    nz: number,
    originX: number,
    originY: number,
    originZ: number,
    cell: number,
    key: string,
  ): McMesh | null {
    if (key !== this.lastKey) {
      this.last = null;
    }
    this.pendingKey = key;
    if (!this.device || !this.pipeline || !this.bindLayout || this.busy) {
      return this.lastKey === key ? this.last : null;
    }
    this.kick(field, nx, ny, nz, originX, originY, originZ, cell, key);
    return this.lastKey === key ? this.last : null;
  }

  private kick(
    field: Float32Array,
    nx: number,
    ny: number,
    nz: number,
    originX: number,
    originY: number,
    originZ: number,
    cell: number,
    jobKey: string,
  ): void {
    const device = this.device;
    const pipeline = this.pipeline;
    const layout = this.bindLayout;
    const edgeBuffer = this.edgeBuffer;
    const triBuffer = this.triBuffer;
    if (!device || !pipeline || !layout || !edgeBuffer || !triBuffer) {
      return;
    }
    this.busy = true;

    const params = new Float32Array(64);
    params.set([nx, ny, nz, originX, originY, originZ, cell, this.maxVerts]);
    const paramBuffer = device.createBuffer({
      size: params.byteLength,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(paramBuffer, 0, params);

    const fieldBuffer = device.createBuffer({
      size: field.byteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(fieldBuffer, 0, field);

    const vertFloats = this.maxVerts * 13;
    const vertBuffer = device.createBuffer({
      size: vertFloats * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    });
    const counterBuffer = device.createBuffer({
      size: 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(counterBuffer, 0, new Uint32Array([0]));

    const bindGroup = device.createBindGroup({
      layout,
      entries: [
        { binding: 0, resource: { buffer: fieldBuffer } },
        { binding: 1, resource: { buffer: edgeBuffer } },
        { binding: 2, resource: { buffer: triBuffer } },
        { binding: 3, resource: { buffer: vertBuffer } },
        { binding: 4, resource: { buffer: counterBuffer } },
        { binding: 5, resource: { buffer: paramBuffer } },
      ],
    });

    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.dispatchWorkgroups(Math.ceil((nx - 1) / 4), Math.ceil((ny - 1) / 4), Math.ceil((nz - 1) / 4));
    pass.end();

    const counterRead = device.createBuffer({
      size: 4,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const vertRead = device.createBuffer({
      size: vertFloats * 4,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    encoder.copyBufferToBuffer(counterBuffer, 0, counterRead, 0, 4);
    encoder.copyBufferToBuffer(vertBuffer, 0, vertRead, 0, vertFloats * 4);
    device.queue.submit([encoder.finish()]);

    void Promise.all([counterRead.mapAsync(GPUMapMode.READ), vertRead.mapAsync(GPUMapMode.READ)])
      .then(() => {
        const count = new Uint32Array(counterRead.getMappedRange().slice(0))[0] ?? 0;
        const src = new Float32Array(vertRead.getMappedRange().slice(0));
        const vertexCount = Math.min(this.maxVerts, count);
        const positions = new Float32Array(vertexCount * 3);
        const normals = new Float32Array(vertexCount * 3);
        const colors = new Float32Array(vertexCount * 3);
        const attens = new Float32Array(vertexCount * 3);
        const thickness = new Float32Array(vertexCount);
        for (let i = 0; i < vertexCount; i++) {
          const o = i * 13;
          positions[i * 3] = src[o]!;
          positions[i * 3 + 1] = src[o + 1]!;
          positions[i * 3 + 2] = src[o + 2]!;
          normals[i * 3] = src[o + 3]!;
          normals[i * 3 + 1] = src[o + 4]!;
          normals[i * 3 + 2] = src[o + 5]!;
          colors[i * 3] = src[o + 6]!;
          colors[i * 3 + 1] = src[o + 7]!;
          colors[i * 3 + 2] = src[o + 8]!;
          attens[i * 3] = src[o + 9]!;
          attens[i * 3 + 1] = src[o + 10]!;
          attens[i * 3 + 2] = src[o + 11]!;
          thickness[i] = src[o + 12]!;
        }
        if (jobKey === this.pendingKey) {
          this.last = { positions, normals, colors, attens, thickness, vertexCount };
          this.lastKey = jobKey;
        }
        counterRead.unmap();
        vertRead.unmap();
        fieldBuffer.destroy();
        vertBuffer.destroy();
        counterBuffer.destroy();
        paramBuffer.destroy();
        counterRead.destroy();
        vertRead.destroy();
        this.busy = false;
      })
      .catch(() => {
        this.busy = false;
      });
  }

  dispose(): void {
    this.edgeBuffer?.destroy();
    this.triBuffer?.destroy();
    this.device = null;
  }
}

const GPU_MC_WGSL = /* wgsl */ `
struct Params {
  nx: f32,
  ny: f32,
  nz: f32,
  originX: f32,
  originY: f32,
  originZ: f32,
  cell: f32,
  maxVerts: f32,
};

@group(0) @binding(0) var<storage, read> field: array<f32>;
@group(0) @binding(1) var<storage, read> edgeTable: array<i32>;
@group(0) @binding(2) var<storage, read> triTable: array<i32>;
@group(0) @binding(3) var<storage, read_write> verts: array<f32>;
@group(0) @binding(4) var<storage, read_write> counter: array<atomic<u32>>;
@group(0) @binding(5) var<uniform> params: Params;

fn idx(i: i32, j: i32, k: i32) -> i32 {
  return i + i32(params.nx) * (j + i32(params.ny) * k);
}

fn lerpEdge(a: f32, b: f32, ax: f32, ay: f32, az: f32, bx: f32, by: f32, bz: f32) -> vec3f {
  let d = b - a;
  var t = 0.5;
  if (abs(d) > 1e-8) { t = clamp(-a / d, 0.0, 1.0); }
  return vec3f(ax, ay, az) + (vec3f(bx, by, bz) - vec3f(ax, ay, az)) * t;
}

@compute @workgroup_size(4, 4, 4)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = i32(id.x);
  let j = i32(id.y);
  let k = i32(id.z);
  if (i >= i32(params.nx) - 1 || j >= i32(params.ny) - 1 || k >= i32(params.nz) - 1) {
    return;
  }
  let c0 = field[idx(i, j, k)];
  let c1 = field[idx(i + 1, j, k)];
  let c2 = field[idx(i + 1, j, k + 1)];
  let c3 = field[idx(i, j, k + 1)];
  let c4 = field[idx(i, j + 1, k)];
  let c5 = field[idx(i + 1, j + 1, k)];
  let c6 = field[idx(i + 1, j + 1, k + 1)];
  let c7 = field[idx(i, j + 1, k + 1)];
  var cubeindex = 0;
  if (c0 < 0.0) { cubeindex |= 1; }
  if (c1 < 0.0) { cubeindex |= 2; }
  if (c2 < 0.0) { cubeindex |= 4; }
  if (c3 < 0.0) { cubeindex |= 8; }
  if (c4 < 0.0) { cubeindex |= 16; }
  if (c5 < 0.0) { cubeindex |= 32; }
  if (c6 < 0.0) { cubeindex |= 64; }
  if (c7 < 0.0) { cubeindex |= 128; }
  let bits = edgeTable[cubeindex];
  if (bits == 0) { return; }
  let x0 = params.originX + f32(i) * params.cell;
  let y0 = params.originY + f32(j) * params.cell;
  let z0 = params.originZ + f32(k) * params.cell;
  let cell = params.cell;
  var vlist: array<vec3f, 12>;
  if ((bits & 1) != 0) { vlist[0] = lerpEdge(c0, c1, x0, y0, z0, x0 + cell, y0, z0); }
  if ((bits & 2) != 0) { vlist[1] = lerpEdge(c1, c2, x0 + cell, y0, z0, x0 + cell, y0, z0 + cell); }
  if ((bits & 4) != 0) { vlist[2] = lerpEdge(c2, c3, x0 + cell, y0, z0 + cell, x0, y0, z0 + cell); }
  if ((bits & 8) != 0) { vlist[3] = lerpEdge(c3, c0, x0, y0, z0 + cell, x0, y0, z0); }
  if ((bits & 16) != 0) { vlist[4] = lerpEdge(c4, c5, x0, y0 + cell, z0, x0 + cell, y0 + cell, z0); }
  if ((bits & 32) != 0) { vlist[5] = lerpEdge(c5, c6, x0 + cell, y0 + cell, z0, x0 + cell, y0 + cell, z0 + cell); }
  if ((bits & 64) != 0) { vlist[6] = lerpEdge(c6, c7, x0 + cell, y0 + cell, z0 + cell, x0, y0 + cell, z0 + cell); }
  if ((bits & 128) != 0) { vlist[7] = lerpEdge(c7, c4, x0, y0 + cell, z0 + cell, x0, y0 + cell, z0); }
  if ((bits & 256) != 0) { vlist[8] = lerpEdge(c0, c4, x0, y0, z0, x0, y0 + cell, z0); }
  if ((bits & 512) != 0) { vlist[9] = lerpEdge(c1, c5, x0 + cell, y0, z0, x0 + cell, y0 + cell, z0); }
  if ((bits & 1024) != 0) { vlist[10] = lerpEdge(c2, c6, x0 + cell, y0, z0 + cell, x0 + cell, y0 + cell, z0 + cell); }
  if ((bits & 2048) != 0) { vlist[11] = lerpEdge(c3, c7, x0, y0, z0 + cell, x0, y0 + cell, z0 + cell); }

  let triOff = cubeindex * 16;
  for (var t = 0; t < 16; t = t + 3) {
    let e0 = triTable[triOff + t];
    if (e0 < 0) { break; }
    let e1 = triTable[triOff + t + 1];
    let e2 = triTable[triOff + t + 2];
    let p0 = vlist[e0];
    let p1 = vlist[e1];
    let p2 = vlist[e2];
    let n = normalize(cross(p1 - p0, p2 - p0));
    let slot = atomicAdd(&counter[0], 3u);
    if (f32(slot + 3u) > params.maxVerts) { return; }
    for (var m = 0; m < 3; m++) {
      var p: vec3f;
      if (m == 0) { p = p0; }
      else if (m == 1) { p = p1; }
      else { p = p2; }
      let o = i32(slot + u32(m)) * 13;
      verts[o] = p.x; verts[o+1] = p.y; verts[o+2] = p.z;
      verts[o+3] = n.x; verts[o+4] = n.y; verts[o+5] = n.z;
      verts[o+6] = 0.92; verts[o+7] = 1.0; verts[o+8] = 0.83;
      verts[o+9] = 0.22; verts[o+10] = 0.9; verts[o+11] = 0.08;
      verts[o+12] = 0.028;
    }
  }
}
`;
