import {NavGrid} from "../src/village/navgrid.ts";
import {createVillageDocument} from "../src/app/scene.ts";
const doc=createVillageDocument(),doors=doc.objects.filter(o=>o.villager);
search:for(const clearance of [.032,.030,.025,.020,.015])for(const x of [0,.01,.02,.03])for(const z of [0,.01,.02,.03]){
 const nav=new NavGrid(doc,{origin:{x,z},clearance}),reached=doors.map(o=>nav.path({x:-.18,z:-.135},{x:o.position[0],z:o.position[2]}).length>0);
 console.log(JSON.stringify({clearance,x,z,reached}));if(reached.every(Boolean))break search;
}
