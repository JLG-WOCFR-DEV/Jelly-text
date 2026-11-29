import {isVillagerId,type VillagerId} from "./residents.ts";
import type {VillageState} from "./store.ts";

export type Memory={day:string;resident:VillagerId;author:string;kind:"gift"|"word"|"stamp"|"keepsake";value:string};
type Chapter={step:number;day:string};
export type Memories={version:1;events:Memory[];stories:Partial<Record<VillagerId,Chapter>>};
const stories:Partial<Record<VillagerId,readonly [string,string,string]>>={
  reglisse:["J’ai laissé une place libre sur le banc. Tu la gardes avec moi ?","Hier on a regardé la rivière. J’y ai trouvé le courage d’inviter Guimauve.","Guimauve s’est assise. Maintenant, sur notre banc, on se serre un peu."],
  praline:["Je voudrais courir jusqu’au phare sans regarder le chrono.","J’ai couru doucement. Tu sais ce que j’ai vu ? Les petites fleurs du chemin.","J’ai proposé une promenade à tout le monde. Cette fois, personne ne finit dernier."],
  guimauve:["J’aimerais préparer un goûter, mais ma pâte colle aux doigts.","J’ai gardé la pâte au frais. Tu sens la vanille dans la rue ?","Ça y est ! Les voisins ont tout mangé, même les biscuits de travers."],
  dragee:["Une feuille a laissé une étoile sur mon carnet. Tu m’aides à la retrouver ?","J’ai reconnu la nervure près du thé. Je vais en faire une empreinte.","J’ai offert l’empreinte à Pistache. Voilà mon premier souvenir de botaniste."],
  caramel:["Mon pot de sucre chante quand il pleut. Tends l’oreille.","J’ai posé deux autres pots dehors. L’un fait un petit do.","Notre première chanson a trois notes et sent le caramel chaud."],
  nougat:["Cette pièce est très chic. Pourtant il manque quelque chose.","J’ai déplacé le fauteuil vers la fenêtre. Maintenant on voit les voisins.","Je croyais qu’il fallait un grand lustre. Il fallait juste de la compagnie."],
};
export const hasStory=(id:VillagerId)=>!!stories[id];
const record=(s:VillageState):Memories=>s.memories??={version:1,events:[],stories:{}};
export function remember(s:VillageState,id:VillagerId,kind:Memory["kind"],value:string){
  const m=record(s);m.events.push({day:s.day,resident:id,author:kind==="keepsake"?id:s.arrival?.player??"Mon voisin",kind,value});m.events=m.events.slice(-160);
}
export function olderGift(s:VillageState,id:VillagerId){
  return s.memories?.events.findLast(e=>e.resident===id&&e.kind==="gift"&&Date.parse(s.day)-Date.parse(e.day)>=3*86400000);
}
export function tellChapter(s:VillageState,id:VillagerId){
  const lines=stories[id];if(!lines)return "";
  const m=record(s),old=m.stories[id];
  const step=old?Math.min(old.step+(s.day>old.day?1:0),lines.length-1):0;
  m.stories[id]={step,day:s.day};return lines[step]!;
}
export function validateMemories(raw:unknown):Memories|undefined{
  if(raw===undefined)return;
  const m=raw as Memories;
  const day=(d:unknown)=>typeof d==="string"&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d));
  if(!m||m.version!==1||!Array.isArray(m.events)||m.events.length>160||
     !m.events.every(e=>e&&isVillagerId(e.resident)&&day(e.day)&&["gift","word","stamp","keepsake"].includes(e.kind)&&typeof e.value==="string"&&e.value.length<=100&&typeof e.author==="string"&&e.author.length<=24)||
     !m.stories||typeof m.stories!=="object"||Array.isArray(m.stories)||!Object.entries(m.stories).every(([id,c])=>isVillagerId(id)&&c&&day(c.day)&&Number.isInteger(c.step)&&c.step>=0&&c.step<=2))throw Error("Souvenirs invalides.");
  return structuredClone(m);
}
