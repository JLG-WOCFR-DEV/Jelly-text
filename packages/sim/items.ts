import {hash} from "./clock.ts";
import type {Pocket, VillageState} from "./store.ts";
import type {SceneDocument} from "../../src/app/types.ts";
import {sceneSolids} from "../../src/physics/scene-solids.ts";
import {sceneWaters} from "../../src/physics/scene-waters.ts";
import {heightOnSolid} from "../../src/physics/solids.ts";
import {TOWN, TOWN_SCALE as K} from "../../src/physics/town-layout.ts";

export const ITEMS = [
  ["sugar", "Cristal de sucre", "Un petit éclat de soleil à croquer.", "#fcdf9b"],
  ["berlingot", "Berlingot", "Une pyramide de sucre aux couleurs du village.", "#ef739a"],
  ["dragee", "Dragée", "Une coque douce qui cache son petit secret.", "#aecc9e"],
  ["feather", "Plume de réglisse", "Elle chatouille même les plus grognons.", "#74506c"],
  ["cotton", "Boule de barbe à papa", "Un nuage tombé d’un arbre."],
  ["marshmallow", "Guimauve", "Elle barbote dans la rivière rose."],
  ["soft-caramel", "Caramel mou", "Le courant l’a rendu tout rond."],
  ["lost-lollipop", "Sucette perdue", "La rivière rend parfois ses trésors."],
  ["licorice-boot", "Botte en réglisse", "Une prise rare, et délicieusement inutile."],
  ["firefly", "Luciole de sucre", "Une lumière à admirer, puis à libérer."],
  ["treasure", "Trésor praliné", "Un cœur doré sous la terre crème."],
  ["rod", "Canne à guimauves", "Pour les prises de la rivière rose."],
  ["net", "Filet à lucioles", "Il attrape les petites lumières du soir."],
  ["shovel", "Petite pelle", "Pour déterrer les secrets du village."],
  ["bench", "Banc en guimauve", "Une pause moelleuse près de la fontaine."],
  ["lamp", "Lampadaire sucette", "Un rond de sucre pour éclairer la nuit."],
  ["fence", "Clôture en réglisse", "Un petit trait de chocolat entre voisins."],
  ["flower", "Fleur bonbon", "Elle fleurit sans jamais faner."],
  ["parasol", "Parasol en gaufrette", "Un peu d’ombre à l’heure du goûter."],
  ["sign", "Panneau en chocolat", "Toutes les directions mènent au goûter."],
  ["jar", "Pot de dragées", "Les couleurs se serrent dans le bocal."],
  ["arch", "Arche en berlingot", "Une entrée qui donne le sourire."],
  ["fountain", "Fontaine en chocolat", "Un rond de douceur pour la place."],
  ["bridge", "Petit pont en biscuit", "Un souvenir des promenades sur la rivière."],
  ["stool", "Tabouret macaron", "Deux coques et une bonne place."],
  ["hut", "Cabane en pain d’épices", "Une toute petite maison qui sent bon."],
  ["bear", "Statue de nounours", "Un ami doré qui garde le village."],
  ["garland", "Guirlande", "Des bonbons pour les jours de fête."],
  ["rug", "Tapis de barbe à papa", "Un nuage pour les pieds."],
  ["photo", "Photo encadrée d’habitant", "Une amitié à garder près de soi."],
  ["biscuit-leaf", "Feuille de biscuit", "Ses nervures gardent un petit secret de praliné."],
  ["leafstamp", "Cachet de feuille", "Le souvenir de ton herbier de praliné. À exposer près du goûter."],
  ["frostlantern", "Lanterne givrée", "Une étoile de sucre autour d'une lumière chaude. Le souvenir de la promenade du givre."],
] as const;
export type ItemId = typeof ITEMS[number][0];
export const itemName = (id: string): string => ITEMS.find(item => item[0] === id)?.[1] ?? id;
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
export type Pickup = {id: string; item: ItemId; x: number; z: number};
/** Same scene solids/waters as floor-seating, including footprint clearance. */
export function dryPoint(doc: Readonly<SceneDocument>, x: number, z: number, radius=.015): boolean {
  if(Math.abs(x)>TOWN.base.hx*K-radius||Math.abs(z)>TOWN.base.hz*K-radius)return false;
  const waters=sceneWaters(doc),solids=sceneSolids(doc),base=TOWN.base.top*K;
  for(const dx of [-radius,0,radius])for(const dz of [-radius,0,radius]){
    const px=x+dx,pz=z+dz;
    if(waters.some(w=>w.kind==="reach"?px>=w.x0&&px<=w.x1&&pz>=w.z0&&pz<=w.z1:Math.hypot(px-w.x,pz-w.z)<=w.radius))return false;
    if(solids.some(s=>{const h=heightOnSolid(s,px,pz);return h!==null&&h>base+.012;}))return false;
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
export function collect(s: VillageState, pickup: Pickup): boolean {
  if(s.collected.includes(pickup.id))return false;
  const pockets=putItem(s.pockets,pickup.item);if(!pockets)return false;
  s.pockets=pockets;s.collected.push(pickup.id);s.collection[pickup.item]??=s.day;return true;
}
/** Daily tree flags reconstruct fallen cotton without storing any scene position. */
export function fallenCotton(day:string,doc:Readonly<SceneDocument>,daily:Readonly<Record<string,number>>):Pickup[]{
 const result:Pickup[]=[];
 TOWN.trees.forEach((tree,index)=>{if(!daily[`tree:${index}`])return;const count=1+hash(`${day}:tree:${index}`)%3;
  for(let n=0;n<count;n++)for(let attempt=0;attempt<64;attempt++){const angle=attempt*Math.PI/8,radius=.065+Math.floor(attempt/16)*.025+n*.012,x=tree[0]*K+Math.cos(angle)*radius,z=tree[1]*K+Math.sin(angle)*radius;if(dryPoint(doc,x,z)){result.push({id:`cotton-${index}-${n}`,item:"cotton",x,z});break;}}
 });return result;
}
