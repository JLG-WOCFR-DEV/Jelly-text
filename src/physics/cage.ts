/** Reduced eight-node XPBD cage. This conserves the enclosing cage volume,
 * not the exact glyph volume: it is an artistic hybrid, not continuum FEM. */
export type CageSample = {
  halfX: number; halfY: number; halfZ: number;
  /** xyz offsets, corner index = xBit | yBit << 1 | zBit << 2. */
  displacements: readonly number[];
};
export type CageState = CageSample & { velocities: number[] };
export type CageSettings = { softness: number; preserveLetters: number; melt: number };
const TETS = [[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]] as const;
const EDGES: [number,number][] = [];
for (let a=0;a<8;a++) for(let b=a+1;b<8;b++) EDGES.push([a,b]);
const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v));

export function createCage(halfX:number,halfY:number,halfZ:number): CageState {
  return {halfX,halfY,halfZ,displacements:new Array<number>(24).fill(0),velocities:new Array<number>(24).fill(0)};
}
export function cageDisplacement(c:CageSample,x:number,y:number,z:number):[number,number,number] {
  const tx=clamp(x/(2*c.halfX)+.5,0,1),ty=clamp(y/(2*c.halfY)+.5,0,1),tz=clamp(z/(2*c.halfZ)+.5,0,1);
  let dx=0,dy=0,dz=0;
  for(let i=0;i<8;i++) {
    const w=(i&1?tx:1-tx)*(i&2?ty:1-ty)*(i&4?tz:1-tz);
    dx+=c.displacements[i*3]!*w;dy+=c.displacements[i*3+1]!*w;dz+=c.displacements[i*3+2]!*w;
  }
  return [dx,dy,dz];
}
export function inverseCage(c:CageSample,x:number,y:number,z:number):[number,number,number] {
  let qx=x,qy=y,qz=z;
  for(let i=0;i<3;i++) {const d=cageDisplacement(c,qx,qy,qz);qx=x-d[0];qy=y-d[1];qz=z-d[2];}
  return [qx,qy,qz];
}
function rest(c:CageSample,i:number):[number,number,number] {return [i&1?c.halfX:-c.halfX,i&2?c.halfY:-c.halfY,i&4?c.halfZ:-c.halfZ];}
function cross(a:readonly number[],b:readonly number[]):[number,number,number] {return [a[1]!*b[2]!-a[2]!*b[1]!,a[2]!*b[0]!-a[0]!*b[2]!,a[0]!*b[1]!-a[1]!*b[0]!];}
function diff(p:readonly number[],a:number,b:number):[number,number,number] {return [p[a*3]!-p[b*3]!,p[a*3+1]!-p[b*3+1]!,p[a*3+2]!-p[b*3+2]!];}
function volume(p:readonly number[],t:readonly number[]):number {const a=diff(p,t[1]!,t[0]!),b=diff(p,t[2]!,t[0]!),c=diff(p,t[3]!,t[0]!),bc=cross(b,c);return (a[0]*bc[0]+a[1]*bc[1]+a[2]*bc[2])/6;}
export function cageVolume(c:CageSample):number {const p=positions(c);return TETS.reduce((sum,t)=>sum+volume(p,t),0);}
function positions(c:CageSample):number[] {const p=new Array<number>(24);for(let i=0;i<8;i++){const r=rest(c,i);for(let k=0;k<3;k++)p[i*3+k]=r[k]!+c.displacements[i*3+k]!;}return p;}
export function cageEnergy(c:CageState):number {return Math.max(...c.displacements.map(Math.abs),...c.velocities.map(v=>Math.abs(v)*.01));}
export function settleCage(c:CageState):void {(c.displacements as number[]).fill(0);c.velocities.fill(0);}

/** Tip and base move in opposition. The kick stays under the solver's 55% clamp. */
export function seedCageWave(cage: CageState, energy: number): void {
  const amp = Math.min(cage.halfY * 0.12, Math.max(0, energy));
  if (amp < 1e-6) return;
  const kick = Math.min(0.28, amp * 6);
  for (let i = 0; i < 8; i++) {
    const tip = (i & 2) !== 0;
    const j = i * 3 + 1;
    cage.velocities[j] = clamp((cage.velocities[j] ?? 0) + (tip ? -kick : kick), -0.45, 0.45);
  }
}

export function cageCellsOpen(c: CageSample): boolean {
  const p = positions(c);
  const rest = positions({ halfX: c.halfX, halfY: c.halfY, halfZ: c.halfZ, displacements: new Array<number>(24).fill(0) });
  return p.every((value) => Number.isFinite(value)) && TETS.every((t) => volume(p, t) * volume(rest, t) > 0);
}

