import * as T from "three/webgpu";
import {publicWorks} from "#world/public-works.ts";
import {workKinds,type IslandProgress} from "#sim/island-progress.ts";
import type {JellyWorld} from "../physics/world.ts";
import type {SolidBody} from "../physics/solids.ts";

export class VillageWorks {
  readonly group=new T.Group();
  private sites=publicWorks();
  private geometry=new T.BoxGeometry(1,1,1);
  private material=new T.MeshStandardMaterial({color:"#b88761",roughness:.75});
  private makeMesh(site:SolidBody){
    const mesh=new T.InstancedMesh(this.geometry,this.material,14);
    const dummy=new T.Object3D(),rise=site.hy*2,width=site.hx*2;
    for(let n=0;n<14;n++){
      const t=(n+.5)/14,h=site.slope===-1?1-t:t;
      dummy.position.set(site.px+(t-.5)*width,site.py+(h-.5)*rise-.005,site.pz);
      dummy.rotation.z=Math.atan2(site.slope===-1?-rise:rise,width);
      dummy.scale.set(Math.hypot(width,rise)/14*.99,.01,site.hz*2);
      dummy.updateMatrix();mesh.setMatrixAt(n,dummy.matrix);
    }
    mesh.visible=false;this.group.add(mesh);return mesh;
  }
  private meshes=workKinds.map(kind=>this.makeMesh(this.sites[kind]));
  private extra:readonly SolidBody[]=[];
  private extraMeshes:T.InstancedMesh[]=[];
  private previousSolids?:SolidBody[];
  private previousMask=-1;
  update(progress:IslandProgress|undefined,world:Pick<JellyWorld,"solids">|undefined,here:boolean,additional:readonly SolidBody[]){
    const mask=here?(Number(!!progress?.bridge)+2*Number(!!progress?.ramp)):0;
    if(this.extra===additional&&mask===this.previousMask&&world?.solids===this.previousSolids)return;
    const active:SolidBody[]=[];
    workKinds.forEach((kind,i)=>{
      const built=!!(mask&(1<<i));this.meshes[i]!.visible=built;
      if(built)active.push(this.sites[kind]);
    });
    if(this.extra!==additional){
      for(const m of this.extraMeshes){m.removeFromParent();m.dispose();}
      this.extraMeshes=additional.map(s=>this.makeMesh(s));this.extra=additional;
    }
    this.group.visible=here;this.extraMeshes.forEach(m=>{m.visible=here;});if(here)active.push(...additional);
    if(world&&(active.length||world.solids.some(s=>s.id.startsWith("works:"))))
      world.solids=[...world.solids.filter(s=>!s.id.startsWith("works:")),...active];
    this.previousMask=mask;this.previousSolids=world?.solids;
  }
  dispose(){this.group.removeFromParent();for(const mesh of [...this.meshes,...this.extraMeshes])mesh.dispose();this.geometry.dispose();this.material.dispose();}
}
