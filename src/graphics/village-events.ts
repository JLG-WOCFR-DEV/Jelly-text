import * as THREE from "three/webgpu";
import {TOWN,TOWN_SCALE as K} from "../physics/town-layout.ts";
import {dayEvents,rainEnabled} from "../village/events.ts";
export class VillageEvents {
 readonly group=new THREE.Group();
 private rain=new THREE.InstancedMesh(new THREE.BoxGeometry(.002,.012,.002),new THREE.MeshStandardNodeMaterial({color:"#df92a6"}),96);
 private umbrellas=new THREE.InstancedMesh(new THREE.ConeGeometry(.045,.018,8),new THREE.MeshStandardNodeMaterial({color:"#d9af76"}),3);
 private stall=new THREE.Group();
 private matrix=new THREE.Matrix4();
 constructor(){
  for(const [x,y,z,w,h,d,c] of [[-.12,.045,-.68,.16,.04,.06,"#bd8959"],[-.12,.13,-.68,.18,.025,.08,"#eb9cb6"],[-.19,.08,-.68,.008,.12,.008,"#684b38"],[-.05,.08,-.68,.008,.12,.008,"#684b38"]] as const){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardNodeMaterial({color:c}));m.position.set(x,TOWN.base.top*K+y,z);this.stall.add(m);}
  this.rain.frustumCulled=this.umbrellas.frustumCulled=false;this.group.add(this.rain,this.umbrellas,this.stall);
 }
 update(day:string,time:number,eco:boolean,reduced:boolean,people:readonly {x:number;y:number;z:number}[]){
  const rain=rainEnabled(day,eco,reduced);this.rain.visible=this.umbrellas.visible=rain;this.stall.visible=dayEvents(day).market;
  if(!rain)return;
  for(let i=0;i<96;i++){const x=((i*37%97)/97-.5)*2.4,z=((i*59%101)/101-.5)*1.65,y=TOWN.base.top*K+.08+(1-(time*.3+i*.137)%1)*.6;this.matrix.makeRotationZ(.25).setPosition(x,y,z);this.rain.setMatrixAt(i,this.matrix);}
  this.rain.instanceMatrix.needsUpdate=true;this.umbrellas.count=Math.min(3,people.length);people.slice(0,3).forEach((p,i)=>{this.matrix.makeTranslation(p.x,p.y+.09,p.z);this.umbrellas.setMatrixAt(i,this.matrix);});this.umbrellas.instanceMatrix.needsUpdate=true;
 }
 dispose(){this.group.traverse(n=>{if(n instanceof THREE.Mesh){if(n instanceof THREE.InstancedMesh)n.dispose();n.geometry.dispose();(n.material as THREE.Material).dispose();}});this.group.removeFromParent();}
}
