import * as THREE from "three/webgpu";
import { GpuMesher } from "./gpu-mesher.ts";
import { NO_TETHERS, type BodySample, type Tether } from "./field.ts";

export class JellySurface {
  readonly mesh:THREE.Mesh;
  readonly geometry:THREE.BufferGeometry;
  readonly source="gpu" as const;
  private readonly gpu=new GpuMesher();
  get metrics(){return this.gpu.metrics;}
  constructor(material:THREE.Material){
    this.geometry=this.gpu.geometry;
    this.mesh=new THREE.Mesh(this.geometry,material);
    this.mesh.frustumCulled=false;this.mesh.renderOrder=1;this.mesh.name="jelly-surface";
  }
  async attachRenderer(renderer:THREE.WebGPURenderer):Promise<void>{await this.gpu.init(renderer);}
  update(bodies:readonly BodySample[],tethers:readonly Tether[]=NO_TETHERS):boolean {
    const changed=this.gpu.update(bodies,tethers);this.mesh.visible=bodies.length>0;return changed;
  }
  beginTiming(nowMs:number,onSample:(sample:import("../graphics/gpu-timing.ts").GpuTimingSample)=>void):void{this.gpu.onGpuTiming=onSample;this.gpu.beginTiming(nowMs);}
  flushTimings():Promise<void>{return this.gpu.flushTimings();}
  sampleDiagnostics(nowMs:number):void{this.gpu.sampleDiagnostics(nowMs);}
  invalidate():void{this.gpu.invalidate();}
  dispose():void{this.gpu.dispose();}
}
