import {placement,PLACEMENT_STEP} from "../src/village/placement.ts";
import {createVillageDocument} from "../src/app/scene.ts";
import {TOWN,TOWN_SCALE as K} from "../src/physics/town-layout.ts";
let assertions=0;const assert=(v:unknown,m:string)=>{assertions++;if(!v)throw Error(m);};const doc=createVillageDocument();let valid=0;
for(let x=-1.2;x<=1.2;x+=PLACEMENT_STEP)for(let z=-.8;z<=.8;z+=PLACEMENT_STEP){const p=placement(doc,"bench",x,z);if(!p.reason)valid++;assert(Math.abs(p.position[0]/PLACEMENT_STEP-Math.round(p.position[0]/PLACEMENT_STEP))<1e-8,"grid snapped");}
assert(valid>20,"enough dry legal positions");assert(!!placement(doc,"bench",10,10).reason,"outside rejected");
for(const b of TOWN.buildings){const g=TOWN.fences.find(f=>f.house===b.id);assert(!!placement(doc,"bench",(g?.gateX??b.x)*K,(b.z+b.d/2+.035)*K).reason,"all door corridors reserved");}
for(const b of TOWN.bridges)assert(!!placement(doc,"bench",b.x*K,b.z*K).reason,"bridge protected");console.log(`verify-village-placement: ${assertions} assertions passed, ${valid} free cells`);
