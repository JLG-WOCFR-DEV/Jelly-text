import * as T from "three/webgpu";
import {TOWN,TOWN_SCALE as K} from "../physics/town-layout.ts";
import type {WarmSeason} from "#sim/summer-walk.ts";

const place={x:(TOWN.plaza.x+.145)*K,z:(TOWN.plaza.z+.085)*K};
export function warmStation(season:WarmSeason,step:number){
  if(step===2)return place;
  if(step===0){const bridge=TOWN.bridges[season==="lemon"?1:0];return {x:(bridge.x-.14)*K,z:bridge.z*K};}
  const building=TOWN.buildings.find(b=>b.id===(season==="lemon"?"tea":"hall"))!;
  return {x:(building.x-building.w*.6)*K,z:(building.z+building.d*.7)*K};
}
export class SummerMarker{
  readonly group=new T.Group();
  private shape=new T.SphereGeometry(1,16,12);
  private berry=new T.Mesh(this.shape,new T.MeshStandardMaterial({color:"#c94452"}));
  private feast=new T.Mesh(new T.TorusGeometry(.055,.009,8,24),new T.MeshStandardMaterial({color:"#eab34c"}));
  private lantern=new T.Mesh(new T.SphereGeometry(.033,8,6),new T.MeshStandardMaterial({color:"#ffe3a0",emissive:"#ffbc55"}));
  constructor(){this.group.add(this.berry,this.feast,this.lantern);this.lantern.position.set(place.x,TOWN.base.top*K+.075,place.z);this.feast.position.set(place.x,TOWN.base.top*K+.074,place.z);}
  update(season:WarmSeason|undefined,step:number,celebrated:boolean,visible:boolean,colour?:"rose"|"citron"){
    this.group.visible=visible;this.berry.visible=!!season&&step<3;this.feast.visible=!!colour||celebrated;this.feast.material.color.set(colour==="rose"?"#ce7086":"#eab34c");this.lantern.visible=celebrated;
    if(!season||step>=3)return;
    const point=warmStation(season,step);this.berry.position.set(point.x,TOWN.base.top*K+.044,point.z);
    this.berry.material.color.set(season==="lemon"?"#edd053":"#c94452");
    this.berry.scale.set(season==="lemon"?.037:.028,.032,.026);
  }
  dispose(){this.group.removeFromParent();this.shape.dispose();this.lantern.geometry.dispose();this.lantern.material.dispose();this.feast.geometry.dispose();this.feast.material.dispose();this.berry.material.dispose();}
}
