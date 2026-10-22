import * as THREE from "three/webgpu";
import {ITEMS, type Pickup} from "../village/items.ts";
import {TOWN, TOWN_SCALE} from "../physics/town-layout.ts";
export class VillagePickups {
  readonly group=new THREE.Group();
  private shapes=new Map<string,THREE.InstancedMesh>();
  private matrix=new THREE.Matrix4();
  constructor(){
    for(const row of [...ITEMS.slice(0,4),["other","Trouvaille"] as const]){
      const id=row[0],color=({sugar:"#fcdf9b",berlingot:"#ef739a",dragee:"#aecc9e",feather:"#74506c"} as Record<string,string>)[id];
      const geo=id==="sugar"?new THREE.OctahedronGeometry(.009):id==="berlingot"?new THREE.ConeGeometry(.011,.019,4):new THREE.SphereGeometry(.009,8,6);
      const mesh=new THREE.InstancedMesh(geo,new THREE.MeshStandardNodeMaterial({color:color??"#f5bdce",roughness:.32,metalness:.05}),128);mesh.count=0;mesh.frustumCulled=false;this.group.add(mesh);this.shapes.set(id,mesh);
    }
  }
  update(items: readonly Pickup[],time:number,reduced:boolean):void{
    for(const [kind,mesh] of this.shapes){const selected=items.filter(p=>kind==="other"?!ITEMS.slice(0,4).some(i=>i[0]===p.item):p.item===kind);mesh.count=Math.min(128,selected.length);
      selected.slice(0,128).forEach((p,i)=>{this.matrix.makeTranslation(p.x,TOWN.base.top*TOWN_SCALE+.015+(reduced?0:Math.sin(time*2+i)*.003),p.z);mesh.setMatrixAt(i,this.matrix);});mesh.instanceMatrix.needsUpdate=true;
    }
  }
  dispose():void{for(const mesh of this.shapes.values()){mesh.dispose();mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();}this.group.clear();}
}
