const COMMON = /* wgsl */ `
struct Particle {
  x:vec4f, v:vec4f, f0:vec4f, f1:vec4f, f2:vec4f,
  c0:vec4f, c1:vec4f, c2:vec4f, rest:vec4f, color:vec4f, atten:vec4f
};
struct Params {
  counts:vec4u,
  grid:vec4f,
  physics:vec4f,
  grabTarget:vec4f,
  grabLocal:vec4f,
  materials:array<vec4f,3>,
  colors:array<vec4f,3>,
  attens:array<vec4f,3>
};
@group(0) @binding(8) var<uniform> params:Params;
const DOMAIN_MIN=vec3f(-0.21,0.0,-0.21);
const DOMAIN_MAX=vec3f(0.21,0.42,0.21);
const IDENTITY=mat3x3f(vec3f(1,0,0),vec3f(0,1,0),vec3f(0,0,1));
fn index3(q:vec3u)->u32{return q.x+params.counts.y*(q.y+params.counts.y*q.z);}
fn cell3(index:u32)->vec3u{let n=params.counts.y;return vec3u(index%n,(index/n)%n,index/(n*n));}
fn weights(f:vec3f)->mat3x3f{return mat3x3f(0.5*(vec3f(1.5)-f)*(vec3f(1.5)-f),vec3f(0.75)-(f-vec3f(1.0))*(f-vec3f(1.0)),0.5*(f-vec3f(0.5))*(f-vec3f(0.5)));}
fn outer(a:vec3f,b:vec3f)->mat3x3f{return mat3x3f(a*b.x,a*b.y,a*b.z);}
fn finite3(v:vec3f)->bool{return all(abs(v)<vec3f(1e15));}
fn finiteMatrix(m:mat3x3f)->bool{return finite3(m[0])&&finite3(m[1])&&finite3(m[2]);}
`;

