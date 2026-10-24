import {hash} from "./clock.ts";
import {VILLAGERS,type VillagerId} from "./residents.ts";
import {countItem,takeItem,type ItemId} from "./items.ts";
import {grantReward} from "./rewards.ts";
import type {VillageState} from "./store.ts";
import {eventLabel} from "./events.ts";
import {DECOR_IDS} from "./catalogue.ts";
import {itemName} from "./items.ts";
const BASE:Record<VillagerId,readonly string[]>={
  guimauve:["Tu as bien dormi ?","La place est plus douce quand tu es là.","Je garde un nuage pour toi.","La barbe à papa a poussé cette nuit.","Prends le temps de regarder la rivière."],
  reglisse:["Hum. Te voilà.","J’ai rangé mes berlingots. Enfin, presque.","Ce banc pourrait être plus près du goûter.","Je surveille le pont. Quelqu’un doit le faire.","Ne dis pas aux autres que je t’attendais."],
  praline:["On fait le tour du village ?","J’ai encore battu mon record de promenade !","Les ponts sont parfaits pour s’échauffer.","Un bon goûter, et on repart !","La rivière me donne envie de pêcher."],
  berlingot:["Quelle entrée remarquable !","Ce village a besoin d’un peu de panache.","Ma couleur va très bien avec le ciel.","Admire la lumière sur cette fontaine.","Le bon goût commence par un bon bonbon."],
  caramel:["Il est déjà l’heure du goûter ?","J’ai rêvé d’un coussin en guimauve.","Je marche lentement pour garder mon énergie.","Ce coin est parfait pour une sieste.","Tu crois que les nuages sont fourrés ?"],
  dragee:["Tu as vu ce petit éclat ?","J’ai une nouvelle question pour la rivière.","Il reste tant de coins à explorer !","Les lucioles connaissent-elles nos noms ?","Viens, on regarde derrière cet arbre."],
};
const ENDINGS=["", " On se retrouve tout à l’heure.", " Le village garde encore des surprises.", " Cette journée me plaît.", " Ça me donne une idée.", " Tu me raconteras ta promenade."];
export const LINES=Object.fromEntries(VILLAGERS.map(v=>[v.id,BASE[v.id].flatMap(line=>ENDINGS.map(end=>line+end))])) as Record<VillagerId,string[]>;
export type LineContext={hour:number;recent?:string;event?:string;chimera?:boolean;wet?:boolean};
export function nextLine(s:VillageState,id:VillagerId,context:LineContext):string{
  const key=`lines:${id}`,n=s.daily[key]??0,pool=LINES[id],line=pool[(n+hash(s.day+id))%pool.length]!;s.daily[key]=n+1;
  const prefix=context.wet?"Tu as pris un bain de sirop ! ":context.chimera?"Tu as ramené un ami sur ton épaule ! ":context.event?`${context.event}. `:context.recent?`Tu as trouvé ${context.recent} ? `:s.friendship[id]>=3?"Quel plaisir de te revoir ! ":s.requests[id]===1?"Ma petite demande tient toujours. ":context.hour<12?"Bonjour ! ":context.hour>=21?"Tu profites de la nuit ? ":context.hour>=18?"Bonsoir ! ":"";
  return prefix+line;
}
export function talk(s:VillageState,id:VillagerId):void{if(s.daily[`talk:${id}`])return;s.daily[`talk:${id}`]=1;befriend(s,id,1);}
function befriend(s:VillageState,id:VillagerId,amount:number):void{
  const before=s.friendship[id];s.friendship[id]=Math.min(5,before+amount);
  if(before<3&&s.friendship[id]>=3&&!s.recipes.includes("flower"))s.recipes.push("flower");
  if(before<5&&s.friendship[id]===5)grantReward(s,"photo");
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
  const liked:Record<VillagerId,string>={guimauve:"cotton",reglisse:"berlingot",praline:"marshmallow",berlingot:"feather",caramel:"soft-caramel",dragee:"firefly"};
  befriend(s,id,request?2:liked[id]===item?2:1);return {ok:true,request:!!request};
}
export function dailyMail(s:VillageState):void{
  if(s.mail.some(m=>m.day===s.day))return;
  const recipe=hash(s.day)%5===0?DECOR_IDS[hash(`${s.day}:mail-recipe`)%15]:undefined;
  if(recipe&&!s.recipes.includes(recipe))s.recipes.push(recipe);
  s.mail.push({day:s.day,text:`Une nouvelle journée commence ! ${hash(s.day)%2?"Guimauve t’attend pour une promenade.":"Réglisse cherche des berlingots près de la rivière."} ${eventLabel(s.day)}${recipe?`\nVoici la recette : ${itemName(recipe)}.`:""}`,read:false});s.mail=s.mail.slice(-60);
}
