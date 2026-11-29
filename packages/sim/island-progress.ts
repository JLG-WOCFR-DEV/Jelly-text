import {dayEvents} from "./events.ts";
import type {VillageState} from "./store.ts";

export type IslandProgress = { purchases:number; bridge?:boolean; ramp?:boolean };
export const SHOP_EXPANSION = 8;
export const MUSEUM_OPENING = 5;

export function museumDonations(s:VillageState):number {
  return Object.keys(s.museum.donated).length;
}

export function extraShelves(s:VillageState):number {
  const market = dayEvents(s.day).market ? 2 : 0;
  return market + ((s.progress?.purchases??0)>=SHOP_EXPANSION ? 3 : 0);
}

export function recordPurchase(s:VillageState):void {
  const previous=s.progress?.purchases??0;
  s.progress={...s.progress,purchases:Math.min(previous+1,SHOP_EXPANSION)};
}

export function validateProgress(raw:unknown):IslandProgress|undefined {
  if(raw===undefined)return;
  const purchases=(raw as IslandProgress|null)?.purchases;
  if(typeof purchases!=="number"||!Number.isSafeInteger(purchases)||purchases<0||purchases>SHOP_EXPANSION)
    throw new Error("Compteur de la boutique invalide.");
  const {bridge,ramp}=raw as IslandProgress;
  if([bridge,ramp].some(v=>v!==undefined&&typeof v!=="boolean")||(ramp&&!bridge))throw new Error("Ouvrages invalides.");
  return {purchases,bridge,ramp};
}

export const workKinds=["bridge","ramp"] as const;
export type PublicWork=typeof workKinds[number];
export const workPrices={bridge:4500,ramp:6000};
export function canBuild(s:VillageState,work:PublicWork):boolean{
  return !s.progress?.[work] && museumDonations(s)>=MUSEUM_OPENING &&
    (s.progress?.purchases??0)>=SHOP_EXPANSION && (work==="bridge"||!!s.progress?.bridge);
}
export function financeWork(s:VillageState,work:PublicWork):boolean{
  if(!canBuild(s,work)||s.nuggets<workPrices[work])return false;
  s.nuggets-=workPrices[work];
  s.progress={...s.progress,purchases:s.progress?.purchases??0,[work]:true};
  return true;
}
