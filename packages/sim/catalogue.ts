import type {PropKind} from "../../src/app/types.ts";
import {countItem,putItem,takeItem} from "./items.ts";
import type {VillageState} from "./store.ts";
export const DECOR_IDS=["bench","lamp","fence","flower","parasol","sign","jar","arch","fountain","bridge","stool","hut","bear","garland","rug","photo","leafstamp","frostlantern"] as const;
export type DecorBaseId=typeof DECOR_IDS[number];
/** Quarter turn belongs to the appearance identifier; collision stays square or radial. */
export type DecorItemId=DecorBaseId|`${DecorBaseId}:${1|2|3}`;
export const decorBase=(id:DecorItemId):DecorBaseId=>id.split(":")[0] as DecorBaseId;
export const decorTurn=(id:DecorItemId):number=>Number(id.split(":")[1]??0);
export const decorId=(id:DecorBaseId,turn:number):DecorItemId=>(turn%4?`${id}:${turn%4}`:id) as DecorItemId;
export const isDecorItem=(id:unknown):id is DecorItemId=>typeof id==="string"&&/^[a-z]+(?::[123])?$/.test(id)&&DECOR_IDS.includes(id.split(":")[0] as DecorBaseId);
export function decorSpec(id:DecorItemId):{prop:PropKind;size:number}{
 const base=decorBase(id);return {prop:["lamp","flower","parasol","sign","jar","stool","photo","leafstamp","frostlantern"].includes(base)?"post":"block",size:base==="rug"?.35:base==="flower"?.4:base==="photo"||base==="leafstamp"?.45:base==="frostlantern"?.55:base==="jar"?.55:base==="fountain"||base==="hut"?1.1:.8};
}
export const RECIPES:Readonly<Record<string,Readonly<Record<string,number>>>>=Object.fromEntries([...DECOR_IDS.map((id,i)=>[id,{sugar:3+i%3,dragee:1+i%2}]),["rod",{sugar:3,berlingot:2}],["net",{sugar:3,dragee:2}],["shovel",{sugar:4,berlingot:1}]]);
export function craft(s:VillageState,id:string):boolean{
 const ingredients=RECIPES[id];if(!ingredients||!s.recipes.includes(id)||Object.entries(ingredients).some(([item,n])=>countItem(s,item)<n))return false;
 let bag=s.pockets;for(const [item,n] of Object.entries(ingredients))bag=takeItem(bag,item,n)!;
 const next=putItem(bag,id);if(!next)return false;s.pockets=next;s.collection[id]??=s.day;return true;
}
