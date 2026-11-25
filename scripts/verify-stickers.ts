// Plan 020, D3: the gommettes. The rules one by one, then a year played by three players: every goal drawn is then
// really reached, the five of a day together, through the game's own rules and within the hours the draw promised.
import {decodeSave,encodeSave} from "#save/envelope.ts";
import {memoryBackend,VillageStore} from "#save/store.ts";
import {castLine,catchBug,caughtBug,caughtShadow,digFossil,digTreasure,dugFossil,reelIn,shakeTree} from "#sim/activities.ts";
import {RECIPES,craft,isDecorItem} from "#sim/catalogue.ts";
import {buy,sell,sellPrice,shopStock} from "#sim/economy.ts";
import {plant,plantId,tendGarden,uproot,water,wateredToday} from "#sim/garden.ts";
import {collect,countItem,dailyPickups,dryPoint,putItem,type Pickup} from "#sim/items.ts";
import {initialJourney} from "#sim/journey.ts";
import {acceptRequest,dailyMail,dailyRequests,offer,talk} from "#sim/lines.ts";
import {assessFossils,donatable,donate} from "#sim/museum.ts";
import {ROCK_HITS,bearsFruit,goldenRock,rockHits,shakeFruitTree,strikeRock} from "#sim/orchard.ts";
import {outsideResidents} from "#sim/schedule.ts";
import {GOAL_IDS,GOAL_PAY,FULL_DAY_PAY,GOALS_A_DAY,MILESTONE_IDS,STICKER_SHOP,TIER_PAY,buyWithStickers,drawGoals,goalProgress,initialStickers,milestone,settleStickers,todaysGoals,type Goal,type GoalId,type StickerFacts} from "#sim/stickers.ts";
import {initialVillage,validateVillage,type VillageState} from "#sim/store.ts";
import {TOOLS} from "#sim/tools.ts";
import {islandBugs} from "#world/bugs.ts";
import {beachShells,fossilDigs} from "#world/finds.ts";
import {gardenTiles} from "#world/garden.ts";
import {habitats} from "#world/habitats.ts";
import {fruitTrees,islandRocks} from "#world/harvest.ts";
import {townIsland} from "#world/island.ts";
import {fishShadows} from "#world/shadows.ts";
import {promisedHours,stickerFacts} from "#world/stickers.ts";
import {createVillageDocument} from "../src/app/scene.ts";
import {TOWN} from "../src/physics/town-layout.ts";

let assertions=0;
function assert(value:unknown,message:string):asserts value{assertions++;if(!value)throw new Error(message);}
const throws=(run:()=>unknown)=>{try{run();return false;}catch{return true;}};
const island=townIsland(),map=habitats(island),doc=createVillageDocument(),rocks=islandRocks(island),now=new Date(2026,3,14,10);
const dayOf=(date:Date)=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
const turn=(s:VillageState,day:string)=>{s.day=day;s.collected=[];s.daily={};s.requests={};};
const none:StickerFacts={pickups:{},shadows:0,bugs:0,digs:0,strikes:0,cottonTrees:0,fruitTrees:0,treasure:false,residents:[]};
let found:{day:string;all:Pickup[]}={day:"",all:[]};
const ground=(s:VillageState):Pickup[]=>{if(found.day!==s.day)found={day:s.day,all:[...dailyPickups(s.day,doc),...beachShells(map,s.day).filter(p=>dryPoint(doc,p.x,p.z))]};return found.all.filter(p=>!s.collected.includes(p.id));};
const kit=(s:VillageState)=>{for(const t of TOOLS)if(!countItem(s,t.id))s.pockets=putItem(s.pockets,t.id)!;return s;};

