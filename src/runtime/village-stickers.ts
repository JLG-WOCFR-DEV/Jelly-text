import type {VillageStore} from "#save/store.ts";
import {buyWithStickers, goalProgress, STICKER_SHOP, stickersOpen, todaysGoals, type GoalId} from "#sim/stickers.ts";
import {itemName} from "#sim/items.ts";
import type {VillageChoice} from "../ui/village.ts";

const tasks: Record<GoalId,string> = {
  pickup:"Ramasser des trouvailles", fish:"Pêcher des poissons", bug:"Attraper des insectes",
  dig:"Déterrer des fossiles", rock:"Frapper des rochers", shake:"Secouer des arbres",
  fruit:"Récolter des fruits", treasure:"Trouver le trésor", talk:"Discuter avec les voisins",
  request:"Rendre service", donate:"Faire des dons au musée", water:"Arroser des fleurs",
  buy:"Acheter à la boutique", sell:"Vendre à la boutique", mail:"Lire le courrier",
};

export function stickerCounter(store:VillageStore,show:(title:string,text:string,choices:VillageChoice[])=>void) {
  function open(message="") {
    const state=store.snapshot;
    if(!stickersOpen(state)) {
      show("Gommettes","Termine ta première journée avec Pistache pour recevoir tes objectifs.",[]);
      return;
    }
    const balance=state.stickers?.balance??0;
    const rows=todaysGoals(state).map(goal=>`${goal.done?"✓ ":""}${tasks[goal.id]} · ${goalProgress(state,goal)}/${goal.target}`);
    const choices=STICKER_SHOP.map(({item,price})=>({
      label:`${itemName(item)} · ${price} gommettes`,
      run:()=>{
        if(price>balance){open("Il te manque des gommettes.");return;}
        let ok=false;
        store.change(s=>{ok=buyWithStickers(s,item);});
        open(ok?"Ta récompense est dans tes poches.":"Libère de la place dans tes poches.");
      },
    }));
    show("Gommettes",[`Ton solde · ${balance} gommettes`,...rows,message].filter(Boolean).join("\n"),choices);
  }
  return open;
}
