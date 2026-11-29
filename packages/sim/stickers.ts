// Plan 020, D3: the gommettes. Each day draws up to five small goals the player can reach that very day, lifetime
// milestones pay a few more, and a counter trades them for furniture. Progress is read from what the save already
// keeps of the day (catches, strikes, talks, gifts to the museum): no action has to report here.
import {extraShelves} from "./island-progress.ts";
import {DECOR_IDS} from "./catalogue.ts";
import {hash} from "./clock.ts";
import {critter} from "./critters.ts";
import {sellPrice,shopStock} from "./economy.ts";
import {WATERING_CAN,wateredToday} from "./garden.ts";
import {countItem,putItem} from "./items.ts";
import {dailyRequests} from "./lines.ts";
import {donatable} from "./museum.ts";
import {shakenToday} from "./orchard.ts";
import {VILLAGERS,type VillagerId} from "./residents.ts";
import type {VillageState} from "./store.ts";
import {durability,toolLeft} from "./tools.ts";

/** What the island still offers when the goals are drawn (`stickerFacts`, #world/stickers.ts): counts left to do. */
export type StickerFacts=Readonly<{
  /** Finds on the ground, by item. */
  pickups:Readonly<Record<string,number>>;
  shadows:number;bugs:number;digs:number;strikes:number;cottonTrees:number;fruitTrees:number;treasure:boolean;
  /** Residents outside now and for an hour more: one who is about to go home promises nothing. */
  residents:readonly VillagerId[];
}>;

export const GOAL_IDS=["pickup","fish","bug","dig","rock","shake","fruit","treasure","talk","request","donate","water","buy","sell","mail"] as const;
export type GoalId=typeof GOAL_IDS[number];
/** `from`: what was already done when the goal was drawn; the player does `target` more. */
export type Goal={id:GoalId;target:number;from:number;done:boolean};
export type StickersState={version:1;
  /** The day the goals were drawn for; empty before the first draw. */
  day:string;goals:Goal[];
  balance:number;earned:number;
  /** Tiers already paid, by milestone. */
  milestones:Record<string,number>;
};
export const GOALS_A_DAY=5;
/** Gommettes a goal pays, the five together pay on top, and a milestone's tier pays. */
export const GOAL_PAY=1,FULL_DAY_PAY=1,TIER_PAY=2;
const MAX=999999;
export const initialStickers=():StickersState=>({version:1,day:"",goals:[],balance:0,earned:0,milestones:{}});

/** An object the player put on the ground: picking it up again is no find. */
export const putDown=(pickup:string):boolean=>pickup.startsWith("drop-");
const keys=(s:Pick<VillageState,"daily">,prefix:string):string[]=>Object.keys(s.daily).filter(k=>k.startsWith(prefix)&&s.daily[k]);
const usesLeft=(s:VillageState,tool:string):number=>toolLeft(s,tool)+Math.max(0,countItem(s,tool)-1)*durability(tool);
const sum=(counts:Readonly<Record<string,number>>):number=>Object.values(counts).reduce((a,b)=>a+b,0);

