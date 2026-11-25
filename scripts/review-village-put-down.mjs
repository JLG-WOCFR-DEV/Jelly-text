// An object put on the ground, picked up, then put down again after a reload the same day, can still be picked up.
import {gameBase,review,assert,ready} from './review-012-helpers.mjs';
import {freshVillage,readVillageSave,waitForVillageSave} from './village-review-kit.mjs';
import {initialVillage} from '#sim/store.ts';
await review('village-put-down',async({browser,base,report,shot})=>{
 const date=new Date('2026-10-22T10:00:00+02:00'),save=initialVillage(date);save.pockets=[{item:'lamp',quantity:2}];
 const page=await freshVillage(browser,gameBase(base),report,{date,save});
 const lamps=s=>s.pockets.filter(p=>p.item==='lamp').reduce((n,p)=>n+p.quantity,0),grounded=()=>page.waitForFunction(()=>document.querySelector('canvas[data-engine]').dataset.grounded==='1');
 const putDownAndTake=async when=>{
  await page.keyboard.press('i');await page.getByTestId('pocket-slot-0').click();await page.getByTestId('village-drop-0').click();await waitForVillageSave(page,s=>lamps(s)===1);
  await page.keyboard.press('Escape');await page.getByTestId('village-panel').waitFor({state:'hidden'});await page.waitForTimeout(600);
  const target=page.getByTestId('village-target').filter({hasText:'Ramasser'});
  assert(await target.isVisible(),`${when}: the lamp put down lies on the ground`);await shot(page,when);
  await page.keyboard.press('e');await waitForVillageSave(page,s=>lamps(s)===2);
 };
 await grounded();await putDownAndTake('01-avant-rechargement');
 report.collected=(await readVillageSave(page)).collected;
 await page.reload();await ready(page);await grounded();await putDownAndTake('02-apres-rechargement');
 const kept=(await readVillageSave(page)).collected;report.after=kept;assert(new Set(kept).size===kept.length&&kept.length===2,'each object put down has its own id for the day');
 await page.close();
});
