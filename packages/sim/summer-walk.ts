import {grantReward} from "./rewards.ts";
import {villageSeason} from "./herbarium.ts";
import type {VillageState} from "./store.ts";

export const walks={
  strawberry:{name:"Fraise",steps:["Cueillir les fraises près du pont nord","Écraser les fraises près de la halle","Partager la confiture sur la place"],reward:"jarfraise"},
  lemon:{name:"Citron",steps:["Prélever un zeste près du pont sud","Presser le citron au salon de thé","Servir la citronnade sur la place"],reward:"jarcitron"},
} as const;
export type WarmSeason=keyof typeof walks;
export type SummerWalk={version:1;active?:WarmSeason;strawberry:number;lemon:number;fete?:string};
export const freshWalk=():SummerWalk=>({version:1,strawberry:0,lemon:0});
export function activeWalk(s:VillageState):WarmSeason|undefined{
  const current=s.summer?.active??villageSeason(s.day);
  return current==="strawberry"||current==="lemon"?current:undefined;
}
export function advanceWalk(s:VillageState,season:WarmSeason,expected:number){
  const walk=s.summer??=freshWalk();
  if(activeWalk(s)!==season||walk[season]!==expected||expected>=3)return false;
  if(expected===2){grantReward(s,walks[season].reward);if(!s.recipes.includes(walks[season].reward))s.recipes.push(walks[season].reward);}
  walk[season]++;return true;
}
export function validateSummer(raw:unknown):SummerWalk|undefined{
  if(raw===undefined)return;
  const w=raw as SummerWalk;
  if(!w||w.version!==1||![w.strawberry,w.lemon].every(v=>Number.isInteger(v)&&v>=0&&v<=3)||
    (w.active!==undefined&&!Object.hasOwn(walks,w.active))||(w.fete!==undefined&&(!/^\d{4}-\d\d-\d\d$/.test(w.fete)||w.strawberry!==3||w.lemon!==3)))throw Error("Carnet des promenades invalide.");
  return structuredClone(w);
}