export function stepCage(c:CageState,dt:number,settings:CageSettings,grab?:{point:readonly number[];displacement:readonly number[]}):void {
  if (!grab && cageEnergy(c)<1e-7) return;
  const p=positions(c),before=p.slice(),r=new Array<number>(24);
  const damping=Math.exp(-(9+settings.melt*8)*dt);
  for(let i=0;i<8;i++){const q=rest(c,i);for(let k=0;k<3;k++){const j=i*3+k;r[j]=q[k]!;p[j]!+=c.velocities[j]!*damping*dt;}}
  const edgesLambda=new Array<number>(EDGES.length).fill(0),volLambda=new Array<number>(6).fill(0);
  const edgeAlpha=(.0000005+settings.softness*.00008)/(dt*dt);
  const shapeAlpha=(.000008+settings.softness*.0002+settings.melt*.0003)/(dt*dt);
  const volumeAlpha=.0000000000002/(dt*dt);
  const shapeLambda=new Array<number>(24).fill(0);
  for(let iter=0;iter<6;iter++) {
    // Compliance-based rest-shape constraint: preserves recognisability without snapping.
    for(let j=0;j<24;j++){const alpha=shapeAlpha/(.15+settings.preserveLetters);const dl=(-(p[j]!-r[j]!)-alpha*shapeLambda[j]!)/(1+alpha);shapeLambda[j]!+=dl;p[j]!+=dl;}
    if(grab) {
      const sig=Math.max(c.halfX,c.halfY)*.9;
      for(let i=0;i<8;i++) {let distance=0;for(let k=0;k<3;k++)distance+=(r[i*3+k]!-grab.point[k]!)**2;
        const weight=Math.exp(-distance/(2*sig*sig));
        for(let k=0;k<3;k++){const j=i*3+k;const target=r[j]!+grab.displacement[k]!*weight;p[j]!+=(target-p[j]!)*.32;}
      }
    }
    EDGES.forEach(([a,b],e)=>{const d=diff(p,b,a),len=Math.hypot(...d),rd=diff(r,b,a),target=Math.hypot(...rd);if(len<1e-8)return;
      const dl=(-(len-target)-edgeAlpha*edgesLambda[e]!)/(2+edgeAlpha);edgesLambda[e]!+=dl;
      for(let k=0;k<3;k++){const correction=dl*d[k]!/len;p[a*3+k]!-=correction;p[b*3+k]!+=correction;}
    });
    TETS.forEach((t,ti)=>{
      const a=t[0],b=t[1],cc=t[2],d=t[3];
      const g1=cross(diff(p,cc,a),diff(p,d,a)).map(v=>v/6),g2=cross(diff(p,d,a),diff(p,b,a)).map(v=>v/6),g3=cross(diff(p,b,a),diff(p,cc,a)).map(v=>v/6);
      const g0=g1.map((v,k)=>-v-g2[k]!-g3[k]!);const grads=[g0,g1,g2,g3];
      const denom=grads.reduce((sum,g)=>sum+g.reduce((s,v)=>s+v*v,0),0)+volumeAlpha;
      const dl=(-(volume(p,t)-volume(r,t))-volumeAlpha*volLambda[ti]!)/denom;volLambda[ti]!+=dl;
      for(let n=0;n<4;n++)for(let k=0;k<3;k++)p[t[n]!*3+k]!+=dl*grads[n]![k]!;
    });
  }
  // Remove cage translation; the body's centre owns translation and momentum.
  for(let k=0;k<3;k++){let mean=0;for(let i=0;i<8;i++)mean+=p[i*3+k]!-r[i*3+k]!;mean/=8;for(let i=0;i<8;i++)p[i*3+k]!-=mean;}
  const half=[c.halfX,c.halfY,c.halfZ];
  for(let j=0;j<24;j++)p[j]=r[j]!+clamp(p[j]!-r[j]!,-half[j%3]!*.55,half[j%3]!*.55);
  // Reject cell inversion or numerical blow-up, retaining the last valid cage.
  if(p.some(v=>!Number.isFinite(v))||TETS.some(t=>volume(p,t)*volume(r,t)<=0)){c.velocities.fill(0);return;}
  for(let j=0;j<24;j++){(c.displacements as number[])[j]=p[j]!-r[j]!;c.velocities[j]=clamp((p[j]!-before[j]!)/dt,-.6,.6);}
}
