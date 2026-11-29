import {TOWN,TOWN_SCALE as K} from "../../src/physics/town-layout.ts";

export const parcels=["house-3","house-4"] as const;
export const icing={fraise:"#c96578",pistache:"#83aa75",citron:"#e8bd4e",myrtille:"#8078ae"};
export type Address={parcel:typeof parcels[number];roof:keyof typeof icing;door:keyof typeof icing};
export function validateAddress(raw:unknown):Address|undefined{
  if(raw===undefined)return;
  const a=raw as Address;
  if(!a||!parcels.includes(a.parcel)||!Object.hasOwn(icing,a.roof)||!Object.hasOwn(icing,a.door))throw Error("Adresse invalide.");
  return {parcel:a.parcel,roof:a.roof,door:a.door};
}
export function houseLocation(parcel:Address["parcel"]){
  const b=TOWN.buildings.find(b=>b.id===parcel)!;
  return {x:b.x*K,z:b.z*K,w:b.w*K,d:b.d*K,h:b.h*K,y:TOWN.base.top*K};
}
export function letterbox(a:Address){
  const b=houseLocation(a.parcel);
  return {x:b.x-b.w*.64,z:b.z+b.d*.71};
}
