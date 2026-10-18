import { JellyWorld } from "../src/physics/world.ts";
import { bodyHalfHeight } from "../src/sdf/field.ts";
import { readFileSync } from "node:fs";
let assertions=0;
const assert=(ok,text)=>{assertions++;if(!ok)throw new Error(text);};
function speed(level){
 const world=new JellyWorld(),body=world.spawnBlob("blueberry",true);
 body.mascot=true;body.mascotShape="ghost";body.cage=body.makeCage();body.px=body.pz=0;body.py=bodyHalfHeight(body.toSample());
 for(let i=0;i<120;i++)world.step(null,false);
 for(let i=0;i<180;i++){body.control={x:level,z:0,running:false,jump:false};world.step(null,false);}
 return Math.hypot(body.vx,body.vz);
}
const half=speed(.5),full=speed(1),ratio=full/half;
assert(half>0&&full>half*1.9,"the real unmodified physics preserves an analog amplitude");
const chrome=readFileSync('src/ui/chrome.ts','utf8'),runtime=readFileSync('src/runtime.ts','utf8');
assert(!/onExploreStick|onStick:/.test(chrome),"Chrome currently has no analog input port");
assert(!/onExploreStick|setStick\(/.test(runtime),"the runtime currently wires only boolean controls");
console.log(JSON.stringify({assertions,half,full,ratio,blocked:"Le raccord onStick exige chrome.ts et le montage des options du runtime, exclus du lot 2 ; le retour vibratoire des meubles exige onBodyEvent."}));
