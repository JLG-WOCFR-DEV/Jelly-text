import type {VillageStore} from "#save/store.ts";
import {birthday,calendar,claimContest,cocoaPrice,contestRank,merchantSale,shareBirthday,stallStock,tradeCocoa} from "#sim/visitors.ts";
import {itemName} from "#sim/items.ts";
import {VILLAGERS} from "#sim/residents.ts";
import type {VillageState} from "#sim/store.ts";
import type {VillageChoice} from "../ui/village.ts";

export function villageAgenda(store:VillageStore,show:(title:string,text:string,choices:VillageChoice[])=>void){
  function open(note=""){
    const s=store.snapshot,d=calendar(s.day),choices:VillageChoice[]=[];
    const messages=[note],price=cocoaPrice(s.day);
    const exchange=(rule:(s:VillageState)=>boolean,success:string)=>{
      let ok=false;store.change(state=>{ok=rule(state);});open(ok?success:"Échange impossible. Vérifie les conditions et tes poches.");
    };
    messages.push(`Fèves de cacao · ${price} pépites l’unité. Réserve · ${s.visitors?.cocoa??0}/50.`);
    choices.push({label:d===0?"Acheter une fève":"Vendre une fève",disabled:d===0?s.nuggets<price||s.visitors?.cocoa===50:!s.visitors?.cocoa,run:()=>exchange(s=>tradeCocoa(s,d===0),"Échange enregistré.")});
    if(d===3)choices.push({label:`Marchand · ${itemName(stallStock(s.day))} · 180 pépites`,disabled:s.nuggets<180||!!s.daily.merchant,run:()=>exchange(merchantSale,"Article reçu.")});
    if(d===6){
      const rank=contestRank(s);messages.push(`Concours de Praline · ${rank.points} points, place ${rank.rank}/4. Scores à battre : ${rank.rivals.join(", ")}. Chaque poisson ferré compte.`);
      choices.push({label:"Recevoir la guirlande du concours",disabled:rank.rank!==1||!!s.visitors?.contest?.claimed&&s.visitors.contest.day===s.day,run:()=>exchange(claimContest,"Première place ! Ta guirlande est dans tes poches.")});
    }
    const celebrant=VILLAGERS.find(v=>v.id===birthday(s.day));
    if(celebrant)choices.push({label:"Offrir un cristal pour l’anniversaire de "+celebrant.name,disabled:!!s.daily.birthday,run:()=>exchange(shareBirthday,"Le goûter est partagé.")});
    messages.push("Dimanche · achat des fèves. Mercredi · marchand. Samedi · concours de pêche.");
    show("Agenda de la place",messages.filter(Boolean).join("\n"),choices);
  }
  return open;
}
