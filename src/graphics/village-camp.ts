import * as T from "three/webgpu";
import {LEVEL_TOP} from "#world/island.ts";

export const campSite={x:-1.56,z:.23};
export class VillageCamp{
  readonly group=new T.Group();
  private cloth=new T.Mesh(new T.ConeGeometry(.11,.14,4),new T.MeshStandardMaterial({color:"#e8b479",roughness:.88}));
  private opening=new T.Mesh(new T.ConeGeometry(.044,.076,3),new T.MeshStandardMaterial({color:"#634d47"}));
  constructor(){
    this.group.add(this.cloth,this.opening);this.group.position.set(campSite.x,LEVEL_TOP[1],campSite.z);
    this.cloth.position.y=.07;this.cloth.rotation.y=Math.PI/4;this.opening.position.set(0,.036,.068);
  }
  dispose(){this.group.removeFromParent();for(const mesh of [this.cloth,this.opening]){mesh.geometry.dispose();mesh.material.dispose();}}
}
