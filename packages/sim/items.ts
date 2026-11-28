import {ITEM_DEFS} from "#content/index.ts";
import {hash} from "./clock.ts";
import {critter,unassessedFossil,UNASSESSED_NAME} from "./critters.ts";
import {plantName} from "./plants.ts";
import type {Pocket, VillageState} from "./store.ts";
import type {SceneDocument} from "../../src/app/types.ts";
import {sceneSolids} from "../../src/physics/scene-solids.ts";
import {sceneWaters} from "../../src/physics/scene-waters.ts";
import {heightOnSolid} from "../../src/physics/solids.ts";
import {TOWN, TOWN_SCALE as K} from "../../src/physics/town-layout.ts";

/** Every find, tool and piece of furniture, in Bonbonthèque order (`items.json`). */
export const ITEMS = ITEM_DEFS;
export type ItemId = string;
/** An item's name, or a critter's when one is in the pockets; a fossil keeps its secret until it is assessed. */
export const itemName = (id: string): string => ITEMS.find(item => item.id === id)?.name ?? critter(id)?.name ?? plantName(id) ?? (unassessedFossil(id) ? UNASSESSED_NAME : id);
export const countItem = (s: Pick<VillageState,"pockets">, id: string): number => s.pockets.filter(p => p.item === id).reduce((n,p) => n+p.quantity,0);
/** All or nothing: a full bag never destroys the pickup or the recipe ingredients. */
export function putItem(pockets: readonly Pocket[], item: string, quantity = 1, capacity=20): Pocket[] | null {
  if(!Number.isInteger(quantity)||quantity<1||quantity>200||!Number.isInteger(capacity)||capacity<1||capacity>200)return null;
  const next = structuredClone(pockets) as Pocket[]; let left=quantity;
  for(const p of next)if(p.item===item){const take=Math.min(10-p.quantity,left);p.quantity+=take;left-=take;}
  while(left&&next.length<capacity){const take=Math.min(10,left);next.push({item,quantity:take});left-=take;}
  return left ? null : next;
}
export function takeItem(pockets: readonly Pocket[], item: string, quantity=1): Pocket[] | null {
  if(!Number.isInteger(quantity)||quantity<1||pockets.filter(p=>p.item===item).reduce((n,p)=>n+p.quantity,0)<quantity)return null;
  let left=quantity;return pockets.map(p=>{const take=p.item===item?Math.min(p.quantity,left):0;left-=take;return {...p,quantity:p.quantity-take};}).filter(p=>p.quantity>0);
}
/** A find on the ground; `y`, its ground's height when that is not the town's (a plateau); `wear`, the uses a tool put down had already given. */
export type Pickup = {id: string; item: ItemId; x: number; z: number; y?: number; wear?: number};
/** Same scene solids/waters as floor-seating, including footprint clearance. */
export function dryPoint(doc: Readonly<SceneDocument>, x: number, z: number, radius=.015): boolean {
  const waters=sceneWaters(doc),solids=sceneSolids(doc),base=TOWN.base.top*K;
  for(const dx of [-radius,0,radius])for(const dz of [-radius,0,radius]){
    const px=x+dx,pz=z+dz;
    if(waters.some(w=>w.kind==="reach"?px>=w.x0&&px<=w.x1&&pz>=w.z0&&pz<=w.z1:Math.hypot(px-w.x,pz-w.z)<=w.radius))return false;
    let ground=false;
    for(const s of solids){const h=heightOnSolid(s,px,pz);if(h===null)continue;if(h>base+.012)return false;if(Math.abs(h-base)<.004)ground=true;}
    // Something must carry the find at the town's level: a bank of the town or the island's beach and meadows.
    if(!ground)return false;
  }
  return true;
}
export function dailyPickups(day: string, doc: Readonly<SceneDocument>): Pickup[] {
  const result: Pickup[]=[];
  for(let n=0;n<16;n++)for(let attempt=0;attempt<2000;attempt++){
    const seed=hash(`${day}:pickup:${n}:${attempt}`),x=(((seed&65535)/65535)*1.26-.63)*K,z=((seed>>>16)/65535*.86-.43)*K;
    if(!dryPoint(doc,x,z,.023)||result.some(p=>Math.hypot(p.x-x,p.z-z)<.07))continue;
    const nearRiver=TOWN.river.segments.some(r=>x/K>=r.x0-.075&&x/K<=r.x1+.075&&z/K>=r.z0-.075&&z/K<=r.z1+.075);
    const underTree=TOWN.trees.some(t=>Math.hypot(x/K-t[0],z/K-t[1])<.10);
    const item: ItemId=n===15&&hash(day)%3===0?"feather":underTree?"dragee":nearRiver?"berlingot":"sugar";
    result.push({id:`${day}:${n}`,item,x,z});break;
  }
  return result;
}
/** Objects the player put on the ground wait there, across reloads and days, until picked up again (plan 021). */
export const DROPPED_LIMIT = 200;
const DROP_ID = /^drop-\d{1,6}$/;
export const isDropped = (id: string): boolean => DROP_ID.test(id);
/**
 * Puts one `item` of the pockets on the ground at x, z. The last tool of a kind takes its wear with it.
 * The id is free both on the ground and among today's pickups, which the save remembers across reloads.
 */
