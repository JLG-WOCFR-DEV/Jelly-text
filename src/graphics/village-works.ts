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
  private meshes=workKinds.map(kind=>{
    const site=this.sites[kind],mesh=new T.InstancedMesh(this.geometry,this.material,14);
    const dummy=new T.Object3D(),rise=site.hy*2,width=site.hx*2;
    for(let n=0;n<14;n++){
      const t=(n+.5)/14;
      dummy.position.set(site.px+(t-.5)*width,site.py+(t-.5)*rise-.005,site.pz);
      dummy.rotation.z=Math.atan2(rise,width);
      dummy.scale.set(Math.hypot(width,rise)/14*.99,.01,site.hz*2);
      dummy.updateMatrix();mesh.setMatrixAt(n,dummy.matrix);
    }
    mesh.visible=false;this.group.add(mesh);return mesh;
  });
  private previousSolids?:SolidBody[];
  private previousMask=-1;
  update(progress:IslandProgress|undefined,world:Pick<JellyWorld,"solids">|undefined,here:boolean){
    const mask=here?(Number(!!progress?.bridge)+2*Number(!!progress?.ramp)):0;
    if(mask===this.previousMask&&world?.solids===this.previousSolids)return;
    const active:SolidBody[]=[];
    workKinds.forEach((kind,i)=>{
      const built=!!(mask&(1<<i));this.meshes[i]!.visible=built;
      if(built)active.push(this.sites[kind]);
    });
    if(world&&(mask||world.solids.some(s=>s.id.startsWith("works:"))))
      world.solids=[...world.solids.filter(s=>!s.id.startsWith("works:")),...active];
    this.previousMask=mask;this.previousSolids=world?.solids;
  }
  dispose(){this.group.removeFromParent();for(const mesh of this.meshes)mesh.dispose();this.geometry.dispose();this.material.dispose();}
}
