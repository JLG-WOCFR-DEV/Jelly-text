import {TownLand} from '../src/graphics/town-land.ts';
import {daylight} from '../src/graphics/daylight.ts';
let assertions=0;function assert(ok:unknown,text:string){assertions++;if(!ok)throw new Error(text);}
const town=new TownLand('unused.glb'); town.group.visible=true;
town.setDaylight(daylight(23));
assert(town.nightEffects().pointLights===1&&town.nightEffects().lampPools===4,'normal night renders one point light and four pools');
town.setEco(true);
assert(town.nightEffects().pointLights===0&&town.nightEffects().lampPools===0,'Eco removes the point light and all pools from visibility');
assert(town.group.children.filter(n=>n.name==='town-lamp-glow').every(n=>n.visible),'Eco keeps the luminous lamp globes');
town.setEco(false);assert(town.nightEffects().pointLights===1&&town.nightEffects().lampPools===4,'leaving Eco restores the normal night effects');
town.setDaylight(daylight(13));assert(town.nightEffects().pointLights===0&&town.nightEffects().lampPools===0,'daytime submits none of the dark night effects');
town.dispose();town.dispose();assert(!town.group.children.length,'resources are removed exactly once');
console.log(`verify-town-eco: ${assertions} assertions passed`);
