// Plan 021: objects put on the ground stay there, across reloads and days, until picked up again.
import {decodeSave,encodeSave} from "#save/envelope.ts";
import {memoryBackend,VillageStore} from "#save/store.ts";
import {DROPPED_LIMIT,collect,countItem,dropItem} from "#sim/items.ts";
import {initialVillage,validateVillage,type VillageState} from "#sim/store.ts";

let assertions=0;
function assert(value:unknown,message:string):asserts value{assertions++;if(!value)throw new Error(message);}
const throws=(run:()=>unknown)=>{try{run();return false;}catch{return true;}};
const now=new Date(2026,9,22,10),tomorrow=new Date(2026,9,23,10);

{
  const s=initialVillage(now);s.pockets=[{item:"lamp",quantity:2},{item:"shovel",quantity:1}];s.tools.wear.shovel=40;
  const a=dropItem(s,"lamp",.1,.2)!,b=dropItem(s,"lamp",.3,.2)!;
  assert(a.id==="drop-1"&&b.id==="drop-2"&&!countItem(s,"lamp")&&s.dropped!.length===2,"two lamps on the ground, each its own id");
  assert(!dropItem(s,"lamp",0,0),"nothing left to put down");
  const shovel=dropItem(s,"shovel",0,0)!;const settled=validateVillage(s,now);
  assert(shovel.wear===40&&!settled.tools.wear.shovel,"the last shovel takes its wear to the ground");
  assert(collect(settled,shovel)&&settled.tools.wear.shovel===40,"and finds it again when picked up");
  assert(collect(settled,a)&&countItem(settled,"lamp")===1&&!settled.collected.includes(a.id)&&settled.dropped!.map(p=>p.id).join()==="drop-2","picked up, it leaves the ground for good");
  assert(!collect(settled,a),"once");
  settled.pockets=Array.from({length:20},()=>({item:"sugar",quantity:10}));
  assert(!collect(settled,b)&&settled.dropped!.length===1,"full pockets leave it on the ground");
}
// Ids: free on the ground and among today's pickups, which the save remembers across reloads.
{
  const s=initialVillage(now);s.pockets=[{item:"lamp",quantity:3}];s.collected=["drop-1","drop-3"];
  const ids=[dropItem(s,"lamp",0,0)!.id,dropItem(s,"lamp",0,0)!.id];
  assert(ids.join()==="drop-2,drop-4","no id already picked up today");
}
// The save: a module of its own, only when something lies on the ground; reloads, days, import, damage.
{
  const s=initialVillage(now);s.pockets=[{item:"lamp",quantity:2}];
  assert(!JSON.parse(encodeSave(s,now)).modules.ground,"no module with nothing on the ground");
  dropItem(s,"lamp",.1,.2);dropItem(s,"lamp",.3,.4);
  const text=encodeSave(s,now),file=JSON.parse(text);
  assert(file.modules.ground.version===1&&!("dropped" in file.modules.village.data),"objects on the ground are their own module");
  const store=await VillageStore.open(memoryBackend(text),()=>tomorrow);
  const next=store.snapshot;assert(next.day==="2026-10-23"&&next.dropped?.length===2&&next.collected.length===0,"a new day keeps them on the ground");
  store.change(state=>{collect(state,state.dropped![0]!);});
  assert(store.snapshot.dropped!.length===1&&countItem(store.snapshot,"lamp")===1,"picked up the next day");
  store.change(state=>{collect(state,state.dropped![0]!);});
  assert(!store.snapshot.dropped&&!JSON.parse(store.exportText()).modules.ground,"the last one picked up, the module goes");
  store.change(state=>{dropItem(state,"lamp",0,0);});
  store.importText(encodeSave(initialVillage(now),now));assert(!store.snapshot.dropped,"an imported village brings its own ground, not this one's");
  await store.dispose();
  file.modules.ground.version=2;assert(decodeSave(JSON.stringify(file),now).protected,"a newer module protects the save");
  const bad=(edit:(d:NonNullable<VillageState["dropped"]>)=>void)=>throws(()=>{const c=structuredClone(s);edit(c.dropped!);validateVillage(c,now);});
  assert(bad(d=>{d[0]!.id="lamp";})&&bad(d=>{d[1]!.id=d[0]!.id;})&&bad(d=>{d[0]!.x=Infinity;})&&bad(d=>{d[0]!.item="Lampe !";})&&bad(d=>{d[0]!.wear=-1;}),"damaged ground is refused");
  const old=decodeSave(encodeSave(initialVillage(now),now),now).state;assert(!old.dropped,"a save from before opens with nothing on the ground");
}
// Ids come back once an object is picked up: an old reference takes nothing else, and brings nothing twice.
{
  const s=initialVillage(now);s.pockets=[{item:"lamp",quantity:1},{item:"shovel",quantity:1}];
  const lamp=dropItem(s,"lamp",0,0)!;assert(collect(s,lamp),"the lamp picked up");
  const shovel=dropItem(s,"shovel",0,0)!;assert(shovel.id===lamp.id,"its id is free again");
  assert(!collect(s,lamp)&&countItem(s,"lamp")===1&&s.dropped?.[0]?.item==="shovel","the old lamp reference neither brings a lamp nor takes the shovel");
  assert(collect(s,{...shovel,wear:99})&&!s.tools.wear.shovel,"the ground's own record decides, not the caller's");
}
// A tool's wear on the ground stays below its durability: otherwise it could never be picked up.
{
  const s=initialVillage(now);s.pockets=[{item:"lamp",quantity:1}];dropItem(s,"lamp",0,0);
  const worn=(item:string,wear:number)=>throws(()=>validateVillage({...structuredClone(s),dropped:[{id:"drop-1",item,x:0,z:0,wear}]},now));
  assert(worn("shovel",100)&&worn("rod",30)&&worn("lamp",1)&&!worn("shovel",99)&&!worn("rod",29),"wear only on tools, below their durability");
}
// A limit, so the save stays small.
{
  const s=initialVillage(now);
  for(let n=0;n<DROPPED_LIMIT;n++){s.pockets=[{item:"sugar",quantity:1}];assert(dropItem(s,"sugar",n/1000,0),`object ${n+1} put down`);}
  s.pockets=[{item:"sugar",quantity:1}];assert(!dropItem(s,"sugar",0,0)&&countItem(s,"sugar")===1,`beyond ${DROPPED_LIMIT}, it stays in the pockets`);
  assert(validateVillage(s,now).dropped!.length===DROPPED_LIMIT,"and the save is valid");
}
console.log(`verify-dropped: ${assertions} assertions passed`);
