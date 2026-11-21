import {unassessedFossil} from "#sim/critters.ts";
import {dayEvents} from "#sim/events.ts";
import {WATERING_CAN,wateredToday} from "#sim/garden.ts";
import {countItem,itemName,putItem} from "#sim/items.ts";
import {donatable,MUSEUM} from "#sim/museum.ts";
import type {VillagerId} from "#sim/residents.ts";
import type {VillageState} from "#sim/store.ts";

/** The advice is read from the current save when the player asks. */
export function islandNote(save:Readonly<VillageState>,resident:VillagerId):string {
  const gift=save.pending[0];
  if(gift){
    const fits=putItem(save.pockets,gift.item,gift.quantity);
    return `« ${itemName(gift.item)} » t’attend au courrier. ${fits?"Ouvre le courrier pour le récupérer.":"Fais de la place dans tes poches avant de le récupérer."}`;
  }
  if(save.pockets.some(p=>unassessedFossil(p.item)))return `Tu as un fossile à identifier. Apporte-le à ${MUSEUM.curator}, à la Bonbonthèque.`;
  const specimen=donatable(save)[0];
  if(specimen)return `Tu as « ${itemName(specimen)} » dans tes poches. Tu peux proposer ce spécimen à ${MUSEUM.curator}, à la Bonbonthèque.`;
  if(countItem(save,WATERING_CAN)&&!dayEvents(save.day).rain&&Object.keys(save.garden.plots).some(key=>!wateredToday(save,key))){
    return "Il reste des plantes à arroser aujourd’hui. Prends ton arrosoir et utilise-le près d’une plante qui n’a pas encore bu.";
  }
  if(save.mail.some(letter=>!letter.read))return "Tu as du courrier à lire. Ouvre le courrier quand tu passeras près de la boîte aux lettres.";
  if(save.friendship[resident]===0)return "Si tu veux faire connaissance, choisis « Discuter ». On peut prendre le temps de causer.";
  if(save.pockets.length===0)return "Tes poches sont vides. Passe à l’atelier de la mairie pour voir quels ingrédients chercher en premier.";
  return "Ouvre tes poches avant de repartir. Tu pourras choisir ce que tu emportes et garder de la place pour tes trouvailles.";
}
