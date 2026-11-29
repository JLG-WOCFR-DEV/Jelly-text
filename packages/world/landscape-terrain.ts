import {CHUNK,groundAt,townIsland,type Island} from "./island.ts";
export const surfaces=["beach","meadow","cliff","sea"] as const;
export type Surface=typeof surfaces[number];
export type Terrain=Record<string,Surface>;
const values={beach:[1,0],meadow:[2,1],cliff:[2,2],sea:[0,0]} as const;
export function shapedIsland(tiles:Terrain):Island{
  const base=townIsland(),island={...base,ground:base.ground.slice(),level:base.level.slice()};
  for(const [cell,surface] of Object.entries(tiles)){
    const [i,j]=cell.split(",").map(Number);
    if(groundAt(base,i!,j!)==="town"||groundAt(base,i!,j!)==="river")continue;
    const n=j!*base.width+i!,v=values[surface];island.ground[n]=v[0];island.level[n]=v[1];
  }
  return island;
}
export function dirtyChunks(previous:Terrain,next:Terrain):Set<string>{
  const changed=new Set<string>();
  for(const key of new Set([...Object.keys(previous),...Object.keys(next)])){
    if(previous[key]===next[key])continue;
    const [i,j]=key.split(",").map(Number);
    for(const dx of [-1,0,1])for(const dz of [-1,0,1])
      changed.add(Math.floor((i!+dx)/CHUNK)+","+Math.floor((j!+dz)/CHUNK));
  }
  return changed;
}
