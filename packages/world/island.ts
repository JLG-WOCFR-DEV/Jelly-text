// Plan 019, phase 2: the island as a grid of tiles. Pure data, in world metres (Y-up, the town centred on
// the origin). The baked town stays the central district; everything around it is tiles.
import {hash} from "#sim/clock.ts";
import {TOWN,TOWN_SCALE as K,type Rect} from "../../src/physics/town-layout.ts";

/** One tile is one furniture slot, about a mascot wide. The town's base spans exactly 28 × 20 tiles. */
export const TILE=.09;
/** Tiles per chunk side: the unit the terrain is meshed and rebuilt by. */
export const CHUNK=16;
export const ISLAND_WIDTH=72,ISLAND_DEPTH=52;
export type Ground="sea"|"sand"|"grass"|"river"|"town";
const GROUNDS:readonly Ground[]=["sea","sand","grass","river","town"];
/** Walking heights per level: the beach, the town's plateau, the cliff top. The sea and rivers share the town river's level. */
export const LEVEL_TOP=[.09,TOWN.base.top*K,TOWN.base.top*K+.09] as const;
export const WATER_LEVEL=TOWN.river.level*K;
export type Level=0|1|2;
/** Water reaching beyond the town, in world metres, flowing like the town reaches it continues. */
export type IslandRiver=Rect&{flow:readonly [number,number]};

export type Island=Readonly<{
  seed:string;width:number;depth:number;
  /** World position of tile (0,0)'s corner. */
  x0:number;z0:number;
  ground:Uint8Array;level:Uint8Array;
  /** The baked town, in tiles (end exclusive). */
  district:Readonly<{i0:number;i1:number;j0:number;j1:number}>;
  rivers:readonly IslandRiver[];
}>;

const index=(island:Pick<Island,"width">,i:number,j:number)=>j*island.width+i;
export function inside(island:Pick<Island,"width"|"depth">,i:number,j:number):boolean{return i>=0&&j>=0&&i<island.width&&j<island.depth;}
export function groundAt(island:Island,i:number,j:number):Ground{return inside(island,i,j)?GROUNDS[island.ground[index(island,i,j)]!]!:"sea";}
export function levelAt(island:Island,i:number,j:number):Level{return (inside(island,i,j)?island.level[index(island,i,j)]!:0) as Level;}
export function tileOf(island:Island,x:number,z:number):{i:number;j:number}|null{
  const i=Math.floor((x-island.x0)/TILE),j=Math.floor((z-island.z0)/TILE);return inside(island,i,j)?{i,j}:null;
}
export function tileCenter(island:Island,i:number,j:number):{x:number;z:number}{return {x:island.x0+(i+.5)*TILE,z:island.z0+(j+.5)*TILE};}
/** Land a mascot walks on outside the town: sand and grass. The town's own walking surface is its solids. */
export const isLand=(ground:Ground):boolean=>ground==="sand"||ground==="grass";
/** Chunks covering the island, row by row; the last row and column may be partial. */
export function chunks(island:Pick<Island,"width"|"depth">):{ci:number;cj:number;i0:number;i1:number;j0:number;j1:number}[]{
  const out=[];
  for(let cj=0;cj*CHUNK<island.depth;cj++)for(let ci=0;ci*CHUNK<island.width;ci++)
    out.push({ci,cj,i0:ci*CHUNK,i1:Math.min(island.width,(ci+1)*CHUNK),j0:cj*CHUNK,j1:Math.min(island.depth,(cj+1)*CHUNK)});
  return out;
}

/** A smooth, deterministic wobble of the coast by angle (eight harmonics of the seed). */
function coast(seed:string,angle:number):number{
  let r=0;for(let k=2;k<=5;k++){const h=hash(`${seed}:coast:${k}`);r+=Math.sin(angle*k+(h%6283)/1000)*(.035/k*2)*((h>>>13)%100/100+.5);}return r;
}

/**
 * The island around the town: a rounded coast with a sandy beach all round, grass at the town's
 * level, the town in the middle, a cliff plateau to the north, and the town's river carried on to
 * the sea at both ends.
 */
