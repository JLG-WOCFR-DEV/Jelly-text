// C7: every former banner entry is reached through the actual Sucrophone in two activations.
import {review,assert,state,ready} from './review-012-helpers.mjs';
import {freshVillage,readVillageSave,waitForVillageSave} from './village-review-kit.mjs';
import {createVillageDocument} from '../src/app/scene.ts';
import {initialVillage} from '#sim/store.ts';
import {dailyPickups,itemName} from '#sim/items.ts';
import {RECIPES} from '#sim/catalogue.ts';
import {townIsland,tileOf} from '#world/island.ts';

await review('village-phone',async({browser,base,report,shot})=>{
 const date=new Date('2026-10-22T10:00:00+02:00'),doc=createVillageDocument(),save=initialVillage(date),game=new URL('apps/game/',base).href;
 save.nuggets=321;save.pockets=[{item:'rod',quantity:1},{item:'sugar',quantity:3}];save.recipes=['bench','rod'];save.collected=dailyPickups(save.day,doc).map(p=>p.id);
 const entries=[['village-map','Carte de l’île'],['village-collection','Bonbonthèque'],['village-herbarium','Herbier de praliné'],['village-mail','Courrier du village'],['village-recipes','Recettes connues'],['village-options','Réglages'],['village-pockets','Poches'],['village-tools','Outils']];
 report.routes=[];report.hud=[];
 for(const width of [1440,390,320]){
  const page=await freshVillage(browser,game,report,{doc,date,save,viewport:{width,height:width===1440?900:740},touch:true});await page.waitForFunction(()=>document.querySelector('canvas[data-engine]').dataset.grounded==='1');
  const banner=page.getByTestId('village-banner'),panel=page.getByTestId('village-panel'),phone=page.getByTestId('village-phone');
  assert(!await page.getByTestId('chrome-toolbar').count(),'the phone keeps the Studio out of the game');
  assert(!await banner.locator('button,a').count()&&(await banner.textContent()).includes('321 pépites')&&(await banner.textContent()).includes('10:00'),'the banner keeps date, hour and nuggets');
  const hud=await phone.evaluate(b=>{const p=b.getBoundingClientRect(),s=document.querySelector('[data-testid=village-banner]').getBoundingClientRect();return {width:innerWidth,buttonWidth:p.width,buttonHeight:p.height,gap:p.left-s.right,right:p.right,top:p.top};});report.hud.push(hud);
  assert(hud.buttonWidth>=44&&hud.buttonHeight>=44&&hud.gap>=4&&hud.right<=width&&hud.top>=0,`phone button has its own visible space beside the date (${JSON.stringify(hud)})`);
  await shot(page,`01-paysage-${width}`);
  const activate=async target=>{if(width===1440)await target.click();else await target.tap();};
  for(const [id,title] of entries){
   await activate(phone);await page.getByRole('navigation',{name:'Les applications du Sucrophone'}).waitFor();
   if(id==='village-map'){await page.waitForTimeout(400);await shot(page,`02-sucrophone-${width}`);}
   const choice=page.getByTestId(id);await activate(choice);await page.getByRole('dialog',{name:title,exact:title!=='Bonbonthèque'}).waitFor();
   assert(await page.getByTestId('phone-return').isVisible(),'every application has its return to the phone');
   report.routes.push({width,id,activations:2,title:await panel.getAttribute('aria-label')});
   if(id==='village-map'){
    const map=page.getByTestId('phone-map'),marker=page.getByTestId('phone-map-player'),[x,,z]=(await state(page)).mascot.split(',').map(Number),tile=tileOf(townIsland(),x,z);
    assert(Number(await marker.getAttribute('cx'))===tile.i+.5&&Number(await marker.getAttribute('cy'))===tile.j+.5,'the map marker is the real player tile');
    assert(await map.locator('ol li').count()===4,'four actual counters are named');await shot(page,`03-carte-${width}`);
   }
   if(id==='village-recipes'){const actual=await readVillageSave(page),names=actual.recipes.filter(id=>RECIPES[id]).map(itemName);assert(JSON.stringify(await page.locator('.phone-recipes h3').allTextContents())===JSON.stringify(names),'the displayed recipes exactly match the saved list, including starter recipes and mail');}
   if(id==='village-pockets')assert(await page.getByRole('gridcell').count()===20&&await panel.evaluate(p=>getComputedStyle(p).backgroundColor)==='rgb(250, 247, 240)','the opaque pockets retain their twenty cells');
   await activate(page.getByTestId('phone-return'));await page.getByRole('dialog',{name:'Sucrophone',exact:true}).waitFor();await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});
  }
  // Keyboard opens the same menu; spatial arrows are contained, and closing gives walking back.
  await page.keyboard.press('p');await page.keyboard.press('Home');await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowDown');
  assert(await page.getByTestId('village-mail').evaluate(b=>document.activeElement===b),'right and down reach the mailbox in the two-column launcher');await page.keyboard.press('Enter');await page.getByRole('dialog',{name:'Courrier du village'}).waitFor();await page.keyboard.press('Escape');
  if(width===1440){
   await page.keyboard.press('p');await page.getByTestId('village-options').click();
   await page.getByTestId('phone-sound').click();assert(await page.evaluate(()=>localStorage.getItem('jelly-text:sound'))==='off','the real master sound preference is changed');await page.getByTestId('phone-sound').click();
   await page.getByTestId('phone-clock').click();await page.getByTestId('phone-hour-23').click();await page.waitForFunction(()=>document.querySelector('[data-testid=village-banner]').textContent.includes('23:00'));await waitForVillageSave(page,s=>!s.realTime);
   await page.keyboard.press('Escape');await page.reload();await ready(page);assert((await banner.textContent()).includes('23:00'),'the chosen hour persists with the saved clock and draft');
   await page.evaluate(()=>{window.__phonePad={axes:[0,0,0,0],buttons:Array(16).fill(false)};navigator.getGamepads=()=>[{id:'recette-sucrophone',connected:true,mapping:'standard',axes:window.__phonePad.axes,buttons:window.__phonePad.buttons.map(pressed=>({pressed}))}];});
   const press=async n=>{await page.evaluate(n=>{window.__phonePad.buttons[n]=true;},n);await page.waitForTimeout(200);await page.evaluate(n=>{window.__phonePad.buttons[n]=false;},n);await page.waitForTimeout(250);};
   await press(9);await page.getByRole('dialog',{name:'Sucrophone',exact:true}).waitFor();for(let i=0;i<4;i++)await press(12);await press(14);await press(0);await page.getByRole('dialog',{name:'Carte de l’île',exact:true}).waitFor();await press(1);await panel.waitFor({state:'hidden'});report.gamepad=true;
  }
  await page.keyboard.press('i');await page.getByRole('gridcell').first().waitFor();await page.keyboard.press('Escape');await page.keyboard.press('o');await page.getByTestId('tool-wheel').waitFor();await page.keyboard.press('Escape');
  const before=(await state(page)).mascot;await page.keyboard.down('ArrowLeft');await page.waitForTimeout(350);await page.keyboard.up('ArrowLeft');assert((await state(page)).mascot!==before,'walking resumes after leaving the phone');
  report[`accessible${width}`]=await phone.ariaSnapshot();await page.close();
 }
});
