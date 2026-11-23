import {review,assert} from '../../../scripts/review-012-helpers.mjs';
import {freshVillage,readVillageSave} from '../../../scripts/village-review-kit.mjs';
import {setVillageDate} from '../../../scripts/village-date-clock.mjs';
import {createVillageDocument} from '../../../src/app/scene.ts';
import {initialVillage} from '../../../packages/sim/store.ts';
import {RECIPES} from '../../../packages/sim/catalogue.ts';
import {itemName} from '../../../packages/sim/items.ts';
await review('c7-astra-controle',async({browser,base,report,shot})=>{
 const date=new Date(2026,9,22,8,9),doc=createVillageDocument(),save=initialVillage(date);
 save.recipes=Object.keys(RECIPES);
 const page=await freshVillage(browser,new URL('apps/game/',base).href,report,{doc,date,save,viewport:{width:320,height:568},touch:true});
 const frameFence=()=>page.evaluate(()=>new Promise(resolve=>{
  let frames=0;
  function frame(){if(++frames===10)resolve();else requestAnimationFrame(frame);}
  requestAnimationFrame(frame);
 }));
 const banner=page.getByTestId('village-banner');report.clock=[];
 for(const minute of [9,10,11]){
  await setVillageDate(page,new Date(2026,9,22,8,minute));await frameFence();
  report.clock.push((await banner.locator('span').first().textContent()).match(/\b\d{2}:\d{2}\b/)?.[0]);
 }
 const opener=await page.evaluateHandle(()=>document.activeElement);
 await page.keyboard.press('p');await page.getByTestId('village-recipes').tap();
 const panel=page.getByRole('dialog',{name:'Recettes connues'}),list=panel.getByTestId('phone-recipes');
 const names=(await readVillageSave(page)).recipes.filter(id=>RECIPES[id]).map(itemName);
 assert(names.length>4,'a real saved recipe list overflows the short viewport');
 assert(JSON.stringify(await list.locator('h3').allTextContents())===JSON.stringify(names),'the long list matches the actual save');
 const geometry=()=>panel.evaluate(p=>{
  const last=p.querySelector('.phone-recipes li:last-child'),bounds=p.getBoundingClientRect(),edge=last.getBoundingClientRect();
  return {top:p.scrollTop,viewport:p.clientHeight,content:p.scrollHeight,active:document.activeElement?.textContent?.trim(),lastVisible:edge.top>=bounds.top&&edge.bottom<=bounds.bottom};
 });
 report.recipeCount=names.length;report.start=await geometry();assert(report.start.content>report.start.viewport&&!report.start.lastVisible,'the last recipe starts out of view');
 await page.evaluate(()=>{
  const axes=[0,0,0,0],buttons=Array.from({length:16},()=>({pressed:false}));
  window.phoneTestPad={axes,buttons};navigator.getGamepads=()=>[{connected:true,mapping:'standard',axes,buttons}];
 });
 await frameFence();
 for(let step=0;step<4;step++){
  await page.evaluate(()=>{window.phoneTestPad.buttons[13].pressed=true;});await frameFence();
  await page.evaluate(()=>{window.phoneTestPad.buttons[13].pressed=false;});await frameFence();
 }
 report.afterDpad=await geometry();
 // The normal repeat of a held stick must continue through the catalogue.
 await page.evaluate(()=>{window.phoneTestPad.axes[1]=1;});
 try{
  await page.waitForFunction(()=>{
   const p=document.querySelector('[data-testid=village-panel]'),last=p.querySelector('.phone-recipes li:last-child');
   return last.getBoundingClientRect().bottom<=p.getBoundingClientRect().bottom;
  },null,{timeout:18000});
 }catch(error){report.scrollWait=String(error);}finally{await page.evaluate(()=>{window.phoneTestPad.axes[1]=0;});}
 report.end=await geometry();await shot(page,'derniere-recette',report.end);
 assert(report.afterDpad.active!==report.start.active&&report.end.lastVisible&&report.end.top>0,'D-pad and stick reach the end of the recipe list');
 await page.keyboard.press('Home');assert(await page.getByTestId('phone-return').evaluate(b=>document.activeElement===b),'Home returns focus to the back action');
 await page.keyboard.press('End');assert((await geometry()).lastVisible,'End brings the last recipe into view');
 await page.keyboard.press('Tab');assert(await page.getByTestId('phone-return').evaluate(b=>document.activeElement===b),'Tab stays inside the dialog');
 await page.keyboard.press('Shift+Tab');assert(await list.locator('li').last().evaluate(b=>document.activeElement===b),'Shift+Tab returns to the current recipe');
 await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});
 assert(await opener.evaluate(node=>document.activeElement===node),'Escape restores the focus held before the P shortcut');
 await opener.dispose();
 const phone=page.getByTestId('village-phone');
 await phone.focus();await page.keyboard.press('Enter');await page.getByRole('dialog',{name:'Sucrophone',exact:true}).waitFor();
 await page.keyboard.press('Escape');await page.getByTestId('village-panel').waitFor({state:'hidden'});
 assert(await phone.evaluate(b=>document.activeElement===b),'Escape restores focus after activation of the Sucrophone button');
 await page.setViewportSize({width:390,height:740});
 report.mixedFocus=[];
 for(const pointer of ['click','tap']){
  await phone[pointer]();await page.getByTestId('village-recipes')[pointer]();
  const row=list.locator('li').nth(12);
  await row[pointer]();
  const sample=()=>row.evaluate(recipe=>{
   const list=recipe.closest('ul'),panel=list.closest('[role="dialog"]');
   return {name:recipe.querySelector('h3').textContent,active:document.activeElement===recipe,
    tabIndex:recipe.tabIndex,tabbable:list.querySelectorAll('li[tabindex="0"]').length,scroll:panel.scrollTop};
  });
  const before=await sample();assert(before.active&&before.scroll>0,`${pointer} focuses a recipe below the fold`);
  await page.keyboard.press('Tab');await page.keyboard.press('Shift+Tab');
  const after=await sample();report.mixedFocus.push({pointer,before,after});
  await shot(page,`reprise-${pointer}`,after);
  assert(after.active&&after.tabIndex===0&&after.tabbable===1&&after.scroll>0,`${pointer} keeps the same recipe in the tab cycle`);
  await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});
 }
 assert(JSON.stringify(report.clock)===JSON.stringify(['08:09','08:10','08:11']),'the real clock displays every sampled minute');
});
