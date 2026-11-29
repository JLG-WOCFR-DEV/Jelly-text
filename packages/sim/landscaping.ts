import {putItem,takeItem} from "./items.ts";
import type {VillageState} from "./store.ts";

export const fruits=["candied-cherry","marshmallow-peach"] as const;
type Fruit=typeof fruits[number];
export type Tree={fruit:Fruit;planted:string;harvest?:string};
export type Landscape={version:1;licensed?:boolean;works?:Record<string,"bridge"|"ramp">;terrain?:Record<string,"beach"|"meadow"|"cliff"|"sea">;paths:Record<string,true>;trees:Record<string,Tree>};
export const emptyLandscape=():Landscape=>({version:1,paths:{},trees:{}});
const editable=(key:string)=>/^\d{1,2},\d{1,2}$/.test(key)&&Number(key.split(",")[0])<72&&Number(key.split(",")[1])<52;
const age=(from:string,to:string)=>(Date.parse(to)-Date.parse(from))/86400000;
export const growth=(tree:Tree,day:string)=>Math.max(0,Math.min(3,age(tree.planted,day)));
export function changePath(s:VillageState,key:string){
  if(!editable(key))return false;
  const l=s.landscape??=emptyLandscape();if(l.trees[key])return false;
  if(l.paths[key])delete l.paths[key];else l.paths[key]=true;
  return true;
}
export function sowFruit(s:VillageState,key:string,fruit:Fruit){
  if(!editable(key)||s.landscape?.trees[key]||s.landscape?.paths[key])return false;
  const bag=takeItem(s.pockets,fruit);if(!bag)return false;
  s.pockets=bag;(s.landscape??=emptyLandscape()).trees[key]={fruit,planted:s.day};return true;
}
export function harvestFruit(s:VillageState,key:string){
  const tree=s.landscape?.trees[key];if(!tree||growth(tree,s.day)<3||tree.harvest&&age(tree.harvest,s.day)<3)return false;
  const bag=putItem(s.pockets,tree.fruit,3);if(!bag)return false;s.pockets=bag;tree.harvest=s.day;return true;
}
export function validateLandscape(raw:unknown):Landscape|undefined{
  if(raw===undefined)return;
  const l=raw as Landscape,dict=(v:unknown)=>!!v&&typeof v==="object"&&!Array.isArray(v);
  const day=(s:string)=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s));
  if(!l||l.version!==1||(l.licensed!==undefined&&typeof l.licensed!=="boolean")||
    (l.works!==undefined&&(!dict(l.works)||Object.keys(l.works).length>60||!Object.entries(l.works).every(([k,v])=>editable(k)&&(v==="bridge"||v==="ramp"))))||
    (l.terrain!==undefined&&(!l.licensed||!dict(l.terrain)||!Object.entries(l.terrain).every(([k,v])=>editable(k)&&["beach","meadow","cliff","sea"].includes(v))))||!dict(l.paths)||!dict(l.trees)||!Object.entries(l.paths).every(([k,v])=>editable(k)&&v===true)||
    !Object.entries(l.trees).every(([k,t])=>editable(k)&&!l.paths[k]&&t&&fruits.includes(t.fruit)&&day(t.planted)&&(!t.harvest||day(t.harvest))))throw Error("Aménagement de l’île invalide.");
  return structuredClone(l);
}
