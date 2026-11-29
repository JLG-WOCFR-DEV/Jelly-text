import {TOWN,TOWN_SCALE as K} from "../../src/physics/town-layout.ts";

export const parcels=["house-3","house-4"] as const;
export const icing={fraise:"#c96578",pistache:"#83aa75",citron:"#e8bd4e",myrtille:"#8078ae"};
export type MotifDot={x:number;y:number;color:string};
export type Address={parcel:typeof parcels[number];roof:keyof typeof icing;door:keyof typeof icing;motif?:MotifDot[];inscription?:string;chime?:number[]};
export function validateAddress(raw:unknown):Address|undefined{
  if(raw===undefined)return;
  const a=raw as Address;
  if(!a||!parcels.includes(a.parcel)||!Object.hasOwn(icing,a.roof)||!Object.hasOwn(icing,a.door))throw Error("Adresse invalide.");
  if(a.chime!==undefined&&(!Array.isArray(a.chime)||a.chime.length!==3||!a.chime.every(n=>Number.isInteger(n)&&n>=0&&n<4)))throw Error("Sonnette invalide.");
  if(a.inscription!==undefined&&(typeof a.inscription!=="string"||!a.inscription.trim()||a.inscription.length>24||/\p{Cc}/u.test(a.inscription)))throw Error("Inscription invalide.");
  if(a.motif!==undefined&&(!Array.isArray(a.motif)||a.motif.length>64||!a.motif.every(p=>p&&[p.x,p.y].every(n=>Number.isFinite(n)&&Math.abs(n)<=1)&&/^#[a-f0-9]{6}$/i.test(p.color))))throw Error("Motif invalide.");
  return {motif:a.motif?.map(({x,y,color})=>({x,y,color})),inscription:a.inscription,parcel:a.parcel,roof:a.roof,door:a.door,...(a.chime?{chime:[...a.chime]}:{})};
}
export function houseLocation(parcel:Address["parcel"]){
  const b=TOWN.buildings.find(b=>b.id===parcel)!;
  return {x:b.x*K,z:b.z*K,w:b.w*K,d:b.d*K,h:b.h*K,y:TOWN.base.top*K};
}
export function letterbox(a:Address){
  const b=houseLocation(a.parcel);
  return {x:b.x-b.w*.64,z:b.z+b.d*.71};
}
