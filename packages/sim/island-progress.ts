import {dayEvents} from "./events.ts";
import type {VillageState} from "./store.ts";

export type IslandProgress = { purchases:number };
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
  s.progress={purchases:Math.min(previous+1,SHOP_EXPANSION)};
}

export function validateProgress(raw:unknown):IslandProgress|undefined {
  if(raw===undefined)return;
  const purchases=(raw as IslandProgress|null)?.purchases;
  if(typeof purchases!=="number"||!Number.isSafeInteger(purchases)||purchases<0||purchases>SHOP_EXPANSION)
    throw new Error("Compteur de la boutique invalide.");
  return {purchases};
}
