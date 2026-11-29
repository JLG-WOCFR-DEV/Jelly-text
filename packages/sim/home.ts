import {DECOR_IDS,RECIPES,type DecorBaseId} from "./catalogue.ts";
import {putItem,takeItem} from "./items.ts";
import type {Pocket,VillageState} from "./store.ts";

export type Furnishing={item:DecorBaseId;x:number;z:number;turn:number};
export const finishes={biscuit:"#c68955",fraise:"#dd9e9b",menthe:"#a2c5ad",cacao:"#926653"} as const;
export type Finish=keyof typeof finishes;
export type Home={version:1;wall?:Finish;floor?:Finish;size:number;cupboard:Pocket[];furniture:Furnishing[]};
export const expansionPrices=[6000,15000,30000] as const;
export const emptyHome=():Home=>({version:1,size:0,cupboard:[],furniture:[]});
export const homeWidth=(home:Home)=>4+home.size*2;
const validCell=(n:unknown,max:number)=>typeof n==="number"&&Number.isInteger(n)&&n>=0&&n<max;
export function validateHome(raw:unknown):Home|undefined{
  if(raw===undefined)return;
  const h=raw as Home;
  if(!h||h.version!==1||!validCell(h.size,4)||[h.wall,h.floor].some(v=>v!==undefined&&!Object.hasOwn(finishes,v))||!Array.isArray(h.cupboard)||h.cupboard.length>100||
    !h.cupboard.every(p=>p&&typeof p.item==="string"&&/^[a-z0-9:_-]{1,100}$/.test(p.item)&&validCell(p.quantity-1,10))||
    !Array.isArray(h.furniture)||h.furniture.length>homeWidth(h)**2||
    !h.furniture.every(f=>f&&DECOR_IDS.includes(f.item)&&validCell(f.x,homeWidth(h))&&validCell(f.z,homeWidth(h))&&validCell(f.turn,4))||
    new Set(h.furniture.map(f=>f.x+","+f.z)).size!==h.furniture.length)throw Error("Maison invalide.");
  return structuredClone(h);
}
export function expandHome(s:VillageState){
  const h=s.home??emptyHome(),price=expansionPrices[h.size];
  if(price===undefined||s.nuggets<price)return false;
  s.nuggets-=price;h.size++;s.home=h;return true;
}
export function moveHomeItem(s:VillageState,item:string,deposit:boolean){
  const h=s.home??emptyHome(),from=deposit?s.pockets:h.cupboard,to=deposit?h.cupboard:s.pockets;
  const less=takeItem(from,item),more=putItem(to,item,1,deposit?100:20);
  if(!less||!more)return false;
  s.pockets=deposit?less:more;h.cupboard=deposit?more:less;s.home=h;return true;
}
export function placeHomeItem(s:VillageState,item:DecorBaseId,x:number,z:number){
  const h=s.home??emptyHome();
  if(!DECOR_IDS.includes(item)||![x,z].every(n=>validCell(n,homeWidth(h)))||h.furniture.some(f=>f.x===x&&f.z===z))return false;
  const less=takeItem(s.pockets,item);if(!less)return false;
  s.pockets=less;h.furniture.push({item,x,z,turn:0});s.home=h;return true;
}
export function craftAtHome(s:VillageState,item:string){
  const recipe=RECIPES[item];if(!recipe||!s.recipes.includes(item))return false;
  let bag=s.pockets,stock=s.home?.cupboard??[];
  for(const [id,amount] of Object.entries(recipe)){
    const pocketUnits=bag.filter(p=>p.item===id).reduce((n,p)=>n+p.quantity,0);
    const use=Math.min(pocketUnits,amount);
    if(use)bag=takeItem(bag,id,use)!;
    if(amount>use){const next=takeItem(stock,id,amount-use);if(!next)return false;stock=next;}
  }
  const result=putItem(bag,item);if(!result)return false;
  s.pockets=result;(s.home??=emptyHome()).cupboard=stock;s.collection[item]??=s.day;return true;
}
export function rearrangeHome(s:VillageState,x:number,z:number,remove:boolean){
  const h=s.home,idx=h?.furniture.findIndex(f=>f.x===x&&f.z===z)??-1;
  if(!h||idx<0)return false;
  const f=h.furniture[idx]!;
  if(remove){const bag=putItem(s.pockets,f.item);if(!bag)return false;s.pockets=bag;h.furniture.splice(idx,1);}
  else f.turn=(f.turn+1)%4;
  return true;
}
