// An object put on the ground, picked up, then put down again after a reload the same day, can still be picked up.
// One left on the ground is still there after a reload and the next morning (plan 021).
import {gameBase,review,assert,ready} from './review-012-helpers.mjs';
import {freshVillage,readVillageSave,waitForVillageSave} from './village-review-kit.mjs';
import {initialVillage} from '#sim/store.ts';
import {installVillageDate} from './village-date-clock.mjs';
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
 report.after=(await readVillageSave(page)).collected;assert(!report.after.some(id=>id.startsWith('drop-')),'what was put down and picked up is not a find of the day');
 // Left on the ground: a reload, then the next morning.
 await page.keyboard.press('i');await page.getByTestId('pocket-slot-0').click();await page.getByTestId('village-drop-0').click();await waitForVillageSave(page,s=>lamps(s)===1&&s.dropped?.length===1);
 await page.keyboard.press('Escape');await page.getByTestId('village-panel').waitFor({state:'hidden'});
 const there=async when=>{await page.waitForTimeout(800);assert(await page.getByTestId('village-target').filter({hasText:'Ramasser'}).isVisible(),`${when}: the lamp left on the ground is still there`);await shot(page,when);};
 await page.reload();await ready(page);await grounded();await there('03-laissee-puis-rechargee');
 // The wall date of the next reload: a later init script sets it.
 await installVillageDate(page,new Date('2026-10-23T10:00:00+02:00'));await page.reload();await ready(page);await grounded();
 assert((await readVillageSave(page)).day==='2026-10-23','the next morning');await there('04-le-lendemain');
 await page.keyboard.press('e');const last=await waitForVillageSave(page,s=>lamps(s)===2);assert(!last.dropped?.length,'picked up the next morning, nothing is left on the ground');
 await page.close();
});
