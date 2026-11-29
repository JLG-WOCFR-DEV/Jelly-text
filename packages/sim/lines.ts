import {remember} from "./memories.ts";
import {VILLAGER_DEFS} from "#content/index.ts";
import {hash} from "./clock.ts";
import {VILLAGERS,type VillagerId} from "./residents.ts";
import {countItem,itemName,takeItem,type ItemId} from "./items.ts";
import {grantReward} from "./rewards.ts";
import type {VillageState} from "./store.ts";
import {dayEvents,eventLabel} from "./events.ts";
import {villageSeason} from "./herbarium.ts";
import {DECOR_IDS} from "./catalogue.ts";
const residentLines=Object.fromEntries(VILLAGER_DEFS.map(v=>[v.id,v.dialogue])) as Record<VillagerId,(typeof VILLAGER_DEFS)[number]["dialogue"]>;
/** The full authored catalogue, including the lines the voice tests exercise. */
export const LINES=Object.fromEntries(VILLAGERS.map(({id,lines})=>[id,lines])) as Record<VillagerId,readonly string[]>;
/** Older callers also pass momentary observations. Only the game clock selects an authored line. */
export type LineContext={hour:number;recent?:string;event?:string;chimera?:boolean;wet?:boolean};
export function nextLine(s:VillageState,id:VillagerId,context:LineContext):string{
  const {hour}=context;
  const period=hour<5||hour>=21?"night":hour<12?"morning":hour<18?"afternoon":"evening";
  const lines=residentLines[id],weather=dayEvents(s.day).rain?"rain":"dry";
  const pool=[...lines.everyday,...lines.hour[period],...lines.season[villageSeason(s.day)],...lines.weather[weather]];
  if(s.friendship[id]>=3)pool.push(...lines.friends);
  const key=`lines:${id}`,n=s.daily[key]??0;
  s.daily[key]=(n+1)%pool.length;
  return pool[(n+hash(s.day+id))%pool.length]!;
}
export function talk(s:VillageState,id:VillagerId):void{if(s.daily[`talk:${id}`])return;s.daily[`talk:${id}`]=1;befriend(s,id,1);}
function befriend(s:VillageState,id:VillagerId,amount:number):void{
  const before=s.friendship[id];s.friendship[id]=Math.min(5,before+amount);
  if(before<3&&s.friendship[id]>=3&&!s.recipes.includes("flower"))s.recipes.push("flower");
  if(before<5&&s.friendship[id]===5){grantReward(s,"photo");remember(s,id,"keepsake","photo");}
}
export type DailyRequest={resident:VillagerId;item:ItemId;quantity:number;reward:number};
export function dailyRequests(day:string):DailyRequest[]{
  const requests:DailyRequest[]=[{resident:"reglisse",item:"berlingot",quantity:3,reward:60}];
  if(hash(day)%2)requests.push({resident:"guimauve",item:"sugar",quantity:3,reward:45});return requests;
}
export function acceptRequest(s:VillageState,id:VillagerId):boolean{if(!dailyRequests(s.day).some(r=>r.resident===id)||s.requests[id])return false;s.requests[id]=1;return true;}
export function offer(s:VillageState,id:VillagerId,item:string):{ok:boolean;request:boolean}{
  const request=dailyRequests(s.day).find(r=>r.resident===id&&r.item===item&&s.requests[id]===1);
  const quantity=request?.quantity??1;
  if(countItem(s,item)<quantity)return {ok:false,request:!!request};
  s.pockets=takeItem(s.pockets,item,quantity)!;
  if(request){s.requests[id]=2;s.nuggets+=request.reward;if(!s.recipes.includes("lamp"))s.recipes.push("lamp");}
  remember(s,id,"gift",item);
  befriend(s,id,request?2:VILLAGERS.find(v=>v.id===id)!.likes===item?2:1);return {ok:true,request:!!request};
}
export function dailyMail(s:VillageState):void{
  if(s.mail.some(m=>m.day===s.day))return;
  const recipe=hash(s.day)%5===0?DECOR_IDS[hash(`${s.day}:mail-recipe`)%15]:undefined;
  if(recipe&&!s.recipes.includes(recipe))s.recipes.push(recipe);
  s.mail.push({day:s.day,text:`Une nouvelle journée commence ! ${hash(s.day)%2?"Guimauve t’attend pour une promenade.":"Réglisse cherche des berlingots près de la rivière."} ${eventLabel(s.day)}${recipe?`\nVoici la recette : ${itemName(recipe)}.`:""}`,read:false});s.mail=s.mail.slice(-60);
}
