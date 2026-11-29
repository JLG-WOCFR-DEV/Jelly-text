import {JellyInscription} from "./jelly-inscription.ts";
import {glazeOf} from "#content/glazes.ts";
import * as T from "three/webgpu";
import {loadSalon,type SalonDecor} from "./salon.ts";
import url from "../assets/village-items.glb?url";
import type {Furnishing} from "#sim/home.ts";

export class BiscuitRoom {
  readonly scene=new T.Scene();
  readonly camera=new T.OrthographicCamera(-4,4,4,-4,.1,100);
  private box=new T.BoxGeometry();
  private sphere=new T.SphereGeometry(.5,24,16);
  private floor=new T.MeshStandardMaterial({color:"#c68955",roughness:.8});
  private wall=new T.MeshStandardMaterial({color:"#eda9a1",roughness:.55});
  private stripe=new T.MeshStandardMaterial({color:"#f9d5a2"});
  private glass=new T.MeshPhysicalMaterial({color:"#a4dfd0",transmission:.65,roughness:.17,thickness:.3});
  private content=new T.Group();
  private plaque=new JellyInscription();
  inscription(word:string){
    this.plaque.set(word,"#b04b73");this.plaque.group.position.set(0,1.05,-this.width/2+.11);this.plaque.group.scale.setScalar(this.width*.72);
  }
  private exhibits=new T.Group();
  private exhibitUrl:string|undefined;
  private portraits:T.SpriteMaterial[]=[];
  showExhibit(url:string|undefined){
    if(url===this.exhibitUrl)return;this.exhibitUrl=url;
    this.exhibits.clear();
    for(const mat of this.portraits){mat.map?.dispose();mat.dispose();}this.portraits=[];
    if(!url)return;
    const jar=new T.Mesh(this.sphere,this.glass);jar.scale.set(1.45,1.7,1.45);jar.position.y=.88;
    const material=new T.SpriteMaterial({map:new T.TextureLoader().load(url),depthWrite:false});
    material.map!.colorSpace=T.SRGBColorSpace;this.portraits.push(material);
    const portrait=new T.Sprite(material);portrait.position.set(0,.86,.18);portrait.scale.setScalar(.96);
    this.exhibits.add(jar,portrait);
  }
  private library?:SalonDecor;
  private glazes:T.Material[]=[];
  private disposed=false;
  private pieces:readonly Furnishing[]=[];
  private width=4;
  private signature="";
  private avatar=new T.Mesh(this.sphere,this.glass);
  constructor(){
    this.scene.background=new T.Color("#edd9bf");
    this.scene.add(this.plaque.group,this.exhibits,this.content,this.avatar,new T.HemisphereLight("#fff3dc","#a27863",2));
    const sun=new T.DirectionalLight("#fff4d5",3);sun.position.set(-3,8,6);this.scene.add(sun);
    this.avatar.scale.set(.55,.6,.55);
    void loadSalon(url).then(lib=>{
      if(this.disposed){lib.dispose();return;}
      this.library=lib;this.rebuild();
    }).catch(()=>{/* Furniture keeps its glazed marker if its model cannot load. */});
  }
  set(width:number,pieces:readonly Furnishing[],tint:string,floor:string){
    const key=JSON.stringify([width,pieces,tint,floor]);if(key===this.signature)return;
    this.signature=key;this.width=width;this.pieces=pieces;this.wall.color.set(tint);this.floor.color.set(floor);this.rebuild();
  }
  private rebuild(){
    this.content.clear();for(const m of this.glazes)m.dispose();this.glazes=[];
    const w=this.width;
    const block=(x:number,y:number,z:number,sx:number,sy:number,sz:number,material:T.Material)=>{
      const mesh=new T.Mesh(this.box,material);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);this.content.add(mesh);
    };
    block(0,-.15,0,w,.3,w,this.floor);
    block(0,.7,-w/2,w,1.6,.15,this.wall);
    block(-w/2,.7,0,.15,1.6,w,this.wall);
    for(let i=1;i<w;i++){
      block(i-w/2,.003,0,.014,.006,w,this.stripe);
      block(0,.003,i-w/2,w,.006,.014,this.stripe);
    }
    for(const f of this.pieces){
      const glaze=glazeOf(f.item);
      const source=this.library?.group.getObjectByName("village_"+glaze.model);
      const model=source?.clone(true)??new T.Mesh(this.sphere,this.glass);
      if(glaze.color)model.traverse(node=>{
        if(!(node instanceof T.Mesh))return;
        const material=(node.material as T.MeshStandardMaterial).clone();material.color.lerp(new T.Color(glaze.color),.72);
        node.material=material;this.glazes.push(material);
      });
      model.matrixAutoUpdate=true;model.visible=true;model.position.set(0,0,0);model.updateMatrix();
      const bounds=new T.Box3().setFromObject(model),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
      const scale=.82/Math.max(size.x,size.y,size.z,.01),pivot=new T.Group();
      model.scale.multiplyScalar(scale);model.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
      pivot.position.set(f.x+.5-w/2,0,f.z+.5-w/2);pivot.rotation.y=f.turn*Math.PI/2;
      pivot.add(model);this.content.add(pivot);
    }
  }
  position(x:number,z:number){this.avatar.position.set(x+.5-this.width/2,.31,z+.5-this.width/2);}
  render(renderer:T.WebGPURenderer,aspect:number){
    const span=(this.width*.77+1)/Math.min(1,aspect);
    this.camera.left=-span*aspect;this.camera.right=span*aspect;this.camera.top=span;this.camera.bottom=-span;
    this.camera.position.set(5,7,9);this.camera.lookAt(0,0,0);this.camera.updateProjectionMatrix();renderer.render(this.scene,this.camera);
  }
  dispose(){
    this.disposed=true;this.plaque.dispose();this.showExhibit(undefined);this.scene.clear();for(const m of this.glazes)m.dispose();this.library?.dispose();
    for(const r of [this.box,this.sphere,this.floor,this.wall,this.stripe,this.glass])r.dispose();
  }
}
