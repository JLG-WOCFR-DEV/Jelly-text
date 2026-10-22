import {review,assert,state} from './review-012-helpers.mjs';
import {freshVillage} from './village-review-kit.mjs';
import {walkTownTo} from './town-review-kit.mjs';
import {createVillageDocument} from '../src/app/scene.ts';
import {dailyPickups} from '../src/village/items.ts';
import {NavGrid} from '../src/village/navgrid.ts';
import {TOWN_SCALE as K} from '../src/physics/town-layout.ts';
await review('village-keyboard',async({browser,base,report,shot})=>{
 const doc=createVillageDocument(),day='2026-10-22',nav=new NavGrid(doc),items=dailyPickups(day,doc);doc.objects[0].position=[items[0].x,.22,items[0].z];const page=await freshVillage(browser,base,report,{doc});
 await page.keyboard.press('ArrowUp');await page.keyboard.up('ArrowUp');report.walks=[];const remaining=[...items];
 for(let n=0;n<5;n++){
  const [x,,z]=(await state(page)).mascot.split(',').map(Number),routes=remaining.map(item=>({item,path:nav.path({x,z},{x:item.x,z:item.z})})).filter(r=>r.path.length).sort((a,b)=>a.path.length-b.path.length),next=routes[0];assert(next,'reachable pickup path');
  for(const p of next.path){const trace=[];await walkTownTo(page,[p.x/K,p.z/K],{maxSteps:100,tolerance:.013,hopOverObstacles:true,trace});report.walks.push({to:p,last:trace.at(-1)});}
  await page.getByTestId('village-target').filter({hasText:'Ramasser'}).waitFor();await page.keyboard.press('e');remaining.splice(remaining.indexOf(next.item),1);await page.waitForTimeout(100);assert(Number((await state(page)).villagePickups)===15-n,'five pickups using continuous real keyboard walking');
 }
 await page.keyboard.press('i');await shot(page,'01-cinq-trouvailles-au-clavier');await page.getByTestId('village-drop-0').focus();await page.keyboard.press('Enter');await page.keyboard.press('Escape');await page.getByTestId('village-target').filter({hasText:'Ramasser'}).waitFor();await page.keyboard.press('Enter');await shot(page,'02-jete-et-repris-au-clavier');
});
