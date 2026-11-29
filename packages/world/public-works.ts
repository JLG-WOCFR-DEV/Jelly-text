import {townIsland,levelAt,tileCenter,TILE,LEVEL_TOP} from "./island.ts";
import type {SolidBody} from "../../src/physics/solids.ts";
import type {PublicWork} from "#sim/island-progress.ts";

/** Cross the northern reach, then climb out of its valley onto the eastern plateau. */
export function publicWorks():Record<PublicWork,SolidBody>{
  const island=townIsland(),river=island.rivers[0]!;
  const row=island.district.j0-5,base=LEVEL_TOP[1];
  let edge=island.district.i0;
  while(edge<island.width){
    const x=tileCenter(island,edge,row).x;
    if(x>river.x1&&levelAt(island,edge,row)===2)break;
    edge++;
  }
  if(edge===island.width)throw new Error("Plateau oriental introuvable.");
  const {x,z}=tileCenter(island,edge,row),rise=LEVEL_TOP[2]-base;
  return {
    bridge:{id:"works:bridge",kind:"ramp",px:(river.x0+river.x1)/2,pz:z,py:base+.003,hx:(river.x1-river.x0)/2+.045,hy:.001,hz:TILE*.8,thickness:.012},
    ramp:{id:"works:ramp",kind:"ramp",px:x-1.5*TILE,pz:z,py:base+rise/2,hx:TILE,hy:rise/2,hz:TILE*.8},
  };
}
