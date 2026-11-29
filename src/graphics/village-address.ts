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
  private readonly sign=new T.Sprite(new T.SpriteMaterial({depthWrite:false}));
  private stamp="";
  constructor(){this.group.add(this.roof,this.door,this.post,this.mailbox,this.sign);this.group.visible=false;}
  update(address:Address|undefined,name:string,visible:boolean){
    this.group.visible=visible&&!!address;
    if(!address||!visible)return;
    const key=[address.parcel,address.roof,address.door,name].join("|");
    if(key===this.stamp)return;
    this.stamp=key;
    const b=houseLocation(address.parcel),m=letterbox(address);
    this.roof.position.set(b.x,b.y+b.h,b.z);
    this.roof.scale.set(b.w*1.25,b.h*1.22,b.d*1.38);
    this.roof.material.color.set(icing[address.roof]);
    this.door.position.set(b.x,b.y+b.h*.34,b.z+b.d*.51);
    this.door.scale.set(b.w*.29,b.h*.68,.009);
    this.door.material.color.set(icing[address.door]);
    this.post.position.set(m.x,b.y+.026,m.z);this.post.scale.set(.011,.052,.011);
    this.mailbox.position.set(m.x,b.y+.06,m.z);this.mailbox.scale.set(.048,.033,.035);
    const c=document.createElement("canvas");c.width=512;c.height=112;
    const g=c.getContext("2d")!;
    g.fillStyle="#fff0d6";g.fillRect(0,0,512,112);
    g.font="bold 68px system-ui";g.textAlign="center";g.textBaseline="middle";
    g.fillStyle=icing[address.roof];g.fillText(name,256,60,482);
    g.strokeStyle="#724d43";g.lineWidth=2;g.strokeText(name,256,60,482);
    this.sign.material.map?.dispose();this.sign.material.map=new T.CanvasTexture(c);
    this.sign.material.map.colorSpace=T.SRGBColorSpace;this.sign.material.needsUpdate=true;
    this.sign.position.set(m.x,b.y+.1,m.z);this.sign.scale.set(.15,.033,1);
  }
  dispose(){
    this.group.removeFromParent();this.box.dispose();this.dome.dispose();
    this.sign.material.map?.dispose();
    for(const part of [this.roof,this.door,this.post,this.mailbox,this.sign])part.material.dispose();
  }
}
