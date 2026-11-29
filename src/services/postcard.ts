import {initialVillage,validateVillage,type VillageState} from "#sim/store.ts";
import {VillageStore} from "#save/store.ts";
import type {Vec3} from "../app/types.ts";
type Framing = {player:Vec3; camera:Vec3; target:Vec3};
function validFraming(value:unknown):value is Framing {
  if(!value || typeof value!=="object")return false;
  return ["player","camera","target"].every(key=>{
    const v=(value as Record<string,unknown>)[key];
    return Array.isArray(v)&&v.length===3&&v.every(n=>typeof n==="number"&&Number.isFinite(n)&&Math.abs(n)<=12);
  });
}

const MAX_TEXT=180000,MAX_LINK=65000;
export async function postcardLink(state:VillageState,caption:string,framing?:Framing){
  const {day,arrival,world,home,address,progress,landscape,garden,orchard,summer}=state;
  // Only the decorated room travels. The cupboard, money, mail and social history are private.
  const card={version:1,framing:validFraming(framing)?framing:undefined,caption:caption.trim().slice(0,100),day,arrival,world,home:home&&{...home,cupboard:[]},address,progress,landscape,garden,orchard,summer};
  const json=JSON.stringify(card);if(json.length>MAX_TEXT)throw Error("Cette île dépasse la taille d’une carte.");
  const bytes=new Uint8Array(await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
  const encoded=btoa(Array.from(bytes,b=>String.fromCharCode(b)).join("")).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
  if(encoded.length>MAX_LINK)throw Error("Cette carte est trop grande pour être partagée par lien.");
  const url=new URL("./",location.href);url.hash="carte="+encoded;return url.href;
}
export async function readPostcard(hash:string){
  const packed=hash.slice("#carte=".length);
  if(!packed||packed.length>MAX_LINK||!/^[A-Za-z0-9_-]+$/.test(packed))throw Error("Lien de carte postale invalide.");
  const data=Uint8Array.from(atob(packed.replaceAll("-","+").replaceAll("_","/")),c=>c.charCodeAt(0));
  const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const chunks:Uint8Array<ArrayBuffer>[]=[];let count=0;
  try{for(;;){const r=await reader.read();if(r.done)break;
    count+=r.value.byteLength;if(count>MAX_TEXT*4){await reader.cancel();throw Error("Carte postale trop grande.");}
    chunks.push(new Uint8Array(r.value));
  }}finally{reader.releaseLock();}
  const raw=JSON.parse(await new Blob(chunks).text());
  if(raw?.version!==1||typeof raw.caption!=="string"||raw.caption.length>100||typeof raw.day!=="string")throw Error("Format de carte postale inconnu.");
  const now=new Date(raw.day+"T12:00:00");
  if(!Number.isFinite(now.getTime()))throw Error("Date de la carte invalide.");
  const {day,arrival,world,home,address,progress,landscape,garden,orchard,summer}=raw;
  const state=validateVillage({...initialVillage(now),day,arrival,world,home,address,progress,landscape,garden,orchard,summer},now);
  const store=VillageStore.postcard(state,now);
  return {store,framing:validFraming(raw.framing)?raw.framing:undefined,caption:raw.caption as string};
}
export function sharePostcard(state:VillageState,framing?:Framing){
  const dialog=document.createElement("dialog");dialog.className="biscuit-controls";dialog.setAttribute("aria-label","Carte postale");
  const label=document.createElement("label"),caption=document.createElement("input");
  label.textContent="Légende";caption.maxLength=100;label.append(caption);
  const generate=document.createElement("button"),close=document.createElement("button");
  generate.textContent="Créer le lien de visite";close.textContent="Fermer";close.onclick=()=>dialog.close();
  const link=document.createElement("textarea");link.readOnly=true;link.hidden=true;link.setAttribute("aria-label","Lien de visite à copier");
  const note=document.createElement("output");
  generate.onclick=async()=>{try{link.value=await postcardLink(state,caption.value,framing);link.hidden=false;link.select();note.textContent="Copie ce lien pour inviter quelqu’un à visiter ton île.";}catch(e){note.textContent=String(e);}};
  dialog.append(label,generate,link,note,close);document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
}
