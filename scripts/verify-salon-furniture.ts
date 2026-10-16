import { JellyWorld } from "../src/physics/world.ts";
import { sceneSolids } from "../src/physics/scene-solids.ts";
import { createDefaultDocument } from "../src/app/scene.ts";
import { bodyHalfHeight } from "../src/sdf/field.ts";
import { PHYS } from "../src/constants.ts";

let assertions=0;
function assert(ok:unknown,message:string):void{assertions++;if(!ok)throw new Error(message);}
const scene=createDefaultDocument();scene.objects=[];scene.floor="salon";
function fixture(x:number,z:number){
 const world=new JellyWorld(),body=world.spawnBlob("blueberry",true);body.mascot=true;body.config.fusionMode="off";body.cage=body.makeCage();body.px=x;body.pz=z;body.py=.32;
 world.solids=sceneSolids(scene);return {world,body};
}
for(const [name,x,z,top] of [["assise",-.125,-.24,.101],["accoudoir",-.226,-.24,.142],["dossier",-.03,-.359,.196],["table",.26,-.24,.094]] as const){
 const {world,body}=fixture(x,z);for(let i=0;i<720;i++)world.step(null,false);
 const bottom=body.py-bodyHalfHeight(body.toSample());
 assert(Math.abs(bottom-top)<.006,`${name}: expected support at ${top}, observed ${bottom}`);
 assert(world.grounded(body),`${name}: body can rest on the furniture`);
 const before=body.py;for(let i=0;i<240;i++)world.step(null,false);assert(Math.abs(body.py-before)<.002,`${name}: stable support without sinking`);
}
for(const floor of ["wood","plain","pool","ceramic"] as const)assert(sceneSolids({...scene,floor}).length===0,`${floor}: no invisible salon furniture`);
function jump(){
 const {world,body}=fixture(-.125,-.145);body.py=bodyHalfHeight(body.toSample());body.vz=-.22;body.config.adhesion=0;body.control={x:0,z:-1,running:true,jump:true};
 let peak=body.py,climbed=false;
 for(let i=0;i<720;i++){if(i===110)body.control={x:0,z:0,running:false,jump:false};world.step(null,false);peak=Math.max(peak,body.py);climbed||=!!body.climbing;}
 return {pose:[body.px,body.py,body.pz],peak,climbed,grounded:world.grounded(body),bottom:body.py-bodyHalfHeight(body.toSample())};
}
const a=jump(),b=jump();
assert(a.peak>.13&&!a.climbed,"jump reaches furniture without relying on wall climbing");
assert(a.grounded&&a.bottom>.07,"mascot lands above the floor on the furniture");
assert(JSON.stringify(a)===JSON.stringify(b),"fixed-step furniture trajectory repeats identically");
assert(PHYS.step===1/240,"test follows the production physical clock");
console.log(`verify-salon-furniture: ${assertions} assertions passed`,JSON.stringify(a));
