import type {SceneDocument} from "../../src/app/types.ts";
import {sceneSolids} from "../../src/physics/scene-solids.ts";
import {sceneWaters} from "../../src/physics/scene-waters.ts";
import {heightOnSolid} from "../../src/physics/solids.ts";
import {TOWN,TOWN_SCALE as K} from "../../src/physics/town-layout.ts";
export type Point = {x:number;z:number};
export const NAV_STEP=.04;
// Align the 4 cm cells with the narrow streets, rather than their fence edges.
export const NAV_ORIGIN={x:.01,z:.03};
export class NavGrid {
  private points:Point[]=[];
  private cells=new Map<string,Point>();
  private edges=new Map<string,boolean>();
  private paths=new Map<string,Point[]>();
  private solids:ReturnType<typeof sceneSolids>;
  private waters:ReturnType<typeof sceneWaters>;
  private decks:ReturnType<typeof sceneSolids>;
  private letters:{x:number;z:number}[];
  private origin:Point;
  private clearance:number;
  constructor(doc:Readonly<SceneDocument>,options:{origin?:Point;clearance?:number}={}){
    this.origin=options.origin??NAV_ORIGIN;this.clearance=options.clearance??.030;
    const all=sceneSolids(doc);this.solids=all.filter(s=>s.thickness===undefined&&s.py+s.hy>TOWN.base.top*K+.012);
    // Gel letters are a soft routing cost, not a wall that can seal the square.
    this.letters=doc.objects.filter(o=>o.char!=="blob").map(o=>({x:o.position[0],z:o.position[2]}));
    this.decks=all.filter(s=>s.thickness!==undefined);this.waters=sceneWaters(doc);
    for(let ix=-31;ix<=31;ix++)for(let iz=-22;iz<=22;iz++){
      const point={x:ix*NAV_STEP+this.origin.x,z:iz*NAV_STEP+this.origin.z};
      if(this.safe(point)){this.points.push(point);this.cells.set(`${ix},${iz}`,point);}
    }
  }
  safe(p:Point):boolean{
    const r=this.clearance,base=TOWN.base.top*K;
    if(Math.abs(p.x)>TOWN.base.hx*K-r||Math.abs(p.z)>TOWN.base.hz*K-r)return false;
    for(const dx of [-r,0,r])for(const dz of [-r,0,r]){
      const x=p.x+dx,z=p.z+dz;
      const deck=this.decks.reduce<number|null>((top,s)=>{const h=heightOnSolid(s,x,z);return h===null?top:Math.max(top??base,h);},null);
      if(deck===null&&this.waters.some(w=>w.kind==="reach"?x>=w.x0&&x<=w.x1&&z>=w.z0&&z<=w.z1:Math.hypot(x-w.x,z-w.z)<=w.radius))return false;
      // A roof or lollipop above the head is not a wall on the walking plane.
      if(this.solids.some(s=>{if(s.py-s.hy>(deck??base)+.09)return false;const h=heightOnSolid(s,x,z);return h!==null&&h>(deck??base)+(s.id.includes(":fence-") ? .012 : .075);} ))return false;
    }
    return true;
  }
  nearest(p:Point):Point{
    if(!this.points.length)throw Error("Aucun point de marche disponible.");
    return this.points.reduce((best,q)=>(q.x-p.x)**2+(q.z-p.z)**2<(best.x-p.x)**2+(best.z-p.z)**2?q:best);
  }
  /** Nearest walking point clear of the gel letters: a place where residents gather must not shove the sign. */
  nearestClear(p:Point):Point{
    const clear=this.points.filter(q=>!this.nearLetter(q));
    return (clear.length?clear:this.points).reduce((best,q)=>(q.x-p.x)**2+(q.z-p.z)**2<(best.x-p.x)**2+(best.z-p.z)**2?q:best);
  }
  private key(p:Point):string{return `${Math.round((p.x-this.origin.x)/NAV_STEP)},${Math.round((p.z-this.origin.z)/NAV_STEP)}`;}
  private nearLetter(p:Point):boolean{return this.letters.some(l=>Math.abs(p.x-l.x)<.075&&Math.abs(p.z-l.z)<.05);}
  private straight(a:Point,b:Point,avoidLetters=false):boolean{
    const steps=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.01);
    for(let i=0;i<=steps;i++){const p={x:a.x+(b.x-a.x)*i/Math.max(1,steps),z:a.z+(b.z-a.z)*i/Math.max(1,steps)};if(!this.safe(p)||avoidLetters&&this.nearLetter(p))return false;}
    return true;
  }
  path(from:Point,to:Point):Point[]{
    const start=this.nearest(from),goal=this.nearest(to),sk=this.key(start),gk=this.key(goal);
    const cacheKey=sk+";"+gk,cached=this.paths.get(cacheKey);if(cached)return cached.map(p=>({...p}));
    const g=new Map([[sk,0]]),parents=new Map<string,string>();
    const heuristic=(key:string)=>{const p=this.cells.get(key)!;return Math.hypot(p.x-goal.x,p.z-goal.z);};
    const heap:{key:string;score:number;cost:number}[]=[];
    const push=(key:string,cost:number)=>{let i=heap.length;heap.push({key,cost,score:cost+heuristic(key)});while(i){const parent=(i-1)>>1;if(heap[parent]!.score<=heap[i]!.score)break;[heap[parent],heap[i]]=[heap[i]!,heap[parent]!];i=parent;}};
    const pop=()=>{const first=heap[0]!,tail=heap.pop()!;if(heap.length){heap[0]=tail;let i=0;while(true){let child=i*2+1;if(child>=heap.length)break;if(child+1<heap.length&&heap[child+1]!.score<heap[child]!.score)child++;if(heap[i]!.score<=heap[child]!.score)break;[heap[i],heap[child]]=[heap[child]!,heap[i]!];i=child;}}return first;};
    push(sk,0);
    while(heap.length){
      const candidate=pop(),key=candidate.key;if(candidate.cost>(g.get(key)??Infinity)+1e-8)continue;
      if(key===gk){const route=[goal];let k=gk;while(k!==sk){k=parents.get(k)!;route.unshift(this.cells.get(k)!);}
        const smooth=[route[0]!];let i=0;while(i<route.length-1){let j=route.length-1;while(j>i+1&&!this.straight(route[i]!,route[j]!,true))j--;smooth.push(route[j]!);i=j;}this.paths.set(cacheKey,smooth);return smooth.map(p=>({...p}));
      }
      const p=this.cells.get(key)!;
      for(const dx of [-1,0,1])for(const dz of [-1,0,1]){
        if(!dx&&!dz)continue;const q=this.cells.get(`${Math.round((p.x-this.origin.x)/NAV_STEP)+dx},${Math.round((p.z-this.origin.z)/NAV_STEP)+dz}`);if(!q)continue;
        const edge=[this.key(p),this.key(q)].sort().join(";");
        if(!this.edges.has(edge))this.edges.set(edge,this.straight(p,q));
        if(!this.edges.get(edge))continue;
        const qk=this.key(q),score=g.get(key)!+Math.hypot(dx,dz)*NAV_STEP+(this.nearLetter(q)?.08:0);
        if(score+1e-8<(g.get(qk)??Infinity)){g.set(qk,score);parents.set(qk,key);push(qk,score);}
      }
    }
    return [];
  }
}
