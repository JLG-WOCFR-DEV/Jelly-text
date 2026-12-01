import * as THREE from "three/webgpu";
import { triTable } from "three/addons/objects/MarchingCubes.js";
import { GpuStageTimer, type GpuTimingSample } from "../graphics/gpu-timing.ts";
import { ThreeGpuAdapter } from "../graphics/gpu-adapter.ts";
import { BRICK_CELLS, BRICK_SAMPLES, MAX_BRICKS, VERTICES_PER_BRICK, BrickPlanner } from "./bricks.ts";
import { FIELD_WGSL, GPU_MAX_BODIES, GPU_MAX_LINKS, SCENE_FLOATS, packGpuScene } from "./gpu-field.ts";
import type { BodySample, Tether } from "./field.ts";

const FIELD_PER_BRICK = BRICK_SAMPLES ** 3;
export type SurfaceMetrics = {
  bricks: number;
  dirtyBricks: number;
  vertices: number | null;
  overflow: boolean;
  refinementLimited: boolean;
  allocatedBufferBytes: number;
  revision: number;
};
/** Native compute on Three's own storage attributes. No vertex readback or CPU meshing fallback. */
export class GpuMesher {
  readonly geometry = new THREE.BufferGeometry();
  readonly metrics: SurfaceMetrics = {
    bricks: 0,
    dirtyBricks: 0,
    vertices: null,
    overflow: false,
    refinementLimited: false,
    allocatedBufferBytes: 0,
    revision: 0,
  };
  private readonly positions = new THREE.StorageBufferAttribute(MAX_BRICKS * VERTICES_PER_BRICK, 4);
  private readonly normals = new THREE.StorageBufferAttribute(MAX_BRICKS * VERTICES_PER_BRICK, 4);
  private readonly colors = new THREE.StorageBufferAttribute(MAX_BRICKS * VERTICES_PER_BRICK, 4);
  private readonly attens = new THREE.StorageBufferAttribute(MAX_BRICKS * VERTICES_PER_BRICK, 4);
  private readonly draws = new THREE.IndirectStorageBufferAttribute(new Uint32Array(MAX_BRICKS * 8), 8);
  private planner = new BrickPlanner();
  private readonly staging = new Float32Array(SCENE_FLOATS);
  private device: GPUDevice | null = null;
  private adapter: ThreeGpuAdapter | null = null;
  private resources: GPUBuffer[] = [];
  private sceneBuffer: GPUBuffer | null = null;
  private paramsBuffer: GPUBuffer | null = null;
  private indirectBuffer: GPUBuffer | null = null;
  private readback: GPUBuffer | null = null;
  private bindGroup: GPUBindGroup | null = null;
  private pipelines: GPUComputePipeline[] = [];
  private reading = false;
  private refined = false;
  private disposed = false;
  private lastDiagnostics = 0;
  private timer: GpuStageTimer | null = null;
  async flushTimings(): Promise<void> {
    await this.timer?.read();
  }
  onGpuTiming: ((sample: GpuTimingSample) => void) | null = null;
  beginTiming(timestamp: number): void {
    this.timer?.beginFrame(timestamp);
  }
  constructor() {
    this.geometry.setAttribute("position", this.positions);
    this.geometry.setAttribute("normal", this.normals);
    this.geometry.setAttribute("jellyColor", this.colors);
    this.geometry.setAttribute("jellyAtten", this.attens);
    this.geometry.setIndirect(this.draws, []);
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
  }
  async init(renderer: THREE.WebGPURenderer): Promise<void> {
    if (this.device || this.disposed) throw new Error("Le maillage a déjà été initialisé ou détruit.");
    const adapter = new ThreeGpuAdapter(renderer),
      device = adapter.device;
    this.adapter = adapter;
    this.device = device;
    const make = (size: number, usage: number, label: string): GPUBuffer => {
      if (
        size > device.limits.maxBufferSize ||
        ((usage & GPUBufferUsage.STORAGE) !== 0 && size > device.limits.maxStorageBufferBindingSize)
      )
        throw new Error(`Budget GPU insuffisant : ${label}.`);
      const b = device.createBuffer({ size, usage, label });
      this.resources.push(b);
      this.metrics.allocatedBufferBytes += size;
      return b;
    };
    try {
      if (device.limits.maxStorageBuffersPerShaderStage < 8)
        throw new Error("Huit buffers de stockage par passe sont requis.");
      this.timer = new GpuStageTimer(device, (sample) => this.onGpuTiming?.(sample));
      this.sceneBuffer = make(this.staging.byteLength, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, "jelly scene");
      const field = make(MAX_BRICKS * FIELD_PER_BRICK * 4, GPUBufferUsage.STORAGE, "jelly brick field");
      const triangles = make(
        triTable.byteLength,
        GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        "marching cubes table",
      );
      device.queue.writeBuffer(triangles, 0, triTable);
      const attrs = [this.positions, this.normals, this.colors, this.attens].map((a) => adapter.storage(a));
      this.indirectBuffer = adapter.indirect(this.draws);
      this.metrics.allocatedBufferBytes += MAX_BRICKS * VERTICES_PER_BRICK * 64 + MAX_BRICKS * 32;
      this.paramsBuffer = make(48, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, "jelly field parameters");
      this.readback = make(
        MAX_BRICKS * 32,
        GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
        "jelly counters diagnostic",
      );
      const buffers = [this.sceneBuffer, field, triangles, ...attrs, this.indirectBuffer, this.paramsBuffer];
      const layout = device.createBindGroupLayout({
        entries: buffers.map((_, binding) => ({
          binding,
          visibility: GPUShaderStage.COMPUTE,
          buffer: {
            type: binding === 8 ? "uniform" : binding === 0 || binding === 2 ? "read-only-storage" : "storage",
          },
        })),
      });
      this.bindGroup = device.createBindGroup({
        layout,
        entries: buffers.map((buffer, binding) => ({ binding, resource: { buffer } })),
      });
      const module = device.createShaderModule({ code: FIELD_WGSL + MESH_WGSL, label: "jelly resident surface" });
      const info = await module.getCompilationInfo();
      const errors = info.messages.filter((m) => m.type === "error");
      if (errors.length) throw new Error(errors.map((m) => `WGSL ${m.lineNum}: ${m.message}`).join("\n"));
      const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout] });
      this.pipelines = await Promise.all(
        ["reset", "sampleField", "countTriangles", "allocate", "polygonize", "finalize"].map((entryPoint) =>
          device.createComputePipelineAsync({ layout: pipelineLayout, compute: { module, entryPoint } }),
        ),
      );
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  update(bodies: readonly BodySample[], links: readonly Tether[]): boolean {
    const device = this.device;
    if (!device || this.disposed || !this.sceneBuffer || !this.paramsBuffer || !this.indirectBuffer) return false;
    if (bodies.length > GPU_MAX_BODIES || links.length > GPU_MAX_LINKS)
      throw new Error("Budget de corps ou ponts dépassé.");
    const refine = bodies.some((b) => b.mascot && b.slurp < 0.98);
    const modeChanged = refine !== this.refined;
    const planner = modeChanged ? new BrickPlanner() : this.planner;
    const plan = planner.update(bodies, links);
    this.planner = planner;
    this.refined = refine;
    this.metrics.bricks = plan.active.length;
    this.metrics.dirtyBricks = plan.dirty.length;
    if (!modeChanged && plan.dirty.length === 0 && plan.removed.length === 0) return false;
    this.metrics.revision++;
    packGpuScene(this.staging, bodies, links, plan.active, plan.dirty, planner.cell);
    device.queue.writeBuffer(this.sceneBuffer, 0, this.staging);
    const param = new ArrayBuffer(48),
      u = new Uint32Array(param),
      f = new Float32Array(param);
    u.set([bodies.length, links.length, plan.dirty.length, this.metrics.revision]);
    f[4] = this.planner.cell;
    u[5] = refine ? 1 : 0;
    device.queue.writeBuffer(this.paramsBuffer, 0, param);
    const encoder = device.createCommandEncoder();
    if (modeChanged) encoder.clearBuffer(this.indirectBuffer);
    for (const slot of plan.removed) encoder.clearBuffer(this.indirectBuffer, slot * 32, 32);
    if (plan.dirty.length || (refine && plan.removed.length)) {
      // Field samples remain incremental. A refined union repacks its triangles
      // into the existing vertex pool, so all active draw ranges are rebuilt.
      const rows = refine ? MAX_BRICKS : plan.dirty.length;
      const passes: [number, number, number][] = [
        [0, 1, rows],
        [1, Math.ceil(FIELD_PER_BRICK / 64), plan.dirty.length],
      ];
      if (refine) passes.push([2, BRICK_CELLS ** 3 / 64, MAX_BRICKS], [3, 1, 1]);
      passes.push([4, BRICK_CELLS ** 3 / 64, rows], [5, 1, rows]);
      for (const [i, x, y] of passes) {
        if (!y) continue;
        const pass = this.timer?.beginPass(encoder, i === 1 ? "field" : "meshing") ?? encoder.beginComputePass();
        pass.setPipeline(this.pipelines[i]!);
        pass.setBindGroup(0, this.bindGroup);
        pass.dispatchWorkgroups(x, y);
        pass.end();
      }
    }
    const timed = this.timer?.resolve(encoder);
    device.queue.submit([encoder.finish()]);
    if (timed) void this.timer?.read();
    this.geometry.setIndirect(
      this.draws,
      plan.active.map((b) => b.slot * 32),
    );
    return true;
  }
  /** 12 KiB at most, asynchronous and at 1 Hz; never needed to draw a frame. */
  sampleDiagnostics(nowMs: number): void {
    const device = this.device,
      readback = this.readback,
      source = this.indirectBuffer;
    if (!device || !readback || !source || this.reading || this.disposed || nowMs - this.lastDiagnostics < 1000) return;
    this.lastDiagnostics = nowMs;
    this.reading = true;
    const revision = this.metrics.revision;
    const encoder = device.createCommandEncoder();
    encoder.copyBufferToBuffer(source, 0, readback, 0, MAX_BRICKS * 32);
    device.queue.submit([encoder.finish()]);
    void readback
      .mapAsync(GPUMapMode.READ)
      .then(() => {
        const counters = new Uint32Array(readback.getMappedRange());
        let vertices = 0,
          overflow = false,
          limited = false;
        for (let i = 0; i < MAX_BRICKS; i++) {
          vertices += counters[i * 8]!;
          overflow ||= counters[i * 8 + 4] !== 0;
          limited ||= counters[i * 8]! > 0 && counters[i * 8 + 7] === 1;
        }
        if (!this.disposed && revision === this.metrics.revision) {
          this.metrics.vertices = vertices;
          this.metrics.overflow = overflow;
          this.metrics.refinementLimited = this.refined && limited;
        }
      })
      .catch(() => {
        /* Device loss is reported by the renderer, not converted to a success. */
      })
      .finally(() => {
        try {
          readback.unmap();
        } finally {
          this.reading = false;
        }
      });
  }
  invalidate(): void {
    this.planner.clear();
    if (this.device && this.indirectBuffer) {
      const e = this.device.createCommandEncoder();
      e.clearBuffer(this.indirectBuffer);
      this.device.queue.submit([e.finish()]);
    }
    this.geometry.setIndirect(this.draws, []);
    this.metrics.revision++;
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.timer?.dispose();
    this.timer = null;
    this.onGpuTiming = null;
    this.resources.forEach((b) => b.destroy());
    this.resources = [];
    this.geometry.dispose();
    this.adapter?.dispose();
    this.adapter = null;
    this.device = null;
    this.metrics.allocatedBufferBytes = 0;
  }
}