/** The goals: how much of each is done today, how much more can be done today, the targets it may ask, the tool it wears. */
const GOALS:Readonly<Record<GoalId,{targets:readonly number[];tool?:string;progress:(s:VillageState)=>number;left:(s:VillageState,f:StickerFacts)=>number}>>={
  pickup:{targets:[3,5,8],progress:s=>s.collected.filter(id=>!putDown(id)).length,left:(_,f)=>sum(f.pickups)},
  fish:{targets:[2,3],tool:"rod",progress:s=>keys(s,"fish:").length,left:(_,f)=>f.shadows},
  bug:{targets:[2,3],tool:"net",progress:s=>keys(s,"bug:").length,left:(_,f)=>f.bugs},
  dig:{targets:[1,2],tool:"shovel",progress:s=>keys(s,"dig:").length,left:(_,f)=>f.digs},
  rock:{targets:[3,6],tool:"shovel",progress:s=>keys(s,"rock:").reduce((n,k)=>n+s.daily[k]!,0),left:(_,f)=>f.strikes},
  shake:{targets:[2,4],progress:s=>keys(s,"tree:").length,left:(_,f)=>f.cottonTrees},
  fruit:{targets:[1,3],progress:s=>shakenToday(s).length,left:(_,f)=>f.fruitTrees},
  treasure:{targets:[1],tool:"shovel",progress:s=>s.daily.treasure?1:0,left:(_,f)=>f.treasure?1:0},
  talk:{targets:[1,2,3],progress:s=>keys(s,"talk:").length,left:(s,f)=>f.residents.filter(id=>!s.daily[`talk:${id}`]).length},
  request:{targets:[1],progress:s=>Object.values(s.requests).filter(n=>n===2).length,
    left:(s,f)=>dailyRequests(s.day).filter(r=>(s.requests[r.resident]??0)<2&&f.residents.includes(r.resident)&&countItem(s,r.item)+(f.pickups[r.item]??0)>=r.quantity).length},
  donate:{targets:[1,2],progress:s=>Object.values(s.museum.donated).filter(day=>day===s.day).length,left:s=>donatable(s).length},
  water:{targets:[1,3],tool:WATERING_CAN,progress:s=>Object.keys(s.garden.plots).filter(k=>wateredToday(s,k)).length,
    left:s=>Object.keys(s.garden.plots).filter(k=>!wateredToday(s,k)).length},
  buy:{targets:[1],progress:s=>keys(s,"bought:").length,
    left:s=>shopStock(s.day,extraShelves(s)).some(p=>p.price<=s.nuggets&&!s.daily[`bought:${p.id}`]&&!(p.recipe&&s.recipes.includes(p.id.replace("recipe-",""))))?1:0},
  sell:{targets:[1,2],progress:s=>s.daily.sold??0,
    left:(s,f)=>s.pockets.filter(p=>sellPrice(s.day,p.item)>0).length+Object.keys(f.pickups).filter(item=>sellPrice(s.day,item)>0&&!countItem(s,item)).length},
  // The day's letter is delivered as soon as the village opens; reading it is always possible once.
  mail:{targets:[1],progress:s=>s.mail.some(m=>m.day===s.day&&m.read)?1:0,left:s=>s.mail.some(m=>m.day===s.day&&m.read)?0:1},
};
const isGoal=(id:unknown):id is GoalId=>GOAL_IDS.includes(id as GoalId);

/** Progress on a goal of today, between 0 and its target. A goal reached stays reached, whatever comes next. */
export function goalProgress(s:VillageState,goal:Goal):number{
  if(goal.done)return goal.target;
  return Math.max(0,Math.min(goal.target,GOALS[goal.id].progress(s)-goal.from));
}
/** The goals of today, or none while the first day is being guided or before they are drawn. */
export const todaysGoals=(s:Pick<VillageState,"day"|"stickers">):readonly Goal[]=>s.stickers?.day===s.day?s.stickers.goals:[];
/** The first day has its own guide: the gommettes start once it is over. */
export const stickersOpen=(s:Pick<VillageState,"journey">):boolean=>!s.journey||s.journey.step==="done";

/**
 * Draws the day's goals, once: different deeds, each with a target the island, the hour and the pockets allow now,
 * and all five together: two goals never count on the same use of a tool.
 * The order is the day's, so two villages alike get the same goals. Fewer than five when fewer are possible.
 */
export function drawGoals(s:VillageState,facts:StickerFacts):boolean{
  if(!stickersOpen(s)||s.stickers?.day===s.day)return false;
  const goals:Goal[]=[],uses:Record<string,number>={};
  for(const id of [...GOAL_IDS].sort((a,b)=>hash(`${s.day}:goal:${a}`)-hash(`${s.day}:goal:${b}`))){
    const {tool}=GOALS[id];let left=GOALS[id].left(s,facts);
    if(tool){uses[tool]??=usesLeft(s,tool);left=Math.min(left,uses[tool]!);}
    const targets=GOALS[id].targets.filter(n=>n<=left);
    if(!targets.length)continue;
    const target=targets[hash(`${s.day}:target:${id}`)%targets.length]!;
    if(tool)uses[tool]!-=target;
    goals.push({id,target,from:GOALS[id].progress(s),done:false});
    if(goals.length===GOALS_A_DAY)break;
  }
  s.stickers={...(s.stickers??initialStickers()),day:s.day,goals};return true;
}