/** Compressible Neo-Hookean gel and a viscous pressure law, with APIC affine transfers. */
export const MPM_WGSL =
  COMMON +
  /* wgsl */ `
struct GridIndex { head:atomic<i32>,activeFlag:atomic<u32>,bin:u32,node:u32 };
struct Transfer { a0:vec4f,a1:vec4f,a2:vec4f,momentumMass:vec4f };
@group(0) @binding(0) var<storage,read_write> particles:array<Particle>;
@group(0) @binding(1) var<storage,read_write> indices:array<GridIndex>;
@group(0) @binding(2) var<storage,read_write> gridVelocity:array<vec4f>;
@group(0) @binding(3) var<storage,read_write> stats:array<atomic<i32>>;
@group(0) @binding(4) var<storage,read_write> transfers:array<Transfer>;
@group(0) @binding(5) var<storage,read_write> links:array<i32>;
// This resource is bound only by the argument-writing pipeline, never during an indirect dispatch.
@group(0) @binding(7) var<storage,read_write> dispatchArgs:array<u32>;
const MAX_BIN_PARTICLES:u32=1024u;

fn fail(bit:i32){atomicOr(&stats[0],bit);}
fn failState(bit:i32,id:u32,j:f32,speed:f32,c:mat3x3f){
  if(atomicCompareExchangeWeak(&stats[10],0,1).exchanged){
    atomicStore(&stats[4],i32(id));atomicStore(&stats[5],i32(clamp(j,-1000.0,1000.0)*1000000.0));
    atomicStore(&stats[6],i32(clamp(speed,0.0,1000.0)*1000000.0));
    atomicStore(&stats[7],i32(clamp(length(c[0])+length(c[1])+length(c[2]),0.0,1000000.0)*1000.0));
    atomicStore(&stats[8],atomicLoad(&stats[2]));
  }
  fail(bit);
}
// Dispatch boundaries are global usage/synchronization scopes in a WebGPU compute pass.
// Clearing on GPU keeps every substep in one pass without changing its transfer order.
@compute @workgroup_size(64) fn clearGrid(@builtin(global_invocation_id) tid:vec3u){
  let id=tid.x;if(id>=params.counts.z){return;}
  atomicStore(&indices[id].head,-1);atomicStore(&indices[id].activeFlag,0u);
  if(id==0u){atomicStore(&stats[11],0);atomicStore(&stats[12],0);}
}
@compute @workgroup_size(64) fn prepareTransfer(@builtin(global_invocation_id) tid:vec3u){
  let id=tid.x;if(id>=params.counts.x||atomicLoad(&stats[0])!=0){return;}
  let p=particles[id];let h=params.grid.w;let dt=params.physics.x;
  let material=params.materials[u32(p.rest.w)];
  let F=mat3x3f(p.f0.xyz,p.f1.xyz,p.f2.xyz);let C=mat3x3f(p.c0.xyz,p.c1.xyz,p.c2.xyz);
  let J=determinant(F);
  if(!(J>0.18&&J<5.0)||!finiteMatrix(F)||!finiteMatrix(C)){failState(1,id,J,length(p.v.xyz),C);return;}
  var stress=material.x*(F*transpose(F)-IDENTITY)+material.y*log(J)*IDENTITY;
  if(material.w>0.5){stress=material.y*log(J)*IDENTITY+material.z*J*(C+transpose(C));}
  let affine=p.v.w*C-4.0*dt*p.x.w/(h*h)*stress;
  let xp=(p.x.xyz-params.grid.xyz)/h;let base=vec3i(floor(xp-vec3f(0.5)));let fx=xp-vec3f(base);
  if(any(base<vec3i(0))||any(base+vec3i(2)>=vec3i(i32(params.counts.y)))){fail(4);return;}
  transfers[id]=Transfer(vec4f(affine[0],fx.x),vec4f(affine[1],fx.y),vec4f(affine[2],fx.z),vec4f(p.v.w*p.v.xyz,p.v.w));
  let bin=index3(vec3u(base));let previous=atomicExchange(&indices[bin].head,i32(id));links[id]=previous;
  if(previous==-1){let slot=atomicAdd(&stats[11],1);indices[u32(slot)].bin=bin;}
}

@compute @workgroup_size(1) fn writeActiveDispatch(){
  let healthy=atomicLoad(&stats[0])==0;
  dispatchArgs[0]=select(0u,(u32(atomicLoad(&stats[12]))+63u)/64u,healthy);dispatchArgs[1]=1u;dispatchArgs[2]=1u;dispatchArgs[3]=0u;
}

@compute @workgroup_size(64) fn activateNodes(@builtin(global_invocation_id) tid:vec3u){
  if(tid.x>=u32(atomicLoad(&stats[11]))||atomicLoad(&stats[0])!=0){return;}
  let base=cell3(indices[tid.x].bin);
  for(var x=0u;x<3u;x++){for(var y=0u;y<3u;y++){for(var z=0u;z<3u;z++){
    let node=index3(base+vec3u(x,y,z));
    if(atomicExchange(&indices[node].activeFlag,1u)==0u){let slot=atomicAdd(&stats[12],1);indices[u32(slot)].node=node;}
  }}}
}

@compute @workgroup_size(64) fn gatherGrid(@builtin(global_invocation_id) tid:vec3u){
  if(tid.x>=u32(atomicLoad(&stats[12]))||atomicLoad(&stats[0])!=0){return;}
  let id=indices[tid.x].node;let node=vec3i(cell3(id));var sum=vec4i(0);
  for(var x=0u;x<3u;x++){for(var y=0u;y<3u;y++){for(var z=0u;z<3u;z++){
    let delta=vec3u(x,y,z);let base=node-vec3i(delta);if(any(base<vec3i(0))){continue;}
    var particle=atomicLoad(&indices[index3(vec3u(base))].head);var visited=0u;
    loop {
      if(particle<0){break;}
      if(u32(particle)>=params.counts.x||visited>=MAX_BIN_PARTICLES){fail(32);return;}
      visited++;let transfer=transfers[u32(particle)];let mass=transfer.momentumMass.w;
      let fx=vec3f(transfer.a0.w,transfer.a1.w,transfer.a2.w);let w=weights(fx);
      let weight=w[x].x*w[y].y*w[z].z;
      let displacement=(vec3f(delta)-fx)*params.grid.w;
      let momentum=transfer.momentumMass.xyz+mat3x3f(transfer.a0.xyz,transfer.a1.xyz,transfer.a2.xyz)*displacement;
      if(!finite3(momentum)||any(abs(momentum)>vec3f(16.0*mass))){
        let p=particles[u32(particle)];failState(2,u32(particle),determinant(mat3x3f(p.f0.xyz,p.f1.xyz,p.f2.xyz)),length(p.v.xyz),mat3x3f(p.c0.xyz,p.c1.xyz,p.c2.xyz));return;
      }
      // Preserve the old fixed-point rounding PER contribution, before the local integer sum.
      let scale=params.physics.z*weight;
      sum+=vec4i(vec3i(round(momentum*scale)),i32(round(mass*scale)));
      particle=links[u32(particle)];
    }
  }}}
  let m=f32(sum.w);if(m<=0.0){gridVelocity[id]=vec4f(0.0);return;}
  var velocity=vec3f(sum.xyz)/m;
  let dt=params.physics.x;velocity.y-=params.physics.y*dt;
  let p=params.grid.xyz+vec3f(cell3(id))*params.grid.w;let margin=params.grid.w*0.5;
  for(var axis=0u;axis<3u;axis++){
    if(p[axis]<DOMAIN_MIN[axis]+margin&&velocity[axis]<0.0){velocity[axis]=0.0;}
    if(p[axis]>DOMAIN_MAX[axis]-margin&&velocity[axis]>0.0){velocity[axis]=0.0;}
  }
  if(p.y<margin){velocity.x*=exp(-8.0*dt);velocity.z*=exp(-8.0*dt);}
  gridVelocity[id]=vec4f(velocity,m/params.physics.z);
}

@compute @workgroup_size(64) fn g2p(@builtin(global_invocation_id) tid:vec3u){
  let id=tid.x;if(id>=params.counts.x||atomicLoad(&stats[0])!=0){return;}
  var p=particles[id];let h=params.grid.w;let dt=params.physics.x;
  let xp=(p.x.xyz-params.grid.xyz)/h;let base=vec3i(floor(xp-vec3f(0.5)));let fx=xp-vec3f(base);
  let w=weights(fx);var velocity=vec3f(0.0);var C=mat3x3f(vec3f(0.0),vec3f(0.0),vec3f(0.0));
  for(var x=0u;x<3u;x++){for(var y=0u;y<3u;y++){for(var z=0u;z<3u;z++){
    let node=base+vec3i(i32(x),i32(y),i32(z));
    if(any(node<vec3i(0))||any(node>=vec3i(i32(params.counts.y)))){fail(4);continue;}
    let weight=w[x].x*w[y].y*w[z].z;let gv=gridVelocity[index3(vec3u(node))].xyz;
    let displacement=(vec3f(f32(x),f32(y),f32(z))-fx)*h;
    velocity+=weight*gv;C+=4.0*weight/(h*h)*outer(gv,displacement);
  }}}
  if(params.counts.w==u32(p.rest.w)+1u){
    let restOffset=p.rest.xyz-params.grabLocal.xyz;
    let weight=exp(-dot(restOffset,restOffset)/(2.0*params.grabTarget.w*params.grabTarget.w));
    let desired=params.grabTarget.xyz+restOffset;
    var acceleration=(desired-p.x.xyz)*params.grabLocal.w-velocity*8.0;
    acceleration*=min(1.0,8.0/max(length(acceleration),0.00001));
    velocity+=acceleration*dt*weight;
  }
  velocity*=exp(-0.18*dt);
  let material=params.materials[u32(p.rest.w)];
  let oldF=mat3x3f(p.f0.xyz,p.f1.xyz,p.f2.xyz);var F=(IDENTITY+dt*C)*oldF;
  let J=determinant(F);
  if(!finite3(velocity)||length(velocity)>3.0||!finiteMatrix(F)||!(J>0.18&&J<5.0)){failState(1,id,J,length(velocity),C);return;}
  if(material.w>0.5){F=pow(J,1.0/3.0)*IDENTITY;}
  var position=p.x.xyz+velocity*dt;
  if(position.x<DOMAIN_MIN.x+h||position.z<DOMAIN_MIN.z+h||any(position>DOMAIN_MAX-vec3f(h))){atomicAdd(&stats[1],1);}
  // Physical domain collision, explicitly distinct from initial-placement validation.
  for(var axis=0u;axis<3u;axis++){
    if(position[axis]<DOMAIN_MIN[axis]){position[axis]=DOMAIN_MIN[axis];velocity[axis]=max(0.0,velocity[axis]);}
    if(position[axis]>DOMAIN_MAX[axis]){position[axis]=DOMAIN_MAX[axis];velocity[axis]=min(0.0,velocity[axis]);}
  }
  p.x=vec4f(position,p.x.w);p.v=vec4f(velocity,p.v.w);
  p.f0=vec4f(F[0],0.0);p.f1=vec4f(F[1],0.0);p.f2=vec4f(F[2],0.0);
  p.c0=vec4f(C[0],0.0);p.c1=vec4f(C[1],0.0);p.c2=vec4f(C[2],0.0);
  p.color=params.colors[u32(p.rest.w)];p.atten=params.attens[u32(p.rest.w)];particles[id]=p;
}

@compute @workgroup_size(1) fn finishStep(){if(atomicLoad(&stats[0])==0){atomicAdd(&stats[2],1);}}

@compute @workgroup_size(1) fn resetStats(){
  for(var object=0u;object<3u;object++){
    let o=16u+object*12u;
    for(var c=0u;c<4u;c++){atomicStore(&stats[o+c],0);}
    for(var c=0u;c<3u;c++){atomicStore(&stats[o+4u+c],2147483647);atomicStore(&stats[o+8u+c],-2147483647);}
  }
}
@compute @workgroup_size(64) fn collectStats(@builtin(global_invocation_id) tid:vec3u){
  let id=tid.x;if(id>=params.counts.x){return;}let p=particles[id];let o=16u+u32(p.rest.w)*12u;
  for(var axis=0u;axis<3u;axis++){
    atomicAdd(&stats[o+axis],i32(round(p.x[axis]*10000.0)));
    atomicMin(&stats[o+4u+axis],i32(round(p.x[axis]*1000000.0)));
    atomicMax(&stats[o+8u+axis],i32(round(p.x[axis]*1000000.0)));
  }
  atomicAdd(&stats[o+3u],1);
}
`;

