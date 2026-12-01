import { BLOB_RADIUS, LETTER, MESH, SMOOTH } from "../constants.ts";
import { getGlyph } from "./glyphs.ts";
import { FLAVOR_OPTICS, type BodySample, type Tether } from "./field.ts";
import { mascotGelColor, mascotOpticalDiameter } from "./mascot-optics.ts";
import { MASCOT_DROP } from "./mascot-profile.ts";
import { mascotShapeCode, MASCOT_VARIANTS_WGSL } from "./mascot-shapes.ts";
import { BRICK_CELLS, MAX_BRICKS, bodyBounds, type Brick } from "./bricks.ts";
import { MAX_SURFACE_DENTS } from "../physics/dents.ts";

export const GPU_MAX_BODIES = 32,
  GPU_MAX_LINKS = 64,
  GPU_MAX_STROKES = 2048;
export const BODY_FLOATS = 64 + MAX_SURFACE_DENTS * 8,
  LINK_FLOATS = 24;
export const LINK_OFFSET = GPU_MAX_BODIES * BODY_FLOATS;
export const STROKE_OFFSET = LINK_OFFSET + GPU_MAX_LINKS * LINK_FLOATS;
export const BRICK_OFFSET = STROKE_OFFSET + GPU_MAX_STROKES * 8;
export const DIRTY_OFFSET = BRICK_OFFSET + MAX_BRICKS * 4;
export const MASK_OFFSET = DIRTY_OFFSET + MAX_BRICKS;
export const SCENE_FLOATS = MASK_OFFSET + MAX_BRICKS;
/** A brick only evaluates the bodies that can reach it. Beyond the sample halo (2 cells), the widest blend
 * and the inward optical chord of `writeVertex` (6 cm), a body adds exactly nothing: the polynomial
 * smooth-min returns the nearer distance unchanged and keeps its colour weight at 1. */
export const BRICK_REACH = MESH.cell * 2 + SMOOTH.kMax + 0.06;