/** Lifetime milestones: each counts something the save never takes back. */
const MILESTONES:Readonly<Record<string,{tiers:readonly number[];count:(s:VillageState)=>number}>>={
  species:{tiers:[5,20,50,90],count:s=>Object.keys(s.collection).filter(id=>critter(id)).length},
  museum:{tiers:[1,10,30,60,91],count:s=>Object.keys(s.museum.donated).length},
  friends:{tiers:[1,3,6,10],count:s=>VILLAGERS.filter(v=>s.friendship[v.id]===5).length},
  tools:{tiers:[1,10,25,50],count:s=>sum(s.tools.broken)},
  stickers:{tiers:[10,50,150,400],count:s=>s.stickers?.earned??0},
};
export const MILESTONE_IDS:readonly string[]=Object.keys(MILESTONES);
/** Where a milestone stands: how many tiers are paid, the count, and the next tier or null once all are. */
export function milestone(s:VillageState,id:string):{paid:number;count:number;next:number|null}{
  const m=MILESTONES[id]!,paid=s.stickers?.milestones[id]??0;
  return {paid,count:m.count(s),next:m.tiers[paid]??null};
}

export type StickerNews={goals:GoalId[];fullDay:boolean;tiers:{id:string;tier:number}[];pay:number};
/** Pays what has been reached since the last call: goals, the full day, then tiers. Calling it again pays nothing. */
export function settleStickers(s:VillageState):StickerNews{
  const news:StickerNews={goals:[],fullDay:false,tiers:[],pay:0},st=s.stickers;
  if(!st||!stickersOpen(s))return news;
  const pay=(n:number)=>{news.pay+=n;st.balance=Math.min(MAX,st.balance+n);st.earned=Math.min(MAX,st.earned+n);};
  if(st.day===s.day){
    for(const goal of st.goals)if(!goal.done&&goalProgress(s,goal)>=goal.target){goal.done=true;news.goals.push(goal.id);pay(GOAL_PAY);}
    if(news.goals.length&&st.goals.length===GOALS_A_DAY&&st.goals.every(g=>g.done)){news.fullDay=true;pay(FULL_DAY_PAY);}
  }
  // The gommettes earned here may reach a tier of their own: `stickers` comes last and its tiers are far apart.
  for(const [id,m] of Object.entries(MILESTONES))for(let paid=st.milestones[id]??0;paid<m.tiers.length&&m.count(s)>=m.tiers[paid]!;paid++){
    st.milestones[id]=paid+1;news.tiers.push({id,tier:m.tiers[paid]!});pay(TIER_PAY);
  }
  return news;
}

/** The reward counter: furniture of the catalogue for gommettes, dearest pieces of the bakery first to be worth it. */
export const STICKER_SHOP:readonly Readonly<{item:typeof DECOR_IDS[number];price:number}>[]=[
  {item:"jar",price:12},{item:"rug",price:18},{item:"garland",price:24},{item:"arch",price:36},{item:"fountain",price:54},{item:"hut",price:66},{item:"bear",price:78},
];
/** All or nothing: full pockets or too few gommettes change nothing. */
export function buyWithStickers(s:VillageState,item:string):boolean{
  const offer=STICKER_SHOP.find(o=>o.item===item),st=s.stickers;
  if(!offer||!st||st.balance<offer.price)return false;
  const bag=putItem(s.pockets,item);if(!bag)return false;
  s.pockets=bag;st.balance-=offer.price;s.collection[item]??=s.day;return true;
}

const validDay=(d:unknown):d is string=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d));
const integer=(n:unknown,max:number,min=0):n is number=>Number.isSafeInteger(n)&&(n as number)>=min&&(n as number)<=max;
export function validateStickers(raw:unknown):StickersState|undefined{
  if(raw===undefined)return undefined;
  const st=raw as StickersState;
  if(!st||typeof st!=="object"||st.version!==1||(st.day!==""&&!validDay(st.day))||!integer(st.balance,MAX)||!integer(st.earned,MAX)||st.balance>st.earned||
    !Array.isArray(st.goals)||st.goals.length>GOALS_A_DAY||new Set(st.goals.map(g=>g?.id)).size!==st.goals.length||
    !st.goals.every(g=>g&&isGoal(g.id)&&integer(g.target,1000,1)&&integer(g.from,9999999)&&typeof g.done==="boolean")||
    !st.milestones||typeof st.milestones!=="object"||Array.isArray(st.milestones)||
    !Object.entries(st.milestones).every(([id,n])=>MILESTONES[id]&&integer(n,MILESTONES[id]!.tiers.length)))throw Error("Gommettes invalides.");
  return structuredClone({version:1,day:st.day,goals:st.goals.map(({id,target,from,done})=>({id,target,from,done})),balance:st.balance,earned:st.earned,milestones:st.milestones});
}
