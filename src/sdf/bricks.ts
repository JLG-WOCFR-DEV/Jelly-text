import { LETTER, BLOB_RADIUS, MESH, SMOOTH } from "../constants.ts";
import { getGlyph } from "./glyphs.ts";
import type { BodySample, Tether } from "./field.ts";
import { mascotDropBounds, mascotDropRadius } from "./mascot-profile.ts";

export const BRICK_CELLS = 8;
export const BRICK_SAMPLES = BRICK_CELLS + 3; // one shared halo on each side
export const MAX_BRICKS = 384;
export const VERTICES_PER_BRICK = 3072;
export type Bounds = { min: [number, number, number]; max: [number, number, number] };
export type Brick = { key: string; slot: number; origin: [number, number, number] };
type Influence = { signature: string; bounds: Bounds };

export function bodyBounds(b: BodySample): Bounds {
  const g = getGlyph(b.char);
  const h = LETTER.height * (b.geometry?.size ?? 1) * Math.max(.04, b.scale * (1-b.slurp*.88));
  const sy = Math.max(.42,b.squash), sxz = Math.sqrt(sy);
  const radius = b.mascot ? mascotDropRadius() : BLOB_RADIUS / LETTER.height;
  const dropY = b.mascot ? Math.max(-mascotDropBounds()[0], mascotDropBounds()[1]) : radius;
  let x = g.kind === "blob" ? radius : g.width/2 + .12;
  let y = g.kind === "blob" ? dropY : .8;
  let z = g.kind === "blob" ? radius : LETTER.thick/(2*LETTER.height)*(b.geometry?.thickness??1);
  x*=h; y*=h; z*=h;
  if(b.cage) for(let i=0;i<8;i++) {
    x=Math.max(x, (g.kind==="blob"?radius:g.width/2+.12)*h + Math.abs(b.cage.displacements[i*3]!));
    y=Math.max(y, (g.kind==="blob"?dropY:.8)*h + Math.abs(b.cage.displacements[i*3+1]!));
    z=Math.max(z, (g.kind==="blob"?radius:LETTER.thick/(2*LETTER.height)*(b.geometry?.thickness??1))*h + Math.abs(b.cage.displacements[i*3+2]!));
  }
  else if(b.grabbing) {x+=Math.abs(b.grabDispX);y+=Math.abs(b.grabDispY);z+=Math.abs(b.grabDispZ);}
  const pad=(b.shapeBlend??SMOOTH.kMax)+MESH.cell*2;
  x=x/sxz+pad;y=y*sy+pad;z=z/sxz+pad;
  return {min:[b.px-x,b.py-y,b.pz-z],max:[b.px+x,b.py+y,b.pz+z]};
}
function keys(bounds: Bounds, size: number): string[] {
  const lo=bounds.min.map(v=>Math.floor(v/size)),hi=bounds.max.map(v=>Math.floor(v/size));
  const out:string[]=[];
  // Validate the complete requested allocation before mutating the active plan.
  if((hi[0]!-lo[0]!+1)*(hi[1]!-lo[1]!+1)*(hi[2]!-lo[2]!+1)>MAX_BRICKS) throw new Error("La surface dépasse le budget de briques. Réduis la taille ou l’étirement des lettres.");
  for(let z=lo[2]!;z<=hi[2]!;z++) for(let y=lo[1]!;y<=hi[1]!;y++) for(let x=lo[0]!;x<=hi[0]!;x++) out.push(`${x},${y},${z}`);
  return out;
}

/** Stable world-space cells: adding a distant glyph cannot lower another glyph's resolution. */
export class BrickPlanner {
  readonly cell: number;
  private active = new Map<string,Brick>();
  private previous = new Map<string,Influence>();
  constructor(cell=MESH.cell) {this.cell=cell;}
  clear(): void {this.active.clear();this.previous.clear();}
  update(bodies: readonly BodySample[], links: readonly Tether[]): {active: Brick[]; dirty: Brick[]; removed: number[]} {
    const size=this.cell*BRICK_CELLS;
    const influences=new Map<string,Influence>();
    for(const b of bodies) if(b.slurp<.98) influences.set(`b${b.id}`,{signature:JSON.stringify(b),bounds:bodyBounds(b)});
    for(const t of links) {const r=t.radius+(t.blend??SMOOTH.kMin)+this.cell*2;
      influences.set(`t${t.a}:${t.b}`,{signature:JSON.stringify(t),bounds:{min:[Math.min(t.ax,t.bx)-r,Math.min(t.ay,t.by)-r,Math.min(t.az,t.bz)-r],max:[Math.max(t.ax,t.bx)+r,Math.max(t.ay,t.by)+r,Math.max(t.az,t.bz)+r]}});
    }
    const needed=new Set<string>(),changed=new Set<string>();
    for(const [id,entry] of influences) {
      const k=keys(entry.bounds,size);k.forEach(v=>needed.add(v));
      if(this.previous.get(id)?.signature!==entry.signature) {
        k.forEach(v=>changed.add(v));
        const old=this.previous.get(id);if(old) keys(old.bounds,size).forEach(v=>changed.add(v));
      }
    }
    for(const [id,old] of this.previous) if(!influences.has(id)) keys(old.bounds,size).forEach(v=>changed.add(v));
    if(needed.size>MAX_BRICKS) throw new Error(`Budget de surface dépassé (${needed.size}/${MAX_BRICKS} briques).`);
    const removed:number[]=[];
    for(const [key,b] of this.active) if(!needed.has(key)) {removed.push(b.slot);this.active.delete(key);}
    const used=new Set([...this.active.values()].map(b=>b.slot));
    const free=Array.from({length:MAX_BRICKS},(_,i)=>i).filter(i=>!used.has(i));
    for(const key of needed) if(!this.active.has(key)) {const coords=key.split(",").map(Number);this.active.set(key,{key,slot:free.shift()!,origin:coords.map(v=>v*size) as [number,number,number]});changed.add(key);}
    this.previous=influences;
    return {active:[...this.active.values()].sort((a,b)=>a.slot-b.slot),dirty:[...this.active.values()].filter(b=>changed.has(b.key)),removed};
  }
}
