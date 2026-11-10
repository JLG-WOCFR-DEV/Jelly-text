// Plan 019, phase 3, lot 9: tools wear out. A watering can and a shovel at their last uses break, and the workshop makes a can again.
import {review,assert} from './review-012-helpers.mjs';
import {freshVillage,moveVillagePlayer,waitForVillageSave} from './village-review-kit.mjs';
import {createVillageDocument} from '../src/app/scene.ts';
import {initialVillage} from '#sim/store.ts';
import {dailyPickups} from '#sim/items.ts';
import {WATERING_CAN,plantId,plotKey} from '#sim/garden.ts';
import {durability} from '#sim/tools.ts';
import {gardenTiles,plotCenter} from '#world/garden.ts';
import {townIsland,levelAt} from '#world/island.ts';
import {TOWN,TOWN_SCALE as K} from '../src/physics/town-layout.ts';
await review('village-tools',async({browser,base,report,shot})=>{
 const doc=createVillageDocument(),date=new Date('2026-10-22T10:00:00+02:00'),island=townIsland(),tiles=gardenTiles(island),save=initialVillage(date);
 const open=(i,j)=>{for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=3;di++)if(!tiles.has(plotKey(i+di,j+dj))||levelAt(island,i+di,j+dj)!==1)return false;return true;};
 const first=[...tiles].map(k=>k.split(',').map(Number)).find(([i,j])=>open(i,j));assert(first,'a meadow bed');
 const a=plotKey(first[0],first[1]),b=plotKey(first[0]+2,first[1]),mint=plantId('mint','red');
 save.pockets=[{item:WATERING_CAN,quantity:1},{item:'shovel',quantity:1},{item:'sugar',quantity:2},{item:'dragee',quantity:1}];save.collected=dailyPickups(save.day,doc).map(p=>p.id);
 save.garden={version:1,day:save.day,plots:{[a]:{plant:mint,blooms:'2026-10-20'},[b]:{plant:mint,blooms:'2026-10-20'}}};
 // Two waterings and one dig from the end.
 save.tools={version:1,wear:{[WATERING_CAN]:durability(WATERING_CAN)-2,shovel:durability('shovel')-1},broken:{}};
 const page=await freshVillage(browser,base,report,{doc,date,save}),at=key=>plotCenter(island,key),said=text=>page.waitForFunction(t=>document.querySelector('[data-testid="announcer"]').textContent.includes(t),text,{timeout:15000});
 await moveVillagePlayer(page,at(a).x,at(a).z+.03);await page.getByTestId('village-target').filter({hasText:'Arroser'}).waitFor();await page.keyboard.press('e');
 let bag=await waitForVillageSave(page,s=>s.tools?.wear?.[WATERING_CAN]===durability(WATERING_CAN)-1);await said('plus qu’un seul usage');await shot(page,'01-dernier-usage',{announcement:await page.getByTestId('announcer').textContent()});
 // The last watering waters, then the can is gone.
 await moveVillagePlayer(page,at(b).x,at(b).z+.03);await page.getByTestId('village-target').filter({hasText:'Arroser'}).waitFor();await page.keyboard.press('e');
 bag=await waitForVillageSave(page,s=>!s.pockets.some(p=>p.item===WATERING_CAN));assert(bag.garden.plots[b].watered===save.day&&bag.tools.broken[WATERING_CAN]===1&&!(WATERING_CAN in bag.tools.wear),'the can watered, then broke');
 await said('hors d’usage');await shot(page,'02-arrosoir-casse',{announcement:await page.getByTestId('announcer').textContent()});
 // The shovel's last dig brings the plant in, then the shovel is gone too.
 await page.getByTestId('village-target').filter({hasText:'Déterrer'}).waitFor();await page.keyboard.press('e');
 bag=await waitForVillageSave(page,s=>!s.pockets.some(p=>p.item==='shovel'));assert(bag.pockets.some(p=>p.item===mint)&&!bag.garden.plots[b]&&bag.tools.broken.shovel===1,'the shovel dug the plant up, then broke');
 await said('Petite pelle');
 // Without the can, a plant offers nothing; the workshop makes a new one, with all its uses.
 await moveVillagePlayer(page,at(a).x,at(a).z+.03);await page.waitForTimeout(600);assert(await page.getByTestId('village-target').isHidden(),'no can, no shovel: nothing to do with a plant');
 const hall=TOWN.buildings.find(t=>t.id==='hall');await moveVillagePlayer(page,(hall.x+hall.w*.3)*K,(hall.z+hall.d/2+.04)*K);await page.getByTestId('village-target').filter({hasText:'Fabriquer'}).waitFor();await page.keyboard.press('e');
 await page.getByRole('button',{name:/Fabriquer · Arrosoir/}).click();
 bag=await waitForVillageSave(page,s=>s.pockets.some(p=>p.item===WATERING_CAN));assert(!(WATERING_CAN in bag.tools.wear)&&bag.tools.broken[WATERING_CAN]===1,'a can made again is new');
 await shot(page,'03-arrosoir-refait');report.broken=bag.tools.broken;
});