export function dropItem(s: VillageState, item: string, x: number, z: number): Pickup | null {
  const dropped = s.dropped ?? [];
  if (dropped.length >= DROPPED_LIMIT || !Number.isFinite(x) || !Number.isFinite(z)) return null;
  const pockets = takeItem(s.pockets, item); if (!pockets) return null;
  const wear = countItem(s, item) === 1 ? s.tools.wear[item] : undefined;
  let n = 1; while (s.collected.includes(`drop-${n}`) || dropped.some(p => p.id === `drop-${n}`)) n++;
  const pickup: Pickup = {id: `drop-${n}`, item, x, z, ...(wear ? {wear} : {})};
  s.pockets = pockets; s.dropped = [...dropped, pickup]; return pickup;
}
export function validateDropped(raw: unknown): Pickup[] | undefined {
  if (raw === undefined) return undefined;
  const ok = (p: Pickup) => p && typeof p === "object" && DROP_ID.test(p.id) && typeof p.item === "string" && /^[a-z0-9:_-]{1,100}$/.test(p.item) &&
    [p.x, p.z].every(v => Number.isFinite(v) && Math.abs(v) < 100) && (p.wear === undefined || Number.isSafeInteger(p.wear) && p.wear > 0 && p.wear < (ITEMS.find(i => i.id === p.item)?.durability ?? 0));
  if (!Array.isArray(raw) || raw.length > DROPPED_LIMIT || !raw.every(ok) || new Set(raw.map(p => p.id)).size !== raw.length) throw new Error("Objets posés invalides.");
  return raw.map(({id, item, x, z, wear}) => ({id, item, x, z, ...(wear ? {wear} : {})}));
}
export function collect(s: VillageState, find: Pickup): boolean {
  // An object put down counts only while it lies there, and as the save has it: ids are reused once picked up,
  // so a stale reference never brings a second copy nor takes another object from the ground.
  const lying = s.dropped?.find(p => p.id === find.id), dropped = !!lying;
  if(lying?lying.item!==find.item:isDropped(find.id)||s.collected.includes(find.id))return false;
  const pickup = lying ?? find;
  const pockets=putItem(s.pockets,pickup.item);if(!pockets)return false;
  // What was put down leaves the ground for good; a day's find is remembered as picked up.
  if(dropped){s.dropped=s.dropped!.filter(p=>p.id!==pickup.id);if(!s.dropped.length)delete s.dropped;}else s.collected.push(pickup.id);
  s.pockets=pockets;if(!unassessedFossil(pickup.item))s.collection[pickup.item]??=s.day;
  // A worn tool picked up again is still worn; beside a tool already in use, the more worn of the two is the one in use.
  if(pickup.wear)s.tools.wear[pickup.item]=Math.max(s.tools.wear[pickup.item]??0,pickup.wear);
  return true;
}
/** Daily tree flags reconstruct fallen cotton without storing any scene position. */
export function fallenCotton(day:string,doc:Readonly<SceneDocument>,daily:Readonly<Record<string,number>>):Pickup[]{
 const result:Pickup[]=[];
 TOWN.trees.forEach((tree,index)=>{if(!daily[`tree:${index}`])return;const count=1+hash(`${day}:tree:${index}`)%3;
  for(let n=0;n<count;n++)for(let attempt=0;attempt<64;attempt++){const angle=attempt*Math.PI/8,radius=.065+Math.floor(attempt/16)*.025+n*.012,x=tree[0]*K+Math.cos(angle)*radius,z=tree[1]*K+Math.sin(angle)*radius;if(dryPoint(doc,x,z)){result.push({id:`cotton-${index}-${n}`,item:"cotton",x,z});break;}}
 });return result;
}
