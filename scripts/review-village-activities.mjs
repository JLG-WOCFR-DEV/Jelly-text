import {review,assert,state} from './review-012-helpers.mjs';
import {freshVillage,moveVillagePlayer} from './village-review-kit.mjs';
import {createVillageDocument} from '../src/app/scene.ts';
import {initialVillage} from '../src/village/store.ts';
import {dailyPickups,dryPoint} from '../src/village/items.ts';
import {hash} from '../src/village/clock.ts';
import {TOWN,TOWN_SCALE as K} from '../src/physics/town-layout.ts';
import {setVillageDate} from './village-date-clock.mjs';
await review('village-activities',async({browser,base,report,shot})=>{
 const doc=createVillageDocument(),tree=TOWN.trees[6];let date,save,marker;
 const clear=p=>!TOWN.trees.some(t=>Math.hypot(p.x-t[0]*K,p.z-t[1]*K)<.13)&&!TOWN.buildings.filter(b=>['hall','bakery','patisserie'].includes(b.id)).some(b=>Math.hypot(p.x-(b.x+b.w*.3)*K,p.z-(b.z+b.d/2+.04)*K)<.2);
 for(let d=22;d<=31;d++){date=new Date(2026,9,d,10);save=initialVillage(date);const items=dailyPickups(save.day,doc);marker=items[hash(save.day)%items.length];if(clear(marker))break;}
 save.pockets=[{item:'rod',quantity:1},{item:'net',quantity:1},{item:'shovel',quantity:1}];save.collected=dailyPickups(save.day,doc).map(p=>p.id);doc.objects[0].position=[tree[0]*K+.09,.22,tree[1]*K];
 const page=await freshVillage(browser,base,report,{doc,date,save});await page.getByTestId('tool-explore').click();await page.getByTestId('village-target').filter({hasText:'Secouer'}).waitFor();await page.keyboard.press('e');await page.waitForTimeout(250);assert(Number((await state(page)).villagePickups)>=1,'cotton fell from tree');await shot(page,'01-arbre-secoue');
 await moveVillagePlayer(page,.16*K,-.02*K-.065);await page.getByTestId('village-target').filter({hasText:'Pêcher'}).waitFor();await page.keyboard.press('e');await page.waitForFunction(()=>document.querySelector('canvas[data-engine]').dataset.villageFishing==='bite');await page.keyboard.press('e');await page.waitForTimeout(300);await shot(page,'02-prise-reussie');let bag=await page.evaluate(()=>JSON.parse(localStorage.getItem('jelly-village-v1')));assert(bag.pockets.some(p=>['marshmallow','soft-caramel','lost-lollipop','licorice-boot'].includes(p.item)),'real timed catch entered pockets');
 await page.keyboard.press('e');await page.getByTestId('announcer').filter({hasText:'La prise est repartie'}).waitFor();await shot(page,'03-prise-ratee');
 const night=new Date(date);night.setHours(23);await setVillageDate(page,night);await page.waitForTimeout(1000);const fly=JSON.parse((await state(page)).villageFireflies).find(f=>dryPoint(doc,f.x,f.z,.02)&&clear(f));assert(fly,'visible firefly above dry approach');await moveVillagePlayer(page,fly.x,fly.z);await page.getByTestId('village-target').filter({hasText:'Attraper'}).waitFor();await page.keyboard.press('e');await page.waitForTimeout(300);await shot(page,'04-luciole-attrapee');bag=await page.evaluate(()=>JSON.parse(localStorage.getItem('jelly-village-v1')));assert(bag.pockets.some(p=>p.item==='firefly'),'caught visible firefly');
 await moveVillagePlayer(page,marker.x,marker.z);await page.getByTestId('village-target').filter({hasText:'Déterrer'}).waitFor();await page.keyboard.press('e');await page.waitForTimeout(300);await shot(page,'05-tresor');bag=await page.evaluate(()=>JSON.parse(localStorage.getItem('jelly-village-v1')));assert(bag.pockets.some(p=>p.item==='treasure'),'daily treasure');report.day=save.day;
});