// The draw: once a day, the same for the same day, nothing during the guided first day.
{
  const a=kit(initialVillage(now)),b=kit(initialVillage(now)),facts=stickerFacts(a,ground(a),10);
  assert(todaysGoals(a).length===0&&drawGoals(a,facts)&&a.stickers!.goals.length===GOALS_A_DAY,"five goals on an ordinary day");
  assert(!drawGoals(a,facts),"drawn once a day");
  drawGoals(b,facts);assert(JSON.stringify(a.stickers)===JSON.stringify(b.stickers),"the same day draws the same goals");
  assert(new Set(a.stickers!.goals.map(g=>g.id)).size===GOALS_A_DAY,"five different deeds");
  const guided=kit(initialVillage(now));guided.journey=initialJourney();assert(!drawGoals(guided,facts)&&!guided.stickers,"none during the first day");
  guided.journey.step="done";assert(drawGoals(guided,facts),"they start once it is over");
  const before=JSON.stringify(a.stickers!.goals);turn(a,"2026-04-15");assert(!todaysGoals(a).length,"yesterday's goals are not today's");
  drawGoals(a,stickerFacts(a,ground(a),10));assert(JSON.stringify(a.stickers!.goals)!==before&&a.stickers!.day==="2026-04-15","another day, other goals");
}
// Nothing to do means nothing asked; the letter alone remains.
{
  const s=initialVillage(now);drawGoals(s,none);assert(s.stickers!.goals.map(g=>g.id).join()==="mail","with nothing to do only the letter is asked");
  dailyMail(s);assert(goalProgress(s,s.stickers!.goals[0]!)===0,"a letter delivered is not read");
  s.mail.forEach(m=>{m.read=true;});const news=settleStickers(s);
  assert(news.goals.join()==="mail"&&!news.fullDay&&news.pay===GOAL_PAY&&s.stickers!.balance===GOAL_PAY,"read, it pays one; one goal is not a full day");
  assert(settleStickers(s).pay===0,"paid once");
}
// Two goals never count on the same use of a tool: one shovel at its last two uses, on every day of a year.
for(let n=0;n<365;n++){
  const date=new Date(2026,0,1+n,10),s=initialVillage(date);s.pockets=[{item:"shovel",quantity:1}];s.tools.wear.shovel=98;
  drawGoals(s,{...none,digs:4,strikes:9,treasure:true});
  const uses=s.stickers!.goals.filter(g=>["dig","rock","treasure"].includes(g.id)).reduce((sum,g)=>sum+g.target,0);
  assert(uses<=2,`${s.day}: ${uses} uses asked of a shovel with two left`);
}
// What was done before the draw does not count, and a goal reached stays reached.
{
  const s=kit(initialVillage(now));for(const p of dailyPickups(s.day,doc).slice(0,4))collect(s,p);
  s.stickers={...initialStickers(),day:s.day,goals:[{id:"pickup",target:3,from:s.collected.length,done:false},{id:"water",target:1,from:0,done:false}]};
  assert(goalProgress(s,s.stickers.goals[0]!)===0,"the morning's finds were before the draw");
  s.collected.push("drop-1","drop-2","drop-3");assert(goalProgress(s,s.stickers.goals[0]!)===0,"picking up what one put down is no find");
  assert(!stickerFacts(s,[{id:"drop-4",item:"lamp",x:0,z:0}],10).pickups.lamp,"nor is it promised");
  const key=[...gardenTiles(island)][0]!;s.garden.plots[key]={plant:plantId("mint","red"),blooms:s.day};
  assert(water(s,key)&&settleStickers(s).goals.join()==="water","a watered plant settles its goal");
  uproot(s,key);assert(goalProgress(s,s.stickers.goals[1]!)===1&&settleStickers(s).pay===0,"dug up afterwards, the goal stays reached and pays nothing more");
}
// The promise holds for the next hour too, and what is already done today is no longer offered.
{
  assert(promisedHours(19.9).join()==="19,20"&&promisedHours(23).join()==="23,0"&&promisedHours(4.9).join()==="4","this hour and the next; the day ends at five");
  const s=initialVillage(now),evening=stickerFacts(s,[],19.9),home=outsideResidents(s.day,20);
  assert(outsideResidents(s.day,19).length>home.length&&evening.residents.every(id=>home.includes(id)),"at five to eight, nobody about to go home is promised");
  for(const hour of [9,14,23]){
    const kitted=kit(initialVillage(now)),facts=stickerFacts(kitted,[],hour);
    assert(facts.bugs===Math.min(islandBugs(map,kitted.day,hour).length,islandBugs(map,kitted.day,(hour+1)%24).length)&&facts.shadows>0,`${hour}h: the poorer of the two hours`);
    for(const h of [hour,(hour+1)%24]){for(const b of islandBugs(map,kitted.day,h))kitted.daily[`bug:${b.id}`]=1;for(const f of fishShadows(map,kitted.day,h))kitted.daily[`fish:${f.id}`]=1;}
    for(const d of fossilDigs(map,kitted.day))kitted.daily[`dig:${d.id}`]=1;for(const r of rocks)kitted.daily[`rock:${r.id}`]=ROCK_HITS;
    TOWN.trees.forEach((_,i)=>{kitted.daily[`tree:${i}`]=1;});for(const tree of fruitTrees(island))kitted.orchard.shaken[tree.id]=kitted.day;kitted.daily.treasure=1;
    const left=stickerFacts(kitted,ground(kitted),hour);
    assert([left.bugs,left.shadows,left.digs,left.strikes,left.cottonTrees,left.fruitTrees].every(n=>n===0)&&!left.treasure,`${hour}h: everything done, nothing left to promise`);
  }
}
// Milestones pay each tier once, an old village's all at once, and the counter is all or nothing.
{
  const s=initialVillage(now);s.stickers=initialStickers();s.friendship.praline=5;s.tools.broken={rod:12};
  const news=settleStickers(s);
  assert(news.tiers.map(t=>`${t.id}:${t.tier}`).join()==="friends:1,tools:1,tools:10"&&s.stickers.earned===3*TIER_PAY,"three tiers reached at once");
  assert(settleStickers(s).pay===0&&milestone(s,"tools").next===25&&milestone(s,"tools").count===12,"then the next one to reach");
  assert(MILESTONE_IDS.every(id=>milestone(s,id).next!==null),"no milestone is already exhausted");
  const cheap=STICKER_SHOP[0]!;s.stickers.balance=cheap.price-1;assert(!buyWithStickers(s,cheap.item)&&!countItem(s,cheap.item),"too few gommettes buy nothing");
  s.stickers.earned=99;s.stickers.balance=cheap.price;s.pockets=Array.from({length:20},(_,n)=>({item:n?"sugar":"berlingot",quantity:10}));
  assert(!buyWithStickers(s,cheap.item)&&s.stickers.balance===cheap.price,"full pockets keep their gommettes");
  s.pockets=[];assert(buyWithStickers(s,cheap.item)&&s.stickers.balance===0&&countItem(s,cheap.item)===1&&s.stickers.earned===99,"bought: the balance falls, the total earned does not");
  assert(!buyWithStickers(s,"photo"),"a souvenir is not for sale");
}
// The save: its own module, absent before the first draw, protected when newer, refused when damaged.
{
  const s=kit(initialVillage(now));assert(!JSON.parse(encodeSave(s,now)).modules.stickers,"no module before the first draw");
  drawGoals(s,stickerFacts(s,ground(s),10));settleStickers(s);
  const text=encodeSave(s,now),file=JSON.parse(text);
  assert(file.modules.stickers.version===1&&!("stickers" in file.modules.village.data),"gommettes are their own module");
  assert(JSON.stringify(decodeSave(text,now).state.stickers)===JSON.stringify(s.stickers),"and survive the file");
  file.modules.stickers.version=2;assert(decodeSave(JSON.stringify(file),now).protected,"a newer module protects the save");
  const bad=(edit:(st:NonNullable<VillageState["stickers"]>)=>void)=>throws(()=>{const c=structuredClone(s);edit(c.stickers!);validateVillage(c,now);});
  assert(bad(st=>{st.goals[0]!.id="dance" as GoalId;})&&bad(st=>{st.goals[0]!.target=0;})&&bad(st=>{st.goals.push(...st.goals);})&&bad(st=>{st.balance=5;st.earned=4;})&&bad(st=>{st.day="demain";})&&bad(st=>{st.milestones.fame=1;})&&bad(st=>{st.milestones.tools=9;}),"damaged gommettes are refused");
  const store=await VillageStore.open(memoryBackend(text),()=>now);assert(store.snapshot.stickers?.day===s.day,"the store opens it");
  store.importText(encodeSave(initialVillage(now),now));assert(!store.snapshot.stickers,"an imported village without gommettes brings none along");
  await store.dispose();
}

