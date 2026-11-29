import {extraShelves,recordPurchase} from "./island-progress.ts";
import {hash} from "./clock.ts";
import {critter} from "./critters.ts";
import {dayEvents} from "./events.ts";
import {DECOR_IDS} from "./catalogue.ts";
import {ITEMS,putItem,takeItem} from "./items.ts";
import {plantSellPrice} from "./plants.ts";
import type {VillageState} from "./store.ts";
export const PRICES:Readonly<Record<string,number>>=Object.fromEntries(ITEMS.flatMap(i=>i.sell===undefined?[]:[[i.id,i.sell]]));
export const BUY_PRICES:Readonly<Record<string,number>>=Object.fromEntries(ITEMS.flatMap(i=>i.buy===undefined?[]:[[i.id,i.buy]]));
export function cataloguePrice(id:string):number {
  return BUY_PRICES[id]??Math.max(100,Math.ceil((PRICES[id]??50)*2.5));
}
export const itemOfDay=(day:string):string=>Object.keys(PRICES)[hash(`${day}:special`)%Object.keys(PRICES).length]!;
/** The counter's price; critters sell at their table price and are never the item of the day. */
export const sellPrice=(day:string,item:string):number=>Math.round((PRICES[item]??critter(item)?.sell??plantSellPrice(item))*(item===itemOfDay(day)?1.2:1));
export type ShopItem={id:string;price:number;recipe?:true};
export function shopStock(day:string,extra=dayEvents(day).market?2:0):ShopItem[]{
  const others=Object.keys(BUY_PRICES).filter(id=>id!=="bench").sort((a,b)=>hash(`${day}:${a}`)-hash(`${day}:${b}`));
  const recipe=DECOR_IDS[hash(`${day}:recipe`)%15]!;
  return ["bench",...others.slice(0,3+extra)].map(id=>({id,price:BUY_PRICES[id]!})).concat([{id:`recipe-${recipe}`,price:70,recipe:true} as ShopItem]);
}
export function sell(s:VillageState,slot:number):number{
  const stack=s.pockets[slot];if(!stack)return 0;
  const amount=sellPrice(s.day,stack.item)*stack.quantity;if(!amount)return 0;
  s.pockets.splice(slot,1);s.nuggets+=amount;s.daily.sold=(s.daily.sold??0)+1;return amount;
}
export function buy(s:VillageState,id:string,extra=extraShelves(s)):boolean{
  const item=shopStock(s.day,extra).find(p=>p.id===id);if(!item||s.nuggets<item.price||s.daily[`bought:${id}`])return false;
  if(item.recipe){const recipe=id.replace("recipe-","");if(s.recipes.includes(recipe))return false;s.recipes.push(recipe);}
  else{const bag=putItem(s.pockets,id);if(!bag)return false;s.pockets=bag;s.collection[id]??=s.day;}
  recordPurchase(s);s.nuggets-=item.price;s.daily[`bought:${id}`]=1;return true;
}
export const consume=takeItem;

/** Reorder discovered furniture at its catalogue price; the daily shelf stock stays independent. */
export function orderFurniture(s:VillageState,id:string):boolean{
  const price=cataloguePrice(id);
  if(!s.collection[id]||!DECOR_IDS.some(item=>item===id)||!price||s.nuggets<price)return false;
  const bag=putItem(s.pockets,id);if(!bag)return false;
  s.nuggets-=price;s.pockets=bag;return true;
}