/** Reused staging memory; positions/attributes never travel back from the GPU. */
export function packGpuScene(
  out: Float32Array,
  bodies: readonly BodySample[],
  links: readonly Tether[],
  active: readonly Brick[],
  dirty: readonly Brick[],
  cell: number = MESH.cell,
): void {
  if (bodies.length > GPU_MAX_BODIES || links.length > GPU_MAX_LINKS)
    throw new Error("Trop d’objets ou de ponts pour le budget de surface.");
  if (bodies.some((b) => (b.dents?.length ?? 0) > MAX_SURFACE_DENTS))
    throw new Error("Budget d’empreintes de contact dépassé.");
  let stroke = 0;
  bodies.forEach((b, i) => {
    const o = i * BODY_FLOATS,
      g = getGlyph(b.char),
      c = b.cage,
      h = LETTER.height * (b.geometry?.size ?? 1) * Math.max(0.04, b.scale * (1 - b.slurp * 0.88));
    out.fill(0, o, o + BODY_FLOATS);
    const optics = FLAVOR_OPTICS[b.flavor];
    out.set(
      [
        b.px,
        b.py,
        b.pz,
        h,
        Math.max(0.42, b.squash),
        b.radius,
        b.shapeBlend ?? SMOOTH.kMin + (SMOOTH.kMax - SMOOTH.kMin) * b.fusion,
        g.kind === "blob" ? (b.mascot ? 2 + mascotShapeCode(b.mascotShape) : 1) : 0,
        ...(b.mascot ? mascotGelColor(optics.color) : optics.color),
        stroke,
        ...optics.absorption,
        0,
        b.grabLocalX,
        b.grabLocalY,
        b.grabLocalZ,
        b.grabbing ? 1 : 0,
        b.grabDispX,
        b.grabDispY,
        b.grabDispZ,
        (LETTER.thick / 2 / LETTER.height) * (b.geometry?.thickness ?? 1),
        c?.halfX ?? 1,
        c?.halfY ?? 1,
        c?.halfZ ?? 1,
        c ? 1 : 0,
        (LETTER.round / LETTER.height) * (b.geometry?.roundness ?? 1),
        b.slurp,
        b.mascot ? (b.yaw ?? 0) : 0,
        b.mascot ? mascotOpticalDiameter(b) : 0,
      ],
      o,
    );
    if (c) for (let n = 0; n < 8; n++) out.set(c.displacements.slice(n * 3, n * 3 + 3), o + 32 + n * 4);
    // Keep live imprints first, including when one side has already recovered.
    b.dents
      ?.filter((dent) => dent.depth > 0)
      .forEach((dent, n) => out.set([...dent.point, dent.radius, ...dent.normal, dent.depth], o + 64 + n * 8));
    if (g.kind === "letter") {
      for (const s of g.capsules) {
        if (stroke >= GPU_MAX_STROKES) throw new Error("Budget de primitives dépassé.");
        out.set(
          [s.ax - g.width / 2, s.ay - 0.5, s.bx - g.width / 2, s.by - 0.5, s.r, 0, 0, 0],
          STROKE_OFFSET + stroke++ * 8,
        );
      }
      for (const s of g.dots) {
        if (stroke >= GPU_MAX_STROKES) throw new Error("Budget de primitives dépassé.");
        out.set(
          [s.x - g.width / 2, s.y - 0.5, s.x - g.width / 2, s.y - 0.5, s.r, 0, 0, 0],
          STROKE_OFFSET + stroke++ * 8,
        );
      }
    }
    out[o + 15] = stroke - out[o + 11]!;
  });
  const byId = new Map(bodies.map((b) => [b.id, b]));
  links.forEach((t, i) => {
    const a = FLAVOR_OPTICS[t.flavorA],
      b = FLAVOR_OPTICS[t.flavorB],
      ba = byId.get(t.a),
      bb = byId.get(t.b);
    const ma = ba?.mascot ? 1 : 0,
      mb = bb?.mascot ? 1 : 0;
    out.set(
      [
        t.ax,
        t.ay,
        t.az,
        t.radius,
        t.bx,
        t.by,
        t.bz,
        t.blend ?? t.radius * 1.8 + SMOOTH.kMin,
        ...(ma ? mascotGelColor(a.color) : a.color),
        ma,
        ...a.absorption,
        ma ? mascotOpticalDiameter(ba!) : 0,
        ...(mb ? mascotGelColor(b.color) : b.color),
        mb,
        ...b.absorption,
        mb ? mascotOpticalDiameter(bb!) : 0,
      ],
      LINK_OFFSET + i * LINK_FLOATS,
    );
  });
  out.fill(0, BRICK_OFFSET, DIRTY_OFFSET);
  active.forEach((b) => out.set([...b.origin, 1], BRICK_OFFSET + b.slot * 4));
  dirty.forEach((b, i) => {
    out[DIRTY_OFFSET + i] = b.slot;
  });
  // One bit per body (GPU_MAX_BODIES = 32): which bodies each active brick evaluates.
  const masks = new Uint32Array(out.buffer, out.byteOffset + MASK_OFFSET * 4, MAX_BRICKS);
  masks.fill(0);
  const boxes = bodies.map(bodyBounds),
    size = cell * BRICK_CELLS;
  for (const brick of active) {
    let mask = 0;
    boxes.forEach((box, i) => {
      const near = [0, 1, 2].every(
        (k) => box.max[k]! + BRICK_REACH >= brick.origin[k]! && box.min[k]! - BRICK_REACH <= brick.origin[k]! + size,
      );
      if (near) mask |= 1 << i;
    });
    masks[brick.slot] = mask >>> 0;
  }
}

