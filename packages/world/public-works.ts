import {townIsland,groundAt,levelAt,tileCenter,TILE,LEVEL_TOP} from "./island.ts";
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

/** Survey a crossing from the selected meadow tile. A ramp needs two clear tiles of run-up. */
export function surveyWork(island:ReturnType<typeof townIsland>,i:number,j:number,kind:PublicWork):SolidBody|undefined{
  if(groundAt(island,i,j)!=="grass"||levelAt(island,i,j)!==1)return;
  const center=tileCenter(island,i,j),base=LEVEL_TOP[1];
  for(const dir of [-1,1]){
    if(kind==="bridge"){
      let n=1;
      while(n<=8&&groundAt(island,i+dir*n,j)==="river")n++;
      if(n===1||n>8||groundAt(island,i+dir*n,j)!=="grass"||levelAt(island,i+dir*n,j)!==1)continue;
      return {id:`works:bridge:${i},${j}`,kind:"ramp",px:center.x+dir*n*TILE/2,pz:center.z,py:base+.003,hx:n*TILE/2,hy:.001,hz:TILE*.7,thickness:.012};
    }
    if(levelAt(island,i+dir,j)!==1||groundAt(island,i+dir,j)!=="grass"||levelAt(island,i+dir*2,j)!==2)continue;
    const rise=LEVEL_TOP[2]-base;
    return {id:`works:ramp:${i},${j}`,kind:"ramp",px:center.x+dir*.5*TILE,pz:center.z,py:base+rise/2,hx:TILE,hy:rise/2,hz:TILE*.65,...(dir<0?{slope:-1 as const}:{})};
  }
}