export const DENSITY_WGSL =
  COMMON +
  /* wgsl */ `
struct DensityAccum { density:atomic<i32>,r:atomic<i32>,g:atomic<i32>,b:atomic<i32>,ar:atomic<i32>,ag:atomic<i32>,ab:atomic<i32> };
struct FieldSample { colorDensity:vec4f, attenuation:vec4f };
@group(0) @binding(0) var<storage,read> particles:array<Particle>;
@group(0) @binding(1) var<storage,read_write> raw:array<DensityAccum>;
@group(0) @binding(2) var<storage,read_write> field:array<FieldSample>;
@group(0) @binding(3) var<storage,read_write> stats:array<atomic<i32>>;
@compute @workgroup_size(64) fn scatterDensity(@builtin(global_invocation_id) tid:vec3u){
  let id=tid.x;if(id>=params.counts.x){return;}let p=particles[id];let h=params.grid.w;
  let xp=(p.x.xyz-params.grid.xyz)/h;let base=vec3i(floor(xp-vec3f(0.5)));let fx=xp-vec3f(base);let w=weights(fx);
  let color=params.colors[u32(p.rest.w)].xyz;let attenuation=params.attens[u32(p.rest.w)].xyz;
  for(var x=0u;x<3u;x++){for(var y=0u;y<3u;y++){for(var z=0u;z<3u;z++){
    let node=base+vec3i(i32(x),i32(y),i32(z));if(any(node<vec3i(0))||any(node>=vec3i(i32(params.counts.y)))){continue;}
    let weight=w[x].x*w[y].y*w[z].z*p.x.w/(h*h*h)*params.physics.w;
    let index=index3(vec3u(node));
    atomicAdd(&raw[index].density,i32(round(weight)));
    atomicAdd(&raw[index].r,i32(round(weight*color.x)));atomicAdd(&raw[index].g,i32(round(weight*color.y)));atomicAdd(&raw[index].b,i32(round(weight*color.z)));
    atomicAdd(&raw[index].ar,i32(round(weight*attenuation.x)));atomicAdd(&raw[index].ag,i32(round(weight*attenuation.y)));atomicAdd(&raw[index].ab,i32(round(weight*attenuation.z)));
  }}}
}
@compute @workgroup_size(64) fn resolveDensity(@builtin(global_invocation_id) tid:vec3u){
  let id=tid.x;if(id>=params.counts.z){return;}let density=f32(atomicLoad(&raw[id].density));
  if(density<0.0){atomicOr(&stats[0],8);}
  let divisor=max(1.0,density);
  let color=vec3f(f32(atomicLoad(&raw[id].r)),f32(atomicLoad(&raw[id].g)),f32(atomicLoad(&raw[id].b)))/divisor;
  let attenuation=vec3f(f32(atomicLoad(&raw[id].ar)),f32(atomicLoad(&raw[id].ag)),f32(atomicLoad(&raw[id].ab)))/divisor;
  field[id]=FieldSample(vec4f(color,density/params.physics.w),vec4f(attenuation,1.0));
}
`;

