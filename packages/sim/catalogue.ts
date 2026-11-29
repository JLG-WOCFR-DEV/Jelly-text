import type {PropKind} from "../../src/app/types.ts";
import {RECIPE_DEFS} from "#content/index.ts";
import {ITEMS,countItem,putItem,takeItem} from "./items.ts";
import type {VillageState} from "./store.ts";
/** Ids the scene format accepts as `decorItem`; `items.json` gives each one a `decor` entry, in this order (verify-content). */
export const DECOR_IDS=["bench","lamp","fence","flower","parasol","sign","jar","arch","fountain","bridge","stool","hut","bear","garland","rug","photo","leafstamp","frostlantern",
"benchfraise","benchcitron","benchmenthe","benchcassis","benchcacao",
"lampfraise","lampcitron","lampmenthe","lampcassis","lampcacao",
"fencefraise","fencecitron","fencementhe","fencecassis","fencecacao",
"flowerfraise","flowercitron","flowermenthe","flowercassis","flowercacao",
"parasolfraise","parasolcitron","parasolmenthe","parasolcassis","parasolcacao",
"signfraise","signcitron","signmenthe","signcassis","signcacao",
"jarfraise","jarcitron","jarmenthe","jarcassis","jarcacao",
"archfraise","archcitron","archmenthe","archcassis","archcacao",
"fountainfraise","fountaincitron","fountainmenthe","fountaincassis","fountaincacao",
"bridgefraise","bridgecitron","bridgementhe","bridgecassis","bridgecacao",
"stoolfraise","stoolcitron","stoolmenthe","stoolcassis","stoolcacao",
"hutfraise","hutcitron","hutmenthe","hutcassis","hutcacao",
"bearfraise","bearcitron","bearmenthe","bearcassis","bearcacao",
"garlandfraise","garlandcitron","garlandmenthe","garlandcassis","garlandcacao",
"rugfraise","rugcitron","rugmenthe","rugcassis","rugcacao"] as const;
export type DecorBaseId=typeof DECOR_IDS[number];
/** Quarter turn belongs to the appearance identifier; collision stays square or radial. */
export type DecorItemId=DecorBaseId|`${DecorBaseId}:${1|2|3}`;
export const decorBase=(id:DecorItemId):DecorBaseId=>id.split(":")[0] as DecorBaseId;
export const decorTurn=(id:DecorItemId):number=>Number(id.split(":")[1]??0);
export const decorId=(id:DecorBaseId,turn:number):DecorItemId=>(turn%4?`${id}:${turn%4}`:id) as DecorItemId;
export const isDecorItem=(id:unknown):id is DecorItemId=>typeof id==="string"&&/^[a-z]+(?::[123])?$/.test(id)&&DECOR_IDS.includes(id.split(":")[0] as DecorBaseId);
export function decorSpec(id:DecorItemId):{prop:PropKind;size:number}{
 const decor=ITEMS.find(item=>item.id===decorBase(id))!.decor!;return {prop:decor.collision,size:decor.size};
}
export const RECIPES:Readonly<Record<string,Readonly<Record<string,number>>>>=RECIPE_DEFS;
export function craft(s:VillageState,id:string):boolean{
 const ingredients=RECIPES[id];if(!ingredients||!s.recipes.includes(id)||Object.entries(ingredients).some(([item,n])=>countItem(s,item)<n))return false;
 let bag=s.pockets;for(const [item,n] of Object.entries(ingredients))bag=takeItem(bag,item,n)!;
 const next=putItem(bag,id);if(!next)return false;s.pockets=next;s.collection[id]??=s.day;return true;
}