export const MESH_WGSL = /* wgsl */ `
const SIDE:u32=${BRICK_SAMPLES}u;
const FIELD_SIZE:u32=${FIELD_PER_BRICK}u;
const CAPACITY:u32=${VERTICES_PER_BRICK}u;
const SLOTS:u32=${MAX_BRICKS}u;
const POOL:u32=SLOTS*CAPACITY;
struct Draw { count:atomic<u32>, instances:u32, first:u32, firstInstance:u32, overflow:atomic<u32>, revision:u32, padding:vec2u };
@group(0) @binding(1) var<storage,read_write> field:array<f32>;
@group(0) @binding(2) var<storage,read> table:array<i32>;
@group(0) @binding(3) var<storage,read_write> positions:array<vec4f>;
@group(0) @binding(4) var<storage,read_write> normals:array<vec4f>;
@group(0) @binding(5) var<storage,read_write> colors:array<vec4f>;
@group(0) @binding(6) var<storage,read_write> attens:array<vec4f>;
@group(0) @binding(7) var<storage,read_write> draws:array<Draw>;
const CORNERS=array<vec3u,8>(vec3u(0,0,0),vec3u(1,0,0),vec3u(1,0,1),vec3u(0,0,1),vec3u(0,1,0),vec3u(1,1,0),vec3u(1,1,1),vec3u(0,1,1));
const EDGES=array<vec2u,12>(vec2u(0,1),vec2u(1,2),vec2u(2,3),vec2u(3,0),vec2u(4,5),vec2u(5,6),vec2u(6,7),vec2u(7,4),vec2u(0,4),vec2u(1,5),vec2u(2,6),vec2u(3,7));
fn at(slot:u32,p:vec3u)->f32 {return field[slot*FIELD_SIZE+p.x+SIDE*(p.y+SIDE*p.z)];}
fn atF(slot:u32,p:vec3f)->f32 {
  let c=clamp(p,vec3f(0.0),vec3f(f32(SIDE-1u)));
  let i0=vec3u(floor(c));
  let i1=min(i0+vec3u(1u),vec3u(SIDE-1u));
  let f=fract(c);
  let c000=at(slot,i0);
  let c100=at(slot,vec3u(i1.x,i0.y,i0.z));
  let c010=at(slot,vec3u(i0.x,i1.y,i0.z));
  let c110=at(slot,vec3u(i1.x,i1.y,i0.z));
  let c001=at(slot,vec3u(i0.x,i0.y,i1.z));
  let c101=at(slot,vec3u(i1.x,i0.y,i1.z));
  let c011=at(slot,vec3u(i0.x,i1.y,i1.z));
  let c111=at(slot,i1);
  return mix(mix(mix(c000,c100,f.x),mix(c010,c110,f.x),f.y),mix(mix(c001,c101,f.x),mix(c011,c111,f.x),f.y),f.z);
}
fn fieldGradient(slot:u32,p:vec3f)->vec3f {
  let cell=(p-scene.bricks[slot].xyz)/params.cell+vec3f(1.0);
  let e=0.85;
  let raw=vec3f(
    atF(slot,cell+vec3f(e,0.0,0.0))-atF(slot,cell-vec3f(e,0.0,0.0)),
    atF(slot,cell+vec3f(0.0,e,0.0))-atF(slot,cell-vec3f(0.0,e,0.0)),
    atF(slot,cell+vec3f(0.0,0.0,e))-atF(slot,cell-vec3f(0.0,0.0,e))
  );
  return raw/max(length(raw),0.00000001);
}
@compute @workgroup_size(1) fn reset(@builtin(workgroup_id) id:vec3u){
  let s=select(u32(scene.dirty[id.y]),id.y,params.refine!=0u);atomicStore(&draws[s].count,0u);atomicStore(&draws[s].overflow,0u);
  draws[s].instances=1u;draws[s].first=s*CAPACITY;draws[s].firstInstance=0u;draws[s].revision=params.revision;draws[s].padding=vec2u(CAPACITY,1u);
}
@compute @workgroup_size(64) fn sampleField(@builtin(global_invocation_id) id:vec3u){
  if(id.x>=FIELD_SIZE){return;}let slot=u32(scene.dirty[id.y]);
  let cell=vec3u(id.x%SIDE,(id.x/SIDE)%SIDE,id.x/(SIDE*SIDE));
  let p=scene.bricks[slot].xyz+(vec3f(cell)-vec3f(1.0))*params.cell;
  field[slot*FIELD_SIZE+id.x]=distanceFieldIn(p,scene.masks[slot]);
}
// Count before allocating: empty bricks consume no vertex range. All bricks
// share one subdivision factor, including capacity fallback, so no T-junctions.
@compute @workgroup_size(64) fn countTriangles(@builtin(global_invocation_id) id:vec3u){
  let slot=id.y;if(scene.bricks[slot].w<0.5||id.x>=512u){return;}
  let base=vec3u(id.x%8u,(id.x/8u)%8u,id.x/64u)+vec3u(1u);
  var cube=0u;for(var i=0u;i<8u;i++){if(at(slot,base+CORNERS[i])<0.0){cube|=1u<<i;}}
  var count=0u;for(var t=0u;t<15u;t+=3u){if(table[cube*16u+t]<0){break;}count+=3u;}
  atomicAdd(&draws[slot].count,count);
}
@compute @workgroup_size(1) fn allocate(){
  var total=0u;for(var s=0u;s<SLOTS;s++){total+=atomicLoad(&draws[s].count);}
  let factor=select(1u,4u,total<=POOL/4u);
  var first=0u;
  for(var s=0u;s<SLOTS;s++){
    let requested=atomicLoad(&draws[s].count)*factor;
    let available=min(requested,POOL-first);
    draws[s].first=first;draws[s].padding=vec2u(available,factor);
    atomicStore(&draws[s].overflow,select(0u,1u,available<requested));
    atomicStore(&draws[s].count,0u);first+=available;
  }
}
fn exactGradient(p:vec3f,mask:u32)->vec3f {
  let e=params.cell*0.03;
  let g=vec3f(distanceFieldIn(p+vec3f(e,0,0),mask)-distanceFieldIn(p-vec3f(e,0,0),mask),
    distanceFieldIn(p+vec3f(0,e,0),mask)-distanceFieldIn(p-vec3f(0,e,0),mask),
    distanceFieldIn(p+vec3f(0,0,e),mask)-distanceFieldIn(p-vec3f(0,0,e),mask));
  return g/max(length(g),0.00000001);
}
fn writeVertex(slot:u32,index:u32,p:vec3f,n:vec3f,optics:Optics){
  // Bounded normal-ray chord. A floor on optical depth stops sparkle on thin S strokes.
  var depth=0.008;var q=p-n*depth;
  let mask=scene.masks[slot];
  if(optics.mascot<0.999){for(var i=0u;i<10u;i++){let d=distanceFieldIn(q,mask);if(d>0.0&&i>0u){break;}let step=clamp(-d,0.001,0.008);depth+=step;q-=n*step;}}
  let dst=draws[slot].first+index;
  positions[dst]=vec4f(p,1.0);normals[dst]=vec4f(n,clamp(depth,0.008,0.06));
  colors[dst]=vec4f(optics.color,-optics.mascot);attens[dst]=vec4f(optics.atten,clamp(depth,0.008,0.06)*(1.0-optics.mascot)+optics.diameter);
}
@compute @workgroup_size(64) fn polygonize(@builtin(global_invocation_id) id:vec3u){
  if(id.x>=512u){return;}let slot=select(u32(scene.dirty[id.y]),id.y,params.refine!=0u);
  if(params.refine!=0u&&scene.bricks[slot].w<0.5){return;}
  let base=vec3u(id.x%8u,(id.x/8u)%8u,id.x/64u)+vec3u(1u);
  var values:array<f32,8>;var cube=0u;
  for(var i=0u;i<8u;i++){values[i]=at(slot,base+CORNERS[i]);if(values[i]<0.0){cube|=1u<<i;}}
  if(cube==0u||cube==255u){return;}
  let origin=scene.bricks[slot].xyz+(vec3f(base)-vec3f(1.0))*params.cell;
  let mask=scene.masks[slot];
  for(var t=0u;t<15u;t+=3u){if(table[cube*16u+t]<0){break;}
    let factor=draws[slot].padding.y;
    let start=atomicAdd(&draws[slot].count,3u*factor);
    if(start+3u*factor>draws[slot].padding.x){atomicStore(&draws[slot].overflow,1u);continue;}
    var points:array<vec3f,6>;var normalsAt:array<vec3f,6>;var opticsAt:array<Optics,6>;
    for(var v=0u;v<3u;v++){
      let edge=EDGES[u32(table[cube*16u+t+v])];let a=edge.x;let b=edge.y;
      let denom=values[b]-values[a];let u=clamp(select(-values[a]/denom,0.5,abs(denom)<0.00000001),0.0,1.0);
      let pa=origin+vec3f(CORNERS[a])*params.cell;
      let pb=origin+vec3f(CORNERS[b])*params.cell;
      var p=mix(pa,pb,u);
      var optics=opticalFieldIn(p,mask);
      var n=fieldGradient(slot,p);
      if(optics.mascot>0.001){
        // Refine on the shared grid edge, not along a normal: neighbours must
        // compute identical intersections to keep the union watertight.
        var lo=0.0;var hi=1.0;var da=values[a];var db=values[b];
        for(var it=0u;it<4u;it++){
          if(abs(db-da)<0.00000001){break;}
          let f=clamp(lo-da*(hi-lo)/(db-da),lo,hi);
          p=mix(pa,pb,f);let d=distanceFieldIn(p,mask);
          if((d<0.0)==(da<0.0)){lo=f;da=d;}else{hi=f;db=d;}
        }
        optics=opticalFieldIn(p,mask);
        n=normalize(mix(n,exactGradient(p,mask),smoothstep(0.0,0.1,optics.mascot)));
      }
      points[v]=p;normalsAt[v]=n;opticsAt[v]=optics;
    }
    if(factor==1u){for(var v=0u;v<3u;v++){writeVertex(slot,start+v,points[v],normalsAt[v],opticsAt[v]);}continue;}
    for(var e=0u;e<3u;e++){
      var p=(points[e]+points[(e+1u)%3u])*0.5;
      let weight=smoothstep(0.0,0.1,opticalFieldIn(p,mask).mascot);
      if(weight>0.0){
        // Same endpoints give the same midpoint in both incident triangles.
        // Bounded Newton projection rounds the silhouette without changing topology.
        for(var it=0u;it<2u;it++){
          let n=exactGradient(p,mask);
          p-=n*clamp(distanceFieldIn(p,mask),-params.cell*0.25,params.cell*0.25)*weight;
        }
      }
      points[3u+e]=p;opticsAt[3u+e]=opticalFieldIn(p,mask);
      normalsAt[3u+e]=normalize(mix(fieldGradient(slot,p),exactGradient(p,mask),weight));
    }
    let corners=array<u32,12>(0u,3u,5u,3u,1u,4u,5u,4u,2u,3u,4u,5u);
    for(var v=0u;v<12u;v++){let j=corners[v];writeVertex(slot,start+v,points[j],normalsAt[j],opticsAt[j]);}
  }
}
@compute @workgroup_size(1) fn finalize(@builtin(workgroup_id) id:vec3u){let slot=select(u32(scene.dirty[id.y]),id.y,params.refine!=0u);atomicMin(&draws[slot].count,draws[slot].padding.x);}
`;
