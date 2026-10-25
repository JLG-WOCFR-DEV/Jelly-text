import {hash} from "./clock.ts";
import type {VillageState} from "./store.ts";
import {putItem} from "./items.ts";
export function shakeTree(s:VillageState,index:number):number{const key=`tree:${index}`;if(s.daily[key])return 0;s.daily[key]=1;return 1+hash(`${s.day}:${key}`)%3;}
export type Fishing={attempt:number;start:number;bite:number;item:"marshmallow"|"soft-caramel"|"lost-lollipop"|"licorice-boot"};
export function castLine(day:string,attempt:number,time:number):Fishing{
 const seed=hash(`${day}:fishing:${attempt}`);return {attempt,start:time,bite:time+1.5+(seed%2500)/1000,item:(seed%20===0?"licorice-boot":["marshmallow","soft-caramel","lost-lollipop"][seed%3]) as Fishing["item"]};
}
export const fishingPhase=(fish:Fishing,time:number,lessReflex=false):"waiting"|"bite"|"escaped"=>time<fish.bite?"waiting":time<=fish.bite+(lessReflex?1:.5)?"bite":"escaped";
function reward(s:VillageState,item:string):boolean{const bag=putItem(s.pockets,item);if(!bag)return false;s.pockets=bag;s.collection[item]??=s.day;return true;}
export function reelIn(s:VillageState,fish:Fishing,time:number):boolean{const key=`fish-reward:${fish.attempt}`;if(s.daily[key]||fishingPhase(fish,time,s.lessReflex)!=="bite"||!reward(s,fish.item))return false;s.daily[key]=1;return true;}
export const nightActivity=(hour:number):boolean=>hour>=20||hour<5;
export function catchFirefly(s:VillageState,id:string,hour:number):boolean{const key=`fly:${id}`;if(!nightActivity(hour)||s.daily[key]||!reward(s,"firefly"))return false;s.daily[key]=1;return true;}
export function digTreasure(s:VillageState):boolean{if(s.daily.treasure||!reward(s,"treasure"))return false;s.daily.treasure=1;return true;}
