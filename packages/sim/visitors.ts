import {hash} from "./clock.ts";
import {putItem,takeItem} from "./items.ts";
import type {VillageState} from "./store.ts";
import {VILLAGER_IDS,type VillagerId} from "./residents.ts";

export type Visitors={version:1;cocoa:number;contest?:{day:string;points:number;claimed:boolean};camp?:{resident:VillagerId;day:string}};
export const calendar=(day:string)=>new Date(day+"T12:00:00Z").getUTCDay();
const birthdays=["01-14","02-20","03-08","04-18","05-23","06-12","07-25","08-11","09-19","11-03"];
export const birthday=(day:string)=>VILLAGER_IDS[birthdays.indexOf(day.slice(5))];
export const cocoaPrice=(day:string)=>calendar(day)===0?90:48+hash("cacao:"+day)%124;
export const stallStock=(day:string)=>["jar","garland","parasol","stool","rug"][hash(day+":merchant")%5]!;
const wallet=(s:VillageState):Visitors=>s.visitors??={version:1,cocoa:0};
export function tradeCocoa(s:VillageState,buy:boolean){
  const stock=s.visitors?.cocoa??0,price=cocoaPrice(s.day);
  if(buy){
    if(calendar(s.day)!==0||s.nuggets<price||stock>=50)return false;
    s.nuggets-=price;wallet(s).cocoa++;return true;
  }
  if(calendar(s.day)===0||stock===0||s.nuggets+price>9999999)return false;
  s.nuggets+=price;wallet(s).cocoa--;return true;
}
export function merchantSale(s:VillageState){
  if(calendar(s.day)!==3||s.nuggets<180||s.daily.merchant)return false;
  const item=stallStock(s.day),bag=putItem(s.pockets,item);
  if(!bag)return false;s.pockets=bag;s.nuggets-=180;s.collection[item]??=s.day;s.daily.merchant=1;return true;
}
export function contestCatch(s:VillageState,item:string){
  if(calendar(s.day)!==6)return;
  const w=wallet(s);
  if(w.contest?.day!==s.day)w.contest={day:s.day,points:0,claimed:false};
  w.contest.points=Math.min(99999,w.contest.points+1+hash(item)%4);
}
export function contestRank(s:VillageState){
  const points=s.visitors?.contest?.day===s.day?s.visitors.contest.points:0;
  const rivals=Array.from({length:3},(_,i)=>2+hash(s.day+":rival:"+i)%10);
  return {points,rivals,rank:1+rivals.filter(n=>n>=points).length};
}
export function claimContest(s:VillageState){
  const c=s.visitors?.contest;
  if(calendar(s.day)!==6||c?.day!==s.day||c.claimed||contestRank(s).rank!==1)return false;
  const bag=putItem(s.pockets,"garland");if(!bag)return false;
  s.pockets=bag;c.claimed=true;s.collection.garland??=s.day;return true;
}
export function shareBirthday(s:VillageState){
  const id=birthday(s.day);if(!id||s.daily.birthday)return false;
  const bag=takeItem(s.pockets,"sugar");if(!bag)return false;
  s.pockets=bag;s.daily.birthday=1;s.friendship[id]=Math.min(5,s.friendship[id]+1);return true;
}
export function validateVisitors(raw:unknown):Visitors|undefined{
  if(raw===undefined)return;
  const w=raw as Visitors,day=(s:string)=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s));
  if(!w||w.version!==1||!Number.isInteger(w.cocoa)||w.cocoa<0||w.cocoa>50||
    (w.contest&&(!day(w.contest.day)||typeof w.contest.claimed!=="boolean"||!Number.isInteger(w.contest.points)||w.contest.points<0||w.contest.points>99999))||
    (w.camp&&(!VILLAGER_IDS.includes(w.camp.resident)||!day(w.camp.day))))throw Error("Agenda du village invalide.");
  return structuredClone(w);
}

export function inviteCamper(s:VillageState,id:VillagerId){
  if(s.visitors?.camp)return false;
  wallet(s).camp={resident:id,day:s.day};return true;
}
export function agreeDeparture(s:VillageState,id:VillagerId){
  if(s.visitors?.camp?.resident!==id)return false;
  delete s.visitors.camp;return true;
}
