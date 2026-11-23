import {assert,state} from './review-012-helpers.mjs';
import {freshVillage,openVillageMenu} from './village-review-kit.mjs';
import {createVillageDocument} from '../src/app/scene.ts';
import {initialVillage} from '#sim/store.ts';
import {dailyPickups} from '#sim/items.ts';
import {TOWN,TOWN_SCALE as K} from '../src/physics/town-layout.ts';
export async function reviewVillageErgonomie({browser,base,report,shot}){
 for(const [width,height] of [[390,844],[320,640]]){
  const doc=createVillageDocument(),date=new Date('2026-10-03T10:00:00+02:00'),save=initialVillage(date),g=doc.objects.find(o=>o.villager==='guimauve');save.pockets=[{item:'bench',quantity:1},{item:'sugar',quantity:3},{item:'dragee',quantity:1}];save.collected=dailyPickups(save.day,doc).map(p=>p.id);doc.objects[0].position=[g.position[0],.22,g.position[2]+.075];
  const page=await freshVillage(browser,base,report,{doc,date,save,viewport:{width,height},touch:true});
  await shot(page,`village-accueil-${width}`,{state:await state(page)});
  const check=async (page,name)=>{
   const panel=page.getByTestId('village-panel');
   await panel.waitFor({state:'visible'});
   await panel.locator('button:visible').first().waitFor();
   const metrics=await panel.evaluate(p=>{
    const r=p.getBoundingClientRect();
    const buttons=[...p.querySelectorAll('button')].filter(b=>b.getClientRects().length);
    const small=buttons.map(b=>{
     const rect=b.getBoundingClientRect();
     return {label:b.textContent,w:rect.width,h:rect.height};
    }).filter(b=>b.w<44||b.h<44);
    return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,
     position:getComputedStyle(p).position,overflow:document.documentElement.scrollWidth-innerWidth,buttons:buttons.length,small};
   });
   assert(metrics.width>0&&metrics.height>0&&metrics.buttons>0,`${name} is a visible panel with controls at ${width}`);
   assert(metrics.position==='fixed'&&metrics.left>=0&&metrics.right<=width&&metrics.top>=0&&metrics.bottom<=height&&metrics.overflow===0&&!metrics.small.length,`${name} bottom sheet and 44px targets ${width}`);
   await shot(page,`village-${name}-${width}`,metrics);
  };
  await page.getByTestId('tool-explore').tap();const action=await page.getByTestId('village-action').boundingBox();assert(action?.width>=44&&action?.height>=44,'large touch Action');
  await openVillageMenu(page,'village-pockets',{touch:true});await check(page,'poches');await page.keyboard.press('Tab');assert(await page.getByTestId('village-panel').evaluate(p=>p.contains(document.activeElement)),'focus trapped in pockets');await page.getByTestId('village-close').tap();
  const prompt=page.getByTestId('village-target').filter({hasText:/^Parler · /});
  await prompt.waitFor();
  const speaker=(await prompt.innerText()).replace(/^Parler · /,'').trim();
  assert(speaker,'the target names a villager');
  await page.getByTestId('village-action').tap();
  const dialogue=page.getByRole('dialog',{name:`${speaker} ·`});
  await dialogue.waitFor();
  await dialogue.locator('[data-testid="conversation-line"][data-writing="false"]').waitFor();
  await dialogue.getByRole('button',{name:'Discuter',exact:true}).waitFor();
  await check(page,'dialogue');await page.getByTestId('village-close').tap();
  await openVillageMenu(page,'village-pockets',{touch:true});await page.getByTestId('village-install-bench').tap();await page.getByRole('dialog',{name:'Aménager',exact:true}).waitFor();await check(page,'amenager');await page.getByRole('button',{name:'Tourner',exact:true}).tap();await page.getByRole('button',{name:'Annuler la pose',exact:true}).tap();await page.close();
  const workshopDoc=createVillageDocument(),hall=TOWN.buildings.find(b=>b.id==='hall');workshopDoc.objects[0].position=[(hall.x+hall.w*.3)*K,.22,(hall.z+hall.d/2+.04)*K];
  const workshop=await freshVillage(browser,base,report,{doc:workshopDoc,date,save,viewport:{width,height},touch:true});await workshop.getByTestId('tool-explore').tap();await workshop.getByTestId('village-target').filter({hasText:'Fabriquer'}).waitFor();await workshop.getByTestId('village-action').tap();
  const atelier=workshop.getByRole('dialog',{name:'Atelier de la halle',exact:true});
  await atelier.waitFor();
  await atelier.getByRole('button',{name:/^Fabriquer · /}).first().waitFor();
  await check(workshop,'atelier');await workshop.close();
 }
}
