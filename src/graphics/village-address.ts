import {JellyInscription} from "./jelly-inscription.ts";
import * as T from "three/webgpu";
import {houseLocation,letterbox,icing,type Address} from "#sim/address.ts";

export class VillageAddress {
  readonly group=new T.Group();
  private readonly box=new T.BoxGeometry();
  private readonly dome=new T.SphereGeometry(.5,24,12);
  private readonly roof=new T.Mesh(this.dome,new T.MeshPhysicalMaterial({roughness:.28,clearcoat:.8}));
  private readonly door=new T.Mesh(this.box,new T.MeshStandardMaterial());
  private readonly post=new T.Mesh(this.box,new T.MeshStandardMaterial({color:"#77513d"}));
  private readonly mailbox=new T.Mesh(this.box,new T.MeshStandardMaterial({color:"#db8361"}));
  private readonly sign=new JellyInscription();
  private plaque=new T.Mesh(this.box,new T.MeshStandardMaterial({color:"#fff0d6"}));
  private dots=new T.InstancedMesh(this.dome,new T.MeshPhysicalMaterial({clearcoat:.9,roughness:.25}),64);
  private stamp="";
  constructor(){this.group.add(this.roof,this.door,this.post,this.mailbox,this.plaque,this.sign.group,this.dots);this.dots.count=0;this.group.visible=false;}
  update(address:Address|undefined,name:string,visible:boolean){
    this.group.visible=visible&&!!address;
    if(!address||!visible)return;
    const key=[address.parcel,address.roof,address.door,name,JSON.stringify(address.motif)].join("|");
    if(key===this.stamp)return;
    this.stamp=key;
    const b=houseLocation(address.parcel),m=letterbox(address);
    this.roof.position.set(b.x,b.y+b.h,b.z);
    this.roof.scale.set(b.w*1.25,b.h*1.22,b.d*1.38);
    this.roof.material.color.set(icing[address.roof]);
    this.door.position.set(b.x,b.y+b.h*.34,b.z+b.d*.51);
    this.door.scale.set(b.w*.29,b.h*.68,.009);
    this.door.material.color.set(icing[address.door]);
    this.dots.count=address.motif?.length??0;
    const dummy=new T.Object3D();
    address.motif?.forEach((dot,i)=>{
      dummy.position.set(b.x+dot.x*b.w*.41,b.y+b.h*(.68+dot.y*.23),b.z+b.d*.52);
      dummy.scale.set(.018,.018,.007);dummy.updateMatrix();
      this.dots.setMatrixAt(i,dummy.matrix);this.dots.setColorAt(i,new T.Color(dot.color));
    });
    this.dots.instanceMatrix.needsUpdate=true;if(this.dots.instanceColor)this.dots.instanceColor.needsUpdate=true;
    this.dots.computeBoundingSphere();
    this.post.position.set(m.x,b.y+.026,m.z);this.post.scale.set(.011,.052,.011);
    this.mailbox.position.set(m.x,b.y+.06,m.z);this.mailbox.scale.set(.048,.033,.035);
    this.plaque.position.set(m.x,b.y+.105,m.z);this.plaque.scale.set(.17,.043,.008);
    this.sign.set(name,icing[address.roof]);this.sign.group.position.set(m.x,b.y+.105,m.z+.005);this.sign.group.scale.setScalar(.155);
  }
  dispose(){
    this.group.removeFromParent();this.box.dispose();this.dome.dispose();
    this.sign.dispose();this.dots.dispose();this.dots.material.dispose();
    for(const part of [this.roof,this.door,this.post,this.mailbox,this.plaque])part.material.dispose();
  }
}