export function makeSurfaceWGSL(capacity: number): string {
  return (
    COMMON +
    /* wgsl */ `
const CAPACITY:u32=${capacity}u;
const ISO:f32=0.40;
struct FieldSample { colorDensity:vec4f, attenuation:vec4f };
struct Draw { count:atomic<u32>,instances:u32,first:u32,firstInstance:u32,overflow:atomic<u32>,padding0:u32,padding1:u32,padding2:u32 };
@group(0) @binding(0) var<storage,read> field:array<FieldSample>;
@group(0) @binding(1) var<storage,read> table:array<i32>;
@group(0) @binding(2) var<storage,read_write> positions:array<vec4f>;
@group(0) @binding(3) var<storage,read_write> normals:array<vec4f>;
@group(0) @binding(4) var<storage,read_write> colors:array<vec4f>;
@group(0) @binding(5) var<storage,read_write> attens:array<vec4f>;
@group(0) @binding(6) var<storage,read_write> draw:Draw;
@group(0) @binding(7) var<storage,read_write> stats:array<atomic<i32>>;
const CORNERS=array<vec3u,8>(vec3u(0,0,0),vec3u(1,0,0),vec3u(1,0,1),vec3u(0,0,1),vec3u(0,1,0),vec3u(1,1,0),vec3u(1,1,1),vec3u(0,1,1));
const EDGES=array<vec2u,12>(vec2u(0,1),vec2u(1,2),vec2u(2,3),vec2u(3,0),vec2u(4,5),vec2u(5,6),vec2u(6,7),vec2u(7,4),vec2u(0,4),vec2u(1,5),vec2u(2,6),vec2u(3,7));
fn density(q:vec3u)->f32{return field[index3(min(q,vec3u(params.counts.y-1u)))].colorDensity.w;}
fn gradient(q:vec3u)->vec3f{
  let lo=max(vec3i(q)-vec3i(1),vec3i(0));let hi=min(q+vec3u(1),vec3u(params.counts.y-1u));
  return vec3f(density(vec3u(u32(lo.x),q.y,q.z))-density(vec3u(hi.x,q.y,q.z)),density(vec3u(q.x,u32(lo.y),q.z))-density(vec3u(q.x,hi.y,q.z)),density(vec3u(q.x,q.y,u32(lo.z)))-density(vec3u(q.x,q.y,hi.z)));
}
fn chord(p:vec3f,n:vec3f)->f32{
  var depth=params.grid.w;
  for(var i=1u;i<16u;i++){
    let q=vec3i(round((p-n*depth-params.grid.xyz)/params.grid.w));
    if(any(q<vec3i(0))||any(q>=vec3i(i32(params.counts.y)))){break;}
    if(density(vec3u(q))<ISO*0.8){break;}depth+=params.grid.w;
  }
  return clamp(depth,0.001,0.09);
}
@compute @workgroup_size(1) fn resetDraw(){atomicStore(&draw.count,0u);atomicStore(&draw.overflow,0u);draw.instances=1u;draw.first=0u;draw.firstInstance=0u;}
@compute @workgroup_size(64) fn polygonize(@builtin(global_invocation_id) tid:vec3u){
  let side=params.counts.y-1u;if(tid.x>=side*side*side){return;}
  let q=vec3u(tid.x%side,(tid.x/side)%side,tid.x/(side*side));
  var values:array<f32,8>;var cube=0u;
  for(var i=0u;i<8u;i++){values[i]=ISO-density(q+CORNERS[i]);if(values[i]<0.0){cube|=1u<<i;}}
  if(cube==0u||cube==255u){return;}
  for(var t=0u;t<15u;t+=3u){if(table[cube*16u+t]<0){break;}
    let start=atomicAdd(&draw.count,3u);if(start+3u>CAPACITY){atomicStore(&draw.overflow,1u);atomicOr(&stats[0],16);continue;}
    for(var v=0u;v<3u;v++){
      let edge=EDGES[u32(table[cube*16u+t+v])];let qa=q+CORNERS[edge.x];let qb=q+CORNERS[edge.y];
      let denom=values[edge.y]-values[edge.x];let fraction=clamp(select(-values[edge.x]/denom,0.5,abs(denom)<1e-8),0.0,1.0);
      let p=params.grid.xyz+mix(vec3f(qa),vec3f(qb),fraction)*params.grid.w;
      let rawNormal=mix(gradient(qa),gradient(qb),fraction);let n=rawNormal/max(length(rawNormal),1e-8);
      let a=field[index3(qa)];let b=field[index3(qb)];let at=start+v;
      let depth=chord(p,n);
      positions[at]=vec4f(p,1.0);normals[at]=vec4f(n,depth);
      let opticalMass=max(mix(a.colorDensity.w,b.colorDensity.w,fraction),1e-8);
      colors[at]=vec4f(mix(a.colorDensity.xyz*a.colorDensity.w,b.colorDensity.xyz*b.colorDensity.w,fraction)/opticalMass,1.0);
      attens[at]=vec4f(mix(a.attenuation.xyz*a.colorDensity.w,b.attenuation.xyz*b.colorDensity.w,fraction)/opticalMass,depth);
    }
  }
}
@compute @workgroup_size(1) fn finalizeDraw(){atomicMin(&draw.count,CAPACITY);}
`
  );
}
