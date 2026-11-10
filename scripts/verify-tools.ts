// Plan 019, phase 3, lot 9: tools wear out. What counts as a use, when a tool breaks, what the save keeps.
import {TOOLS,durability,initialTools,toolLeft,useTool,validateTools} from "#sim/tools.ts";
import {castLine,catchBug,digFossil,digTreasure,reelIn,shakeTree} from "#sim/activities.ts";
import {strikeRock} from "#sim/orchard.ts";
import {WATERING_CAN,plant,plantId,plotKey,uproot,water} from "#sim/garden.ts";
import {craft,RECIPES} from "#sim/catalogue.ts";
import {collect,countItem,ITEMS,takeItem} from "#sim/items.ts";
import {initialVillage,validateVillage,type VillageState} from "#sim/store.ts";
import {decodeSave,encodeSave,MODULE_VERSIONS} from "#save/envelope.ts";
let assertions=0;
function assert(value:unknown,message:string){assertions++;if(!value)throw new Error(message);}
const throws=(run:()=>unknown)=>{try{run();return false;}catch{return true;}};
const now=new Date(2026,9,22,10),fresh=(...tools:string[]):VillageState=>{const s=initialVillage(now);s.pockets=tools.map(item=>({item,quantity:1}));return s;};

// Four tools wear; nothing else does.
assert(TOOLS.map(t=>t.id).join()==="rod,net,shovel,watering-can"&&TOOLS.every(t=>Number.isInteger(t.durability)&&t.durability>=20),"the rod, the net, the shovel and the watering can wear");
assert(durability("rod")===30&&durability("shovel")===100&&durability("bench")===0&&durability("sugar")===0,"durability comes from the items table");
assert(TOOLS.every(t=>RECIPES[t.id]&&initialVillage(now).recipes.includes(t.id)),"every tool that breaks can be made again from the start");
assert(ITEMS.filter(i=>i.durability!==undefined).length===TOOLS.length,"only tools carry a durability");

// A use counts against the tool held; the last one breaks it, after the job is done.
const s=fresh("rod");
assert(toolLeft(s,"rod")===30&&toolLeft(s,"net")===0,"a new rod has thirty uses; no net, no uses");
for(let n=1;n<30;n++)assert(!useTool(s,"rod")&&toolLeft(s,"rod")===30-n,`use ${n} wears the rod`);
assert(useTool(s,"rod")&&!countItem(s,"rod")&&toolLeft(s,"rod")===0&&s.tools.broken.rod===1&&!("rod" in s.tools.wear),"the thirtieth use breaks it");
assert(!useTool(s,"rod")&&s.tools.broken.rod===1&&!useTool(s,"bench")&&!useTool(s,"sugar"),"no tool, nothing counted; furniture and finds never wear");
// A second tool of the kind starts new.
const two=fresh();two.pockets=[{item:"net",quantity:2}];for(let n=0;n<30;n++)useTool(two,"net");
assert(countItem(two,"net")===1&&toolLeft(two,"net")===30&&two.tools.broken.net===1,"the next net starts new");
// Made again at the workshop, it is new too.
s.pockets.push({item:"sugar",quantity:3},{item:"berlingot",quantity:2});
assert(craft(s,"rod")&&toolLeft(s,"rod")===30,"a rod made again is new");

// Wear belongs to the tool in use (relecture de Codex, lot 9). A worn rod put down or offered takes its wear away:
// the village's validation, which follows every change, forgets it, and a rod made afterwards is new.
const worn=fresh("rod");worn.pockets.push({item:"sugar",quantity:3},{item:"berlingot",quantity:2});
for(let n=0;n<29;n++)useTool(worn,"rod");
worn.pockets=takeItem(worn.pockets,"rod")!;
const settled=validateVillage(worn,now);
assert(!("rod" in settled.tools.wear)&&craft(settled,"rod")&&toolLeft(settled,"rod")===30,"a rod made after the worn one left is new");
// Picked up again from the ground, the same rod is as worn as it was; it does not come back new.
const ground=fresh("rod");for(let n=0;n<29;n++)useTool(ground,"rod");
const lying={id:"drop-1",item:"rod",x:0,z:0,wear:ground.tools.wear.rod!};ground.pockets=takeItem(ground.pockets,"rod")!;
const emptied=validateVillage(ground,now);
assert(collect(emptied,lying)&&toolLeft(emptied,"rod")===1&&validateVillage(emptied,now).tools.wear.rod===29,"a worn rod picked up again is still worn");
// Beside a newer one in use, the more worn of the two is the one in use: no use is gained by juggling.
const pair=fresh("rod");for(let n=0;n<4;n++)useTool(pair,"rod");
assert(collect(pair,{id:"drop-2",item:"rod",x:0,z:0,wear:20})&&countItem(pair,"rod")===2&&toolLeft(pair,"rod")===10,"two rods: the more worn is in use");
assert(collect(fresh(),{id:"drop-3",item:"sugar",x:0,z:0})&&collect(fresh("net"),{id:"drop-4",item:"rod",x:0,z:0}),"a find or a new tool carries no wear");
// A spare put down leaves the wear with the tool that stays.
const spare=fresh();spare.pockets=[{item:"net",quantity:2}];for(let n=0;n<7;n++)useTool(spare,"net");spare.pockets=takeItem(spare.pockets,"net")!;
assert(validateVillage(spare,now).tools.wear.net===7,"putting a spare down keeps the wear of the one in use");

