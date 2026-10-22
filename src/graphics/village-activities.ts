import * as THREE from "three/webgpu";
export class VillageActivities {
 readonly group=new THREE.Group();
 private bobber=new THREE.Mesh(new THREE.SphereGeometry(.009,12,8),new THREE.MeshStandardNodeMaterial({color:"#f05e89",roughness:.3}));
 private shadow=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),new THREE.MeshBasicNodeMaterial({color:"#6b3358",transparent:true,opacity:.35,depthWrite:false}));
 private treasure=new THREE.Mesh(new THREE.OctahedronGeometry(.009),new THREE.MeshBasicNodeMaterial({color:"#f2cb73"}));
 constructor(){this.group.add(this.bobber,this.shadow,this.treasure);}
 update(fish:{x:number;y:number;z:number;bite:boolean;age:number;fx:number;fz:number}|null,treasure:{x:number;y:number;z:number}|null,time:number,reduced:boolean){
  this.bobber.visible=this.shadow.visible=!!fish;this.treasure.visible=!!treasure;
  if(fish){const drift=Math.min(.025,fish.age*.004),x=fish.x+fish.fx*drift,z=fish.z+fish.fz*drift;this.bobber.position.set(x,fish.y+(fish.bite?-.004:0)+(reduced?0:Math.sin(time*3)*.002),z);this.shadow.position.set(x+.02*Math.exp(-fish.age),fish.y-.005,z);this.shadow.scale.set(.018,.001,.01);}
  if(treasure){this.treasure.position.set(treasure.x,treasure.y,treasure.z);this.treasure.rotation.y=reduced?0:time*.7;}
 }
 dispose(){this.group.traverse(n=>{if(n instanceof THREE.Mesh){n.geometry.dispose();(n.material as THREE.Material).dispose();}});this.group.removeFromParent();}
}
