import * as T from "three/webgpu";
import {TOWN,TOWN_SCALE} from "../physics/town-layout.ts";

export const jellySpot={x:(TOWN.plaza.x+.23)*TOWN_SCALE,z:TOWN.plaza.z*TOWN_SCALE};

/** A pinned pudding. The grabbed surface follows the finger more closely than the opposite side. */
export class PlazaJelly {
  private geometry=new T.SphereGeometry(1,40,28);
  private material=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.17,clearcoat:1,transmission:.38,thickness:.08});
  readonly mesh=new T.Mesh(this.geometry,this.material);
  private vertices=this.geometry.getAttribute("position");
  private rest=Float32Array.from(this.vertices.array);
  private grab=new T.Vector3(0,1,0);
  private offset=new T.Vector3();
  private velocity=new T.Vector3();
  private target=new T.Vector3();
  private previous=0;
  private awake=false;
  private endDrag=()=>{};
  constructor(){
    const colors=[],berry=new T.Color("#dd356e"),cream=new T.Color("#ffb4ae"),tint=new T.Color();
    for(let i=0;i<this.vertices.count;i++){
      const x=this.vertices.getX(i),y=this.vertices.getY(i),z=this.vertices.getZ(i);
      const ribs=Math.cos(10*Math.atan2(z,x));
      const radius=(1-.15*y)*(1+.07*ribs*(1-y*y));
      this.rest[i*3]=x*radius;this.rest[i*3+2]=z*radius;
      this.vertices.setXYZ(i,x*radius,y,z*radius);
      tint.copy(berry).lerp(cream,Math.min(1,(y+1)*.38+.12*(1+ribs)));
      colors.push(tint.r,tint.g,tint.b);
    }
    this.geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    this.geometry.computeVertexNormals();
    this.mesh.scale.set(.115,.105,.115);
    this.mesh.position.set(jellySpot.x,TOWN.base.top*TOWN_SCALE+.105,jellySpot.z);
    this.mesh.visible=false;
    this.geometry.boundingSphere=new T.Sphere(new T.Vector3(),3);
  }
  squeeze(){
    this.grab.set(0,1,0);this.velocity.y=-7;this.awake=true;
  }
  bind(canvas:HTMLCanvasElement,camera:T.Camera,enabled:()=>boolean){
    const events=new AbortController(),ray=new T.Raycaster(),plane=new T.Plane();
    const start=new T.Vector3(),hit=new T.Vector3(),normal=new T.Vector3(),ndc=new T.Vector2();
    let pointer:number|null=null;
    const cast=(e:PointerEvent)=>{
      const r=canvas.getBoundingClientRect();
      ray.setFromCamera(ndc.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);
    };
    const release=()=>{
      const id=pointer;pointer=null;this.target.set(0,0,0);
      if(id!==null&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
    };
    this.endDrag=()=>{release();events.abort();};
    const options={capture:true,signal:events.signal};
    window.addEventListener("pointerdown",e=>{
      if(e.target!==canvas||pointer!==null||e.button!==0||!this.mesh.visible||!enabled())return;
      cast(e);const pick=ray.intersectObject(this.mesh,false)[0];if(!pick)return;
      e.preventDefault();e.stopImmediatePropagation();pointer=e.pointerId;canvas.setPointerCapture(pointer);
      start.copy(pick.point);this.mesh.worldToLocal(this.grab.copy(start)).normalize();
      plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(normal),start);
      this.target.copy(this.grab).multiplyScalar(-.18);this.awake=true;
    },options);
    window.addEventListener("pointermove",e=>{
      if(e.pointerId!==pointer)return;
      e.preventDefault();e.stopImmediatePropagation();if(!enabled()){release();return;}
      cast(e);if(ray.ray.intersectPlane(plane,hit))this.target.copy(hit).sub(start).divide(this.mesh.scale).clampLength(0,1.55);
    },options);
    for(const event of ["pointerup","pointercancel","lostpointercapture"] as const)
      window.addEventListener(event,e=>{if(e.pointerId===pointer){e.stopImmediatePropagation();release();}},options);
    window.addEventListener("blur",release,options);
  }
  update(visible:boolean,reduced:boolean){
    this.mesh.visible=visible;
    const now=performance.now(),dt=Math.min(.04,(now-this.previous)/1000);this.previous=now;
    if(!visible||!this.awake)return;
    for(let i=0;i<4;i++){
      const step=dt/4;
      this.velocity.addScaledVector(this.target,180*step).addScaledVector(this.offset,-180*step).multiplyScalar(Math.exp(-(reduced?30:7)*step));
      this.offset.addScaledVector(this.velocity,step);
    }
    if(this.target.lengthSq()===0&&this.velocity.lengthSq()+this.offset.lengthSq()<.00002){
      this.offset.set(0,0,0);this.velocity.set(0,0,0);this.awake=false;
    }
    for(let i=0;i<this.vertices.count;i++){
      const x=this.rest[3*i]!,y=this.rest[3*i+1]!,z=this.rest[3*i+2]!;
      const pin=Math.min(1,(y+1)*2),w=pin*(.18+.82*Math.exp(-1.5*((x-this.grab.x)**2+(y-this.grab.y)**2+(z-this.grab.z)**2)));
      const bulge=1-.22*this.offset.y*pin*(1-y*y);
      this.vertices.setXYZ(i,x*bulge+w*this.offset.x,Math.max(-1,y+w*this.offset.y),z*bulge+w*this.offset.z);
    }
    this.vertices.needsUpdate=true;this.geometry.computeVertexNormals();
  }
  dispose(){this.endDrag();this.mesh.removeFromParent();this.geometry.dispose();this.material.dispose();}
}