// What counts: a catch, a netted bug, a fossil, the treasure, a strike on a rock, a plant dug up, a watering.
const fish=fresh("rod"),line=castLine(fish.day,0,0,{id:"shadow",catch:"berlingot-sardine"});
assert(reelIn(fish,line,line.bite+.1)&&toolLeft(fish,"rod")===29,"a catch wears the rod");
const missed=fresh("rod"),late=castLine(missed.day,0,0,{id:"shadow",catch:"berlingot-sardine"});
assert(!reelIn(missed,late,late.bite+5)&&toolLeft(missed,"rod")===30,"a missed bite does not");
const bug=fresh("net");assert(catchBug(bug,{id:"b1",catch:"sugar-ant"})&&toolLeft(bug,"net")===29&&!catchBug(bug,{id:"b1",catch:"sugar-ant"})&&toolLeft(bug,"net")===29,"a netted bug wears the net, once");
const dig=fresh("shovel");
assert(digFossil(dig,{id:"d1",catch:"amber-trilobite"})&&digTreasure(dig)&&strikeRock(dig,"gumdrop-1-1",false)&&strikeRock(dig,"gumdrop-2-2",true)&&toolLeft(dig,"shovel")===96,"a fossil, the treasure and two strikes wear the shovel four times");
const garden=fresh("shovel",WATERING_CAN,plantId("mint","red")),tile=plotKey(5,5);
assert(plant(garden,tile,plantId("mint","red"),true)&&toolLeft(garden,"shovel")===100&&toolLeft(garden,WATERING_CAN)===100,"planting uses no tool");
assert(water(garden,tile)&&toolLeft(garden,WATERING_CAN)===99&&!water(garden,tile)&&toolLeft(garden,WATERING_CAN)===99,"a watering wears the can, once a day");
assert(uproot(garden,tile)&&toolLeft(garden,"shovel")===99,"digging a plant up wears the shovel");
const hands=fresh();assert(shakeTree(hands,0)>0&&!Object.keys(hands.tools.wear).length,"shaking a tree uses no tool");
// The last use still brings its catch in, and full pockets cost no use.
const last=fresh("net");last.tools.wear.net=29;
assert(catchBug(last,{id:"b2",catch:"sugar-ant"})&&!countItem(last,"net")&&last.pockets.some(p=>p.item==="sugar-ant")&&last.tools.broken.net===1,"the net breaks on its last bug, which is caught");
const full=fresh();full.pockets=[{item:"net",quantity:1},...Array.from({length:19},(_,i)=>({item:`full-${i}`,quantity:10}))];
assert(!catchBug(full,{id:"b3",catch:"sugar-ant"})&&toolLeft(full,"net")===30,"full pockets: no catch, no wear");

// A month of steady play breaks tools at the pace of their durability, and each can always be made again.
const month=fresh("rod","net","shovel",WATERING_CAN);let made=0;
for(let d=0;d<30;d++)for(let n=0;n<10;n++)for(const tool of ["rod","net","shovel",WATERING_CAN]){
  if(!countItem(month,tool)){month.pockets.push(...Object.entries(RECIPES[tool]!).map(([item,quantity])=>({item,quantity})));assert(craft(month,tool),`${tool} is made again`);made++;}
  useTool(month,tool);
}
assert(month.tools.broken.rod===10&&month.tools.broken.net===10&&month.tools.broken.shovel===3&&month.tools.broken[WATERING_CAN]===3&&made===22,"three hundred uses break ten rods, ten nets, three shovels and three cans");

// The save: its own module, lossless; older saves start with new tools; a damaged one is rejected.
const text=encodeSave(dig,now),envelope=JSON.parse(text);
assert(envelope.modules.tools.version===MODULE_VERSIONS.tools&&!("tools" in envelope.modules.village.data),"the tools' wear is its own module");
assert(JSON.stringify(decodeSave(text,now).state.tools)===JSON.stringify(dig.tools)&&decodeSave(text,now).state.tools.wear.shovel===4,"wear survives a reload");
delete envelope.modules.tools;assert(JSON.stringify(decodeSave(JSON.stringify(envelope),now).state.tools)===JSON.stringify(initialTools()),"a save from before the wear has new tools");
assert(decodeSave(JSON.stringify({...envelope,modules:{...envelope.modules,tools:{version:2,data:{}}}}),now).protected,"a newer wear module is never overwritten");
assert(throws(()=>validateTools({version:1,wear:{rod:30},broken:{}}))&&throws(()=>validateTools({version:1,wear:{bench:1},broken:{}}))&&throws(()=>validateTools({version:1,wear:{rod:-1},broken:{}}))&&throws(()=>validateTools({version:1,wear:{},broken:{rod:1.5}}))&&throws(()=>validateTools({version:1,wear:[],broken:{}})),"a damaged wear module is rejected");
assert(throws(()=>validateVillage({...fresh(),tools:{version:1,wear:{rod:99},broken:{}}},now)),"the village refuses a damaged wear module");

console.log(`verify-tools: ${assertions} assertions passed`);