// A year. `play` reaches one goal through the rules; it may sell what the pockets hold too much of, as a player would.
const requested=(s:VillageState)=>dailyRequests(s.day).map(r=>r.item);
function room(s:VillageState){
  for(let n=s.pockets.length-1;n>=0&&s.pockets.length>=19;n--){const {item}=s.pockets[n]!;if(sellPrice(s.day,item)>0&&!(requested(s).includes(item)&&s.pockets.findIndex(p=>p.item===item)===n)&&!donatable(s).includes(item))sell(s,n);}
  // Fossils go to their keeper, furniture to the island.
  if(s.pockets.length>=19){assessFossils(s);for(const item of donatable(s))donate(s,item);}
  for(let n=s.pockets.length-1;n>=0&&s.pockets.length>=19;n--){const {item}=s.pockets[n]!;if(sellPrice(s.day,item)>0&&!(requested(s).includes(item)&&s.pockets.findIndex(p=>p.item===item)===n))sell(s,n);}
  for(let n=s.pockets.length-1;n>=0&&s.pockets.length>=19;n--)if(isDecorItem(s.pockets[n]!.item))s.pockets.splice(n,1);
}
function play(s:VillageState,goal:Goal,hours:readonly number[]){
  const more=()=>goalProgress(s,goal)<goal.target;
  const each=<T>(list:readonly T[],act:(item:T)=>unknown)=>{for(const item of list){if(!more())return;room(s);act(item);}};
  switch(goal.id){
    case "pickup":each(ground(s),p=>collect(s,p));break;
    case "fish":for(const h of hours)each(fishShadows(map,s.day,h).filter(f=>!caughtShadow(s,f.id)),f=>{const n=s.daily.fishing??0,line=castLine(s.day,n,0,f);s.daily.fishing=n+1;reelIn(s,line,line.bite+.1);});break;
    case "bug":for(const h of hours)each(islandBugs(map,s.day,h).filter(b=>!caughtBug(s,b.id)),b=>catchBug(s,b));break;
    case "dig":each(fossilDigs(map,s.day).filter(d=>!dugFossil(s,d.id)),d=>digFossil(s,d));break;
    case "rock":{const golden=goldenRock(s.day,rocks.length);rocks.forEach((r,n)=>{while(more()&&rockHits(s,r.id)<ROCK_HITS){room(s);if(!strikeRock(s,r.id,n===golden))break;}});break;}
    case "shake":each(TOWN.trees.map((_,i)=>i),i=>shakeTree(s,i));break;
    case "fruit":each(fruitTrees(island).filter(t=>bearsFruit(s,t.id)),t=>shakeFruitTree(s,t.id));break;
    case "treasure":room(s);digTreasure(s);break;
    case "talk":each(outsideResidents(s.day,hours.at(-1)!),id=>talk(s,id));break;
    case "request":each(dailyRequests(s.day),r=>{
      for(const p of ground(s).filter(p=>p.item===r.item))if(countItem(s,r.item)<r.quantity){room(s);collect(s,p);}
      if(!outsideResidents(s.day,hours.at(-1)!).includes(r.resident))return;acceptRequest(s,r.resident);offer(s,r.resident,r.item);});break;
    case "donate":each(donatable(s),item=>donate(s,item));break;
    case "water":each(Object.keys(s.garden.plots).filter(k=>!wateredToday(s,k)),k=>water(s,k));break;
    case "buy":each(shopStock(s.day),p=>buy(s,p.id));break;
    case "sell":while(more()){
      let slot=s.pockets.findIndex(p=>sellPrice(s.day,p.item)>0);
      if(slot<0){const p=ground(s).find(p=>sellPrice(s.day,p.item)>0);if(!p)break;room(s);collect(s,p);slot=s.pockets.findIndex(p=>sellPrice(s.day,p.item)>0);}
      sell(s,slot);}break;
    case "mail":dailyMail(s);s.mail.forEach(m=>{m.read=true;});break;
  }
}
// Gifts first, then what asks for finds, the counter last: the order a player reading the five would take.
const ORDER:readonly GoalId[]=["donate","water","talk","mail","buy","request","dig","treasure","rock","fish","bug","shake","fruit","pickup","sell"];
assert(ORDER.length===GOAL_IDS.length&&GOAL_IDS.every(id=>ORDER.includes(id)),"the test plays every kind of goal");
const drawn:Record<string,number>={},sizes:Record<number,number>={};
function playDay(s:VillageState,hour:number,who:string){
  const facts=stickerFacts(s,ground(s),hour);assert(drawGoals(s,facts),`${who} ${s.day} ${hour}h: drawn`);
  const goals=s.stickers!.goals,hours=promisedHours(hour);sizes[goals.length]=(sizes[goals.length]??0)+1;
  // The draw promises the poorer of its two hours: the goals must hold when played in the second alone.
  for(const id of ORDER){const goal=goals.find(g=>g.id===id);if(!goal)continue;drawn[id]=(drawn[id]??0)+1;play(s,goal,hours.slice(-1));assert(goalProgress(s,goal)>=goal.target,`${who} ${s.day} ${hour}h: ${goal.id} ${goalProgress(s,goal)}/${goal.target} [${goals.map(g=>g.id+g.target)}]`);}
  const news=settleStickers(s);const due=goals.length*GOAL_PAY+(goals.length===GOALS_A_DAY?FULL_DAY_PAY:0)+news.tiers.length*TIER_PAY;
  assert(goals.every(g=>g.done)&&news.fullDay===(goals.length===GOALS_A_DAY)&&news.pay===due,`${who} ${s.day} ${hour}h: all paid (${news.pay}/${due})`);
  assert(settleStickers(s).pay===0,`${who} ${s.day}: paid once`);
  return news;
}
const HOURS=[5,9,11,14,17,19,20,22,23,0,3,4];
// One village all year, at every hour in turn, tools worn out and made again, a garden growing.
const year=initialVillage(new Date(2026,0,1,10));let shopped=0,paid=0;
for(let n=0;n<365;n++){
  const date=new Date(2026,0,1+n,12);turn(year,dayOf(date));
  for(const tool of ["rod","net","shovel","watering-can"])if(!countItem(year,tool)&&RECIPES[tool]&&Object.entries(RECIPES[tool]!).every(([item,q])=>countItem(year,item)>=q))craft(year,tool);
  if(n%30===3&&Object.keys(year.garden.plots).length<40){const key=[...gardenTiles(island)].find(k=>!year.garden.plots[k])!;room(year);year.pockets=putItem(year.pockets,"plant:mint:red")!;plant(year,key,"plant:mint:red",true);}
  tendGarden(year,k=>gardenTiles(island).has(k),()=>false);
  paid+=playDay(year,HOURS[n%HOURS.length]!,"année").pay;
  for(const p of ground(year).slice(0,6)){room(year);collect(year,p);}
  // Fossils are assessed on the way; their donation is left for a goal to ask, or for the day the pockets are full.
  assessFossils(year);
  for(const offer of [...STICKER_SHOP].reverse())if(year.stickers!.balance>=offer.price){room(year);if(buyWithStickers(year,offer.item))shopped++;}
  if(n%15===0)assert(JSON.stringify(validateVillage(structuredClone(year),date).stickers)===JSON.stringify(year.stickers),`${year.day}: a valid village`);
}
assert(year.stickers!.earned===paid&&shopped>=10,`the year's gommettes are what was paid (${paid}), and they buy (${shopped})`);
// A village opened for the first time, bare or with the four tools, one day in three all year, at every hour.
let least=GOALS_A_DAY;
for(let n=0;n<365;n+=3){
  const date=new Date(2026,0,1+n,12),hour=(n/3)%24;
  for(const equipped of [false,true]){const s=initialVillage(date);if(equipped)kit(s);playDay(s,hour,equipped?"équipé":"nouveau");least=Math.min(least,s.stickers!.goals.length);}
}
assert(GOAL_IDS.every(id=>(drawn[id]??0)>0),`every kind of goal is drawn in the year (${JSON.stringify(drawn)})`);
console.log(JSON.stringify({drawn,sizes,least,earned:year.stickers!.earned,shopped,milestones:year.stickers!.milestones}));
console.log(`verify-stickers: ${assertions} assertions passed`);