export const FIELD_WGSL = /* wgsl */ `
struct Dent { point:vec4f, normal:vec4f };
struct Body { position:vec4f, shape:vec4f, color:vec4f, atten:vec4f, grabPoint:vec4f, grab:vec4f, cage:vec4f, extra:vec4f, offsets:array<vec4f,8>, dents:array<Dent,${MAX_SURFACE_DENTS}> };
struct Link { a:vec4f, b:vec4f, colorA:vec4f, attenA:vec4f, colorB:vec4f, attenB:vec4f };
struct Stroke { ends:vec4f, info:vec4f };
struct SceneData { bodies:array<Body,${GPU_MAX_BODIES}>, links:array<Link,${GPU_MAX_LINKS}>, strokes:array<Stroke,${GPU_MAX_STROKES}>, bricks:array<vec4f,${MAX_BRICKS}>, dirty:array<f32,${MAX_BRICKS}>, masks:array<u32,${MAX_BRICKS}> };
struct Params { bodies:u32, links:u32, dirty:u32, revision:u32, cell:f32, refine:u32, unused:vec2u };
@group(0) @binding(0) var<storage,read> scene:SceneData;
@group(0) @binding(8) var<uniform> params:Params;
fn blendDistance(a:f32,b:f32,k:f32)->vec2f {
  if(k<0.000001){return vec2f(min(a,b),select(0.0,1.0,a<b));}
  let h=clamp(0.5+0.5*(b-a)/k,0.0,1.0);
  return vec2f(mix(b,a,h)-k*h*(1.0-h),h);
}
fn dentDelta(p:vec3f,b:Body)->vec3f {
  var delta=vec3f(0.0);
  for(var j=0u;j<${MAX_SURFACE_DENTS}u;j++){
    let dent=b.dents[j];
    if(dent.normal.w<=0.0){continue;}
    let q=p-dent.point.xyz;let r2=max(0.00000001,dent.point.w*dent.point.w);
    let weight=exp(-dot(q,q)/(2.0*r2));
    let bulge=0.14*dent.normal.w/dent.point.w*(1.0-weight)*exp(-dot(p,p)/(6.0*r2));
    delta+=dent.normal.xyz*dent.normal.w*weight+(p-dent.normal.xyz*dot(p,dent.normal.xyz))*bulge;
  }
  return delta;
}
${MASCOT_VARIANTS_WGSL}
fn bodyDistance(p:vec3f,index:u32)->f32 {
  let b=scene.bodies[index];
  if(b.extra.y>=0.98){return 1000.0;}
  var world=p-b.position.xyz;
  let yaw=b.extra.z;
  if(abs(yaw)>0.0001){
    let cy=cos(yaw);
    let syaw=sin(yaw);
    world=vec3f(world.x*cy-world.z*syaw,world.y,world.x*syaw+world.z*cy);
  }
  let sy=b.shape.x;
  var p0=world*vec3f(sqrt(sy),1.0/sy,sqrt(sy));
  if(b.dents[0].normal.w>0.0){
    let original=p0;var contactPoint=p0;
    for(var it=0u;it<6u;it++){contactPoint=original-dentDelta(contactPoint,b);}
    p0=contactPoint;
  }
  var q=p0;
  if(b.cage.w>0.5){
    for(var it=0u;it<3u;it++) {
      let t=clamp(q/(2.0*b.cage.xyz)+vec3f(0.5),vec3f(0.0),vec3f(1.0));
      var d=vec3f(0.0);
      for(var j=0u;j<8u;j++) {
        let w=select(1.0-t.x,t.x,(j&1u)!=0u)*select(1.0-t.y,t.y,(j&2u)!=0u)*select(1.0-t.z,t.z,(j&4u)!=0u);
        d+=b.offsets[j].xyz*w;
      }
      q=p0-d;
    }
  }else if(b.grabPoint.w>0.5){
    let delta=q-b.grabPoint.xyz;
    q-=b.grab.xyz*exp(-dot(delta,delta)/max(0.000001,2.0*pow(b.shape.y*0.85,2.0)));
  }
  q/=b.position.w;
  if(b.shape.w>2.5){return mascotVariant(q,u32(b.shape.w)-2u)*b.position.w;}
  if(b.shape.w>1.5){
    let R=${MASCOT_DROP.radius};
    let ny=q.y/R;
    let taper=max(${MASCOT_DROP.taperMin},1.0-${MASCOT_DROP.taper}*(0.5*(ny+sqrt(ny*ny+0.04))));
    let dropP=vec3f(q.x/taper,q.y-${MASCOT_DROP.lift}*R,q.z/taper);
    let rad=vec3f(R*${MASCOT_DROP.rx},R*${MASCOT_DROP.ry},R*${MASCOT_DROP.rx});
    let k0=length(dropP/rad);
    let k1=length(dropP/(rad*rad));
    let d=select(-min(rad.x,min(rad.y,rad.z)),k0*(k0-1.0)/k1,k1>=0.000000000001);
    return d*b.position.w;
  }
  if(b.shape.w>0.5){return (length(q)-${BLOB_RADIUS / LETTER.height})*b.position.w;}
  var d=1000.0;
  let start=u32(b.color.w);let count=u32(b.atten.w);
  for(var j=0u;j<count;j++) {
    let s=scene.strokes[start+j];let a=s.ends.xy;let ba=s.ends.zw-a;
    let t=clamp(dot(q.xy-a,ba)/max(dot(ba,ba),0.0000001),0.0,1.0);
    d=min(d,length(q.xy-a-ba*t)-s.info.x);
  }
  let dz=abs(q.z)-max(0.0,b.grab.w-b.extra.x);
  let result=length(max(vec2f(d,dz),vec2f(0.0)))+min(max(d,dz),0.0)-b.extra.x;
  return result*b.position.w;
}
fn linkDistance(p:vec3f,index:u32)->vec2f {
  let t=scene.links[index];let ba=t.b.xyz-t.a.xyz;
  let h=clamp(dot(p-t.a.xyz,ba)/max(dot(ba,ba),0.00000001),0.0,1.0);
  return vec2f(length(p-t.a.xyz-ba*h)-t.a.w,h);
}
fn distanceField(p:vec3f)->f32 {
  var d=1000.0;
  for(var i=0u;i<params.bodies;i++){let b=scene.bodies[i];d=blendDistance(d,bodyDistance(p,i),b.shape.z).x;}
  for(var i=0u;i<params.links;i++){d=blendDistance(d,linkDistance(p,i).x,scene.links[i].b.w).x;}
  return d;
}
// Same union, restricted to the bodies of one brick (scene.masks): identical where the brick is meshed.
fn distanceFieldIn(p:vec3f,mask:u32)->f32 {
  var d=1000.0;
  for(var i=0u;i<params.bodies;i++){if(((mask>>i)&1u)==0u){continue;}let b=scene.bodies[i];d=blendDistance(d,bodyDistance(p,i),b.shape.z).x;}
  for(var i=0u;i<params.links;i++){d=blendDistance(d,linkDistance(p,i).x,scene.links[i].b.w).x;}
  return d;
}
struct Optics { color:vec3f, atten:vec3f, mascot:f32, diameter:f32 };
fn opticalField(p:vec3f)->Optics {return opticalFieldIn(p,0xffffffffu);}
fn opticalFieldIn(p:vec3f,mask:u32)->Optics {
  var d=1000.0;var c=vec3f(1.0);var a=vec3f(1.0);var mascot=0.0;var diameter=0.0;
  for(var i=0u;i<params.bodies;i++) {
    if(((mask>>i)&1u)==0u){continue;}
    let b=scene.bodies[i];let v=blendDistance(d,bodyDistance(p,i),b.shape.z);d=v.x;c=mix(b.color.xyz,c,v.y);a=mix(b.atten.xyz,a,v.y);
    mascot=mix(select(0.0,1.0,b.shape.w>1.5),mascot,v.y);diameter=mix(b.extra.w,diameter,v.y);
  }
  for(var i=0u;i<params.links;i++) {
    let t=scene.links[i];let ld=linkDistance(p,i);let v=blendDistance(d,ld.x,t.b.w);d=v.x;
    c=mix(mix(t.colorA.xyz,t.colorB.xyz,ld.y),c,v.y);a=mix(mix(t.attenA.xyz,t.attenB.xyz,ld.y),a,v.y);
    mascot=mix(mix(t.colorA.w,t.colorB.w,ld.y),mascot,v.y);diameter=mix(mix(t.attenA.w,t.attenB.w,ld.y),diameter,v.y);
  }
  return Optics(c,a,mascot,diameter);
}
`;
