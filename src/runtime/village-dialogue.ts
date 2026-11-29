import {inviteCamper} from "#sim/visitors.ts";
import type {LineContext} from "#sim/lines.ts";
import {olderGift,tellChapter,hasStory} from "#sim/memories.ts";
import type {VillageStore} from "#save/store.ts";
import type {VillageState} from "#sim/store.ts";
import {countItem,itemName} from "#sim/items.ts";
import {pralineWalkAvailable,herbariumHint} from "#sim/herbarium.ts";
import {frostWalkAvailable,frostHint} from "#sim/frost.ts";
import {VILLAGERS,type Resident,type VillagerId} from "#sim/residents.ts";
import {nextLine,talk,acceptRequest,offer,dailyRequests} from "#sim/lines.ts";
import {mountVillage,type VillageChoice} from "../ui/village.ts";
import {islandNote} from "../ui/island-note.ts";
type DialoguePorts={
  store:VillageStore;state:()=>VillageState;context:(state:VillageState)=>LineContext;
  panel:()=>ReturnType<typeof mountVillage>|null;announce:(line:string)=>void;
  pair:(id:VillagerId)=>VillagerId|undefined;
  signature:(id:VillagerId)=>void;noteReader:()=>VillagerId|undefined;
  showConversation:(resident:Resident,title:string,text:string,choices:VillageChoice[],progress?:string)=>void;
};
export function villageDialogue(p:DialoguePorts){
  const {store,showConversation}=p;
  const speak=(id:VillagerId,text?:string)=>{
    const resident=VILLAGERS.find(v=>v.id===id)!;
    if(!text)store.change(s=>{text=nextLine(s,id,p.context(s));});
    const s=p.state(),request=dailyRequests(s.day).find(r=>r.resident===id);
    const choices:VillageChoice[]=[{label:"Discuter",run:()=>{store.change(s=>talk(s,id));speak(id);}}, {label:"Offrir…",run:()=>p.panel()?.show(`Offrir à ${resident.name}`,"Choisis une trouvaille dans tes poches.",p.state().pockets.map(stack=>({label:`${itemName(stack.item)} · ${stack.quantity}`,run:()=>{let result={ok:false,request:false};store.change(s=>{result=offer(s,id,stack.item);});const line=result.ok?result.request?"Merci, tu as tout trouvé ! Voici des pépites et une recette.":"Merci pour cette petite attention !":"Il en manque encore un peu pour ma demande.";p.announce(line);speak(id,line);}})))}];
    choices.push({label:"Mot en gelée et cachet",run:()=>p.signature(id)});
    const partner=p.pair(id);
    if(partner){
      const other=VILLAGERS.find(r=>r.id===partner)!;
      choices.push({label:"Écouter "+resident.name+" et "+other.name,run:()=>{
        const wet=p.context(s).wet;
        showConversation(resident,resident.name+" et "+other.name,wet?"Tu as vu les ronds dans la rivière ?":"Tu sens cette odeur de sucre près de la place ?",[
          {label:"Écouter la réponse",run:()=>showConversation(other,other.name,wet?"Oui. Chaque goutte a sa propre cadence.":"Je crois que le goûter commence. Tu viens avec moi ?",[{label:"Les laisser discuter",run:()=>{p.panel()?.close();}}])},
        ]);
      }});
    }
    if(!s.visitors?.camp)choices.push({label:"Inviter au camping",run:()=>{
      store.change(s=>{inviteCamper(s,id);});speak(id,"Je monte ma tente dans la prairie à l’ouest du bourg. Passe me voir !");
    }});
    const signed=s.memories?.events.findLast(e=>e.kind==="keepsake"&&e.resident===id);
    if(signed)choices.push({label:"La photo signée",run:()=>speak(id,`Je t’ai signé ma photo le ${signed.day}. Garde-la en souvenir !`)});
    const memory=olderGift(s,id);
    if(memory)choices.push({label:"Tu te souviens ?",run:()=>speak(id,`Le ${memory.day}, ${memory.author} m’a offert quelque chose : ${itemName(memory.value)}. Je m’en souviens encore.`)});
    if(hasStory(id))choices.push({label:"Des nouvelles de ton projet ?",run:()=>{let story="";store.change(state=>{story=tellChapter(state,id);});speak(id,story);}});
    if(request&&!s.requests[id])choices.push({label:`Accepter : ${request.quantity} ${itemName(request.item).toLocaleLowerCase("fr")}`,run:()=>{store.change(s=>{acceptRequest(s,id);});speak(id,"Prends ton temps. Je serai dans le village.");}});
    if(id==="dragee"&&pralineWalkAvailable(s))choices.push({label:"Un indice pour l'herbier",run:()=>speak(id,herbariumHint(p.state()))});
    if(id==="caramel"&&frostWalkAvailable(s))choices.push({label:"Un indice pour le givre",run:()=>speak(id,frostHint(p.state()))});
    const goodbye={label:"Au revoir",run:()=>{p.panel()?.close();}};
    if(p.noteReader()===id)choices.push({label:"Note de l’île",run:()=>showConversation(
      resident,`Note de l’île · ${resident.name}`,islandNote(p.state(),id),
      [{label:"Retour à la conversation",run:()=>speak(id,text)},goodbye],
    )});
    choices.push(goodbye);
    const progress=request&&s.requests[id]===1?`\nDemande : ${countItem(s,request.item)} / ${request.quantity} ${itemName(request.item).toLocaleLowerCase("fr")}.`:"";
    showConversation(resident,`${resident.name} · ${"♥".repeat(s.friendship[id])}${"♡".repeat(5-s.friendship[id])}`,text!,choices,progress);
  };
  return speak;
}
