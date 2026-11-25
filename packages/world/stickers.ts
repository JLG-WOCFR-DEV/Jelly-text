// Plan 020, D3: what the island still offers a player at a village day and hour, for the gommettes' daily draw.
// A count that changes with the hour keeps the poorer of this hour and the next, so a goal drawn at five to eight
// in the evening is not lost when the residents go home. The village day ends at five in the morning.
import {caughtBug,caughtShadow,dugFossil} from "#sim/activities.ts";
import type {Pickup} from "#sim/items.ts";
import {ROCK_HITS,bearsFruit,rockHits} from "#sim/orchard.ts";
import {outsideResidents} from "#sim/schedule.ts";
import {putDown,type StickerFacts} from "#sim/stickers.ts";
import type {VillageState} from "#sim/store.ts";
import {TOWN} from "../../src/physics/town-layout.ts";
import {islandBugs} from "./bugs.ts";
import {fossilDigs} from "./finds.ts";
import {habitats} from "./habitats.ts";
import {fruitTrees,islandRocks} from "./harvest.ts";
import {townIsland} from "./island.ts";
import {fishShadows} from "./shadows.ts";

/** The hours a goal drawn now must hold for: this one and, unless the day ends with it, the next. */
export function promisedHours(hour:number):number[]{const h=Math.floor(hour);return h===4?[4]:[h,(h+1)%24];}

/**
 * `ground`: the finds lying on the ground now, as the session keeps them (recomputing them costs tens of milliseconds).
 * What the player put down (`drop-…`) is no find.
 */
export function stickerFacts(s:VillageState,ground:readonly Pickup[],hour:number,eco=false):StickerFacts{
  const island=townIsland(),map=habitats(island),hours=promisedHours(hour),least=(count:(h:number)=>number)=>Math.min(...hours.map(count));
  const pickups:Record<string,number>={};
  for(const p of ground)if(!putDown(p.id)&&!s.collected.includes(p.id))pickups[p.item]=(pickups[p.item]??0)+1;
  return {pickups,
    shadows:least(h=>fishShadows(map,s.day,h).filter(f=>!caughtShadow(s,f.id)).length),
    bugs:least(h=>islandBugs(map,s.day,h).filter(b=>!caughtBug(s,b.id)).length),
    digs:fossilDigs(map,s.day).filter(d=>!dugFossil(s,d.id)).length,
    strikes:islandRocks(island).reduce((n,r)=>n+Math.max(0,ROCK_HITS-rockHits(s,r.id)),0),
    cottonTrees:TOWN.trees.filter((_,i)=>!s.daily[`tree:${i}`]).length,
    fruitTrees:fruitTrees(island).filter(t=>bearsFruit(s,t.id)).length,
    treasure:!s.daily.treasure&&ground.length>0,
    residents:outsideResidents(s.day,hours[0]!,eco).filter(id=>hours.every(h=>outsideResidents(s.day,h,eco).includes(id))),
  };
}
