import * as T from "three/webgpu";
import {growth,type Landscape} from "#sim/landscaping.ts";
import {CHUNK,tileCenter,townIsland,levelAt,LEVEL_TOP,TILE} from "#world/island.ts";

export class LandscapeTiles{
  readonly group=new T.Group();
  private chunks=new Map<string,{signature:string;group:T.Group}>();
  private box=new T.BoxGeometry();private ball=new T.SphereGeometry(1,10,8);
  private dirt=new T.MeshStandardMaterial({color:"#b28c66"});
  private bark=new T.MeshStandardMaterial({color:"#82533a"});
  private leaf=new T.MeshStandardMaterial({color:"#8dac65"});
  private cherry=new T.MeshStandardMaterial({color:"#c45561"});
  private peach=new T.MeshStandardMaterial({color:"#eeac8c"});
  update(l:Landscape|undefined,day:string,island=townIsland()){
    const chunks=new Map<string,string[]>();
    for(const cell of [...Object.keys(l?.paths??{}),...Object.keys(l?.trees??{})]){
      const [x,z]=cell.split(",").map(Number),chunk=Math.floor(x!/CHUNK)+","+Math.floor(z!/CHUNK);
      const list=chunks.get(chunk)??[];list.push(cell);chunks.set(chunk,list);
    }
    for(const [key,c] of this.chunks)if(!chunks.has(key)){this.group.remove(c.group);this.chunks.delete(key);}
    for(const [key,list] of chunks){
      const signature=JSON.stringify(list.map(c=>[c,l?.terrain?.[c],l?.trees[c],l?.trees[c]?day:""]));
      const old=this.chunks.get(key);if(old?.signature===signature)continue;
      if(old)this.group.remove(old.group);
      const group=new T.Group();this.group.add(group);this.chunks.set(key,{signature,group});
      for(const cell of list){
        const [i,j]=cell.split(",").map(Number),{x,z}=tileCenter(island,i!,j!),y=LEVEL_TOP[levelAt(island,i!,j!)],tree=l?.trees[cell];
        const mesh=(g:T.BufferGeometry,m:T.Material,px:number,py:number,pz:number,sx:number,sy:number,sz:number)=>{
          const obj=new T.Mesh(g,m);obj.position.set(px,py,pz);obj.scale.set(sx,sy,sz);group.add(obj);
        };
        if(!tree){mesh(this.box,this.dirt,x,y+.001,z,TILE,.002,TILE);continue;}
        const size=.35+.22*growth(tree,day);
        mesh(this.box,this.bark,x,y+.05*size,z,.022*size,.1*size,.022*size);
        mesh(this.ball,this.leaf,x,y+.13*size,z,.068*size,.078*size,.065*size);
        if(growth(tree,day)===3&&(!tree.harvest||(Date.parse(day)-Date.parse(tree.harvest))/86400000>=3))
          for(const dx of [-.035,0,.035])mesh(this.ball,tree.fruit==="candied-cherry"?this.cherry:this.peach,x+dx,y+.12,z+.05,.014,.016,.014);
      }
    }
  }
  dispose(){this.group.removeFromParent();this.chunks.clear();for(const r of [this.box,this.ball,this.dirt,this.bark,this.leaf,this.cherry,this.peach])r.dispose();}
}
