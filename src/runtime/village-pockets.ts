import type {VillageSessionPorts} from "./village-session.ts";
import {dropItem,countItem,itemName,takeItem,dryPoint,ITEMS} from "#sim/items.ts";
import {critter,unassessedFossil} from "#sim/critters.ts";
import {townIsland} from "#world/island.ts";
import {gardenTiles,plotAt,plotCenter} from "#world/garden.ts";
import {plant,plantOf} from "#sim/garden.ts";
export function dropVillageItem(ports:VillageSessionPorts,item:string,island:ReturnType<typeof townIsland>){
    const {store,explorer,ui,document:doc}=ports,snapshot=store.snapshot;

    // A fish or a bug goes back where it came from; shells and fossils are put down like any find.
    const kind=critter(item)?.kind;
    if(kind==="fish"||kind==="bug"){const next=takeItem(snapshot.pockets,item);if(!next)return;store.change(s=>{s.pockets=next;});ui()?.announce(`Relâché : ${itemName(item)}.`);return;}
    if(plantOf(item)){
      // A plant put down takes root in the tile of grass under the mascot.
      const body=explorer.mascotBody(),key=body?plotAt(island,body.px,body.pz):null;
      const free=!!key&&gardenTiles(island).has(key)&&Math.abs(plotCenter(island,key).y-body!.py)<.05&&!snapshot.garden.plots[key];
      let ok=false;if(key)store.change(s=>{ok=plant(s,key,item,free);});
      ui()?.announce(ok?`Planté : ${itemName(item)}. Elle fleurira dans deux jours.`:"Rien ne pousse ici : choisis un carré d’herbe libre sur l’île, loin des arbres.");return;
    }
    if(!kind&&!ITEMS.some(i=>i.id===item)&&!unassessedFossil(item))return;
    const body=explorer.mascotBody();if(!body||!dryPoint(doc(),body.px,body.pz)){ui()?.announce("Reviens sur la terre ferme pour poser ta trouvaille.");return;}
    // Kept in the save: the object waits on the ground across reloads and days (plan 021).
    if(!countItem(snapshot,item))return;
    let put=false;store.change(s=>{put=!!dropItem(s,item,body.px,body.pz);});
    ui()?.announce(put?`Au sol : ${itemName(item)}.`:"Trop d’objets posés au sol : ramasses-en quelques-uns d’abord.");
  };
