import {dailyPickups,fallenCotton,dryPoint,putItem,takeItem,collect,ITEMS} from "../src/village/items.ts";
import {createVillageDocument} from "../src/app/scene.ts";
import {initialVillage} from "../src/village/store.ts";
let assertions=0;function assert(v:unknown,m:string){assertions++;if(!v)throw Error(m);}
const doc=createVillageDocument(),s=initialVillage(new Date(2026,9,22,10)),items=dailyPickups(s.day,doc);
const cotton=fallenCotton(s.day,doc,{"tree:6":1});assert(cotton.length>=1&&cotton.every(p=>dryPoint(doc,p.x,p.z)),"fallen cotton stays dry");assert(JSON.stringify(cotton)===JSON.stringify(fallenCotton(s.day,doc,JSON.parse(JSON.stringify({"tree:6":1})))),"daily flag reconstructs cotton after reload without saved positions");
assert(items.length===16,"sixteen daily pickups");assert(JSON.stringify(items)===JSON.stringify(dailyPickups(s.day,doc)),"deterministic positions");
assert(JSON.stringify(items)!==JSON.stringify(dailyPickups("2026-10-23",doc)),"new day changes positions");
for(const item of items)assert(dryPoint(doc,item.x,item.z,.023),"dry footprint outside solids");
assert(collect(s,items[0]!)&&!collect(s,items[0]!),"pickup is collected once");assert(s.collection[items[0]!.item]===s.day,"first find date recorded");
assert(putItem([{item:"sugar",quantity:9}],"sugar",3)?.map(p=>p.quantity).join()==="10,2","stacks of ten");
const full=Array.from({length:20},()=>({item:"sugar",quantity:10}));assert(putItem(full,"sugar")===null&&full[0]!.quantity===10,"full bag unchanged");
assert(takeItem([{item:"sugar",quantity:2}],"sugar",3)===null,"cannot remove missing quantity");
assert(takeItem([{item:"sugar",quantity:2}],"sugar",2)?.length===0,"empty slots reclaimed");
assert(ITEMS.length===33&&ITEMS.slice(-3).map(i=>i[0]).join(",")==="biscuit-leaf,leafstamp,frostlantern","original descriptions, herbarium and frost lantern are preserved");
console.log(`verify-village-items: ${assertions} assertions passed`);
