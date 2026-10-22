import {review,assert,state,ready} from './review-012-helpers.mjs';
import {freshVillage,moveVillagePlayer} from './village-review-kit.mjs';
import {createVillageDocument} from '../src/app/scene.ts';
import {initialVillage} from '../src/village/store.ts';
import {dailyPickups} from '../src/village/items.ts';
import {TOWN,TOWN_SCALE as K} from '../src/physics/town-layout.ts';
await review('village-economy',async({browser,base,report,shot})=>{
 const doc=createVillageDocument(),date=new Date('2026-10-22T10:00:00+02:00'),save=initialVillage(date);save.pockets=[{item:'sugar',quantity:10}];save.collected=dailyPickups(save.day,doc).map(p=>p.id);
 const point=id=>{const b=TOWN.buildings.find(b=>b.id===id);return {x:(b.x+b.w*.3)*K,z:(b.z+b.d/2+.04)*K};},counter=point('patisserie'),shop=point('bakery');doc.objects[0].position=[counter.x,.22,counter.z];
 const page=await freshVillage(browser,base,report,{doc,date,save});await page.getByTestId('tool-explore').click();await page.getByTestId('village-target').filter({hasText:'Vendre'}).waitFor();await page.keyboard.press('e');
 await page.getByRole('button',{name:/Cristal de sucre × 10/}).click();await shot(page,'01-confirmer-la-vente');await page.getByRole('button',{name:'Confirmer la vente',exact:true}).click();await page.keyboard.press('Escape');
 await page.waitForFunction(()=>Number(document.querySelector('[data-testid=village-nuggets]').textContent.split(' ')[0])>=80);const balance=Number((await page.getByTestId('village-nuggets').textContent()).split(' ')[0]);assert(balance>=80,'ten sugar crystals pay for bench');await moveVillagePlayer(page,shop.x,shop.z);await page.getByTestId('village-target').filter({hasText:'Acheter'}).waitFor();await page.keyboard.press('e');await shot(page,'02-boutique');await page.getByRole('button',{name:'Banc en guimauve · 80 pépites',exact:true}).click();
 await page.waitForTimeout(650);const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('jelly-village-v1')));assert(before.nuggets===balance-80&&before.pockets.some(p=>p.item==='bench'),'purchase subtracts price and adds bench');await page.reload();await ready(page);await page.getByTestId('village-pockets').click();await shot(page,'03-banc-apres-rechargement',{state:await state(page)});const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('jelly-village-v1')));assert(after.nuggets===before.nuggets&&after.pockets.some(p=>p.item==='bench'),'balance and purchase survive reload');report.balance=after.nuggets;
});