export function generateIsland(seed="bonbon",width=ISLAND_WIDTH,depth=ISLAND_DEPTH):Island{
  const x0=-width/2*TILE,z0=-depth/2*TILE;
  const ground=new Uint8Array(width*depth),level=new Uint8Array(width*depth);
  const district={i0:Math.round((-TOWN.base.hx*K-x0)/TILE),i1:Math.round((TOWN.base.hx*K-x0)/TILE),j0:Math.round((-TOWN.base.hz*K-z0)/TILE),j1:Math.round((TOWN.base.hz*K-z0)/TILE)};
  // The town's river enters across its north edge and leaves across its south edge; carry both on to the island's coast.
  const reaches=TOWN.river.segments.map(s=>({x0:s.x0*K,x1:s.x1*K,z0:s.z0*K,z1:s.z1*K,flow:s.flow}));
  const north=reaches.find(r=>Math.abs(r.z0+TOWN.base.hz*K)<1e-9)!,south=reaches.find(r=>Math.abs(r.z1-TOWN.base.hz*K)<1e-9)!;
  const rivers:IslandRiver[]=[
    {x0:north.x0,x1:north.x1,z0:z0,z1:north.z0,flow:north.flow},
    {x0:south.x0,x1:south.x1,z0:south.z1,z1:z0+depth*TILE,flow:south.flow},
  ];
  const rx=width/2-2.5,rz=depth/2-2.5;
  const land=(i:number,j:number)=>{
    const dx=(i+.5-width/2)/rx,dz=(j+.5-depth/2)/rz,angle=Math.atan2(dz,dx);
    return dx**4+dz**4<(1+coast(seed,angle))**4;
  };
  const isLandTile=new Uint8Array(width*depth);
  for(let j=0;j<depth;j++)for(let i=0;i<width;i++)isLandTile[j*width+i]=land(i,j)?1:0;
  // Distance to the sea, in tiles (4-neighbour), for the beach and the cliffs.
  const distance=new Int32Array(width*depth).fill(-1),queue:number[]=[];
  for(let n=0;n<width*depth;n++)if(!isLandTile[n]){distance[n]=0;queue.push(n);}
  for(let q=0;q<queue.length;q++){const n=queue[q]!,i=n%width,j=(n-i)/width;
    for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]] as const){const a=i+di,b=j+dj;if(a<0||b<0||a>=width||b>=depth)continue;const m=b*width+a;if(distance[m]!==-1)continue;distance[m]=distance[n]!+1;queue.push(m);}}
  for(let j=0;j<depth;j++)for(let i=0;i<width;i++){
    const n=j*width+i,c=tileCenterRaw(x0,z0,i,j);
    let g:Ground,l:Level=1;
    if(i>=district.i0&&i<district.i1&&j>=district.j0&&j<district.j1)g="town";
    else if(!isLandTile[n])g="sea",l=0;
    else if(rivers.some(r=>c.x>r.x0&&c.x<r.x1&&c.z>r.z0&&c.z<r.z1))g="river",l=0;
    else if(distance[n]!<=2)g="sand",l=0;
    else{g="grass";
      // Two plateaus north of the town, clear of the beach by four tiles, of the town by three, and of the
      // river by a three-tile valley.
      const valley=c.x>rivers[0]!.x0-3*TILE&&c.x<rivers[0]!.x1+3*TILE;
      if(j<district.j0-3&&distance[n]!>=4&&!valley)l=2;}
    ground[n]=GROUNDS.indexOf(g);level[n]=l;
  }
  return {seed,width,depth,x0,z0,ground,level,district,rivers};
}
function tileCenterRaw(x0:number,z0:number,i:number,j:number){return {x:x0+(i+.5)*TILE,z:z0+(j+.5)*TILE};}

/** Land tiles reachable from the town on foot, rivers being crossed only inside the town (on its bridges). */
export function reachableLand(island:Island):Set<number>{
  const seen=new Set<number>(),queue:number[]=[];const {i0,j0}=island.district;
  seen.add(index(island,i0,j0));queue.push(index(island,i0,j0));
  for(let q=0;q<queue.length;q++){const n=queue[q]!,i=n%island.width,j=(n-i)/island.width;
    for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]] as const){const a=i+di,b=j+dj;if(!inside(island,a,b))continue;const m=index(island,a,b);if(seen.has(m))continue;
      const g=groundAt(island,a,b);if(g!=="town"&&!isLand(g))continue;seen.add(m);queue.push(m);}}
  return seen;
}
