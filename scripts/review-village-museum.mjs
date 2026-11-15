// Plan 019, phase 3, lot 6: the Bonbonthèque-museum at the clock tower. Assess a fossil, give a fossil, a fish and a bug, visit the rooms.
import {review,assert,ready} from './review-012-helpers.mjs';
import {freshVillage,readVillageSave,waitForVillageSave} from './village-review-kit.mjs';
import {createVillageDocument} from '../src/app/scene.ts';
import {initialVillage} from '#sim/store.ts';
import {dailyPickups} from '#sim/items.ts';
import {CRITTERS,unassessed} from '#sim/critters.ts';
import {MUSEUM} from '#sim/museum.ts';
import {TOWN,TOWN_SCALE as K} from '../src/physics/town-layout.ts';
await review('village-museum',async({browser,base,report,shot})=>{
 const doc=createVillageDocument(),date=new Date('2026-10-22T10:00:00+02:00'),save=initialVillage(date);
 const first=kind=>CRITTERS.find(c=>c.kind===kind),fossil=first('fossil'),fish=first('fish'),bug=first('bug'),shell=first('shell');
 save.pockets=[{item:unassessed(fossil.id),quantity:2},{item:fish.id,quantity:1},{item:bug.id,quantity:1},{item:shell.id,quantity:1}];save.collected=dailyPickups(save.day,doc).map(p=>p.id);
 const tower=TOWN.buildings.find(b=>b.id===MUSEUM.building),door={x:(tower.x+tower.w*.3)*K,z:(tower.z+tower.d/2+.04)*K};doc.objects[0].position=[door.x,.22,door.z];
 const page=await freshVillage(browser,base,report,{doc,date,save});await page.getByTestId('tool-explore').click();
 await page.getByTestId('village-target').filter({hasText:'Bonbonthèque'}).waitFor();await page.keyboard.press('e');
 const panel=page.getByTestId('village-panel');await panel.getByText(`Bonbonthèque · ${MUSEUM.curator}`).waitFor();
 assert(!(await panel.textContent()).includes(fossil.name),'the fossil keeps its secret before the assessment');await shot(page,'01-accueil');
 await page.getByTestId('museum-assess').click();await panel.getByText(fossil.name,{exact:false}).first().waitFor();await shot(page,'02-expertise');
 assert(await page.getByTestId('catch-continue').textContent()==='Continuer','two specimens of one new species get one discovery card');
 await page.getByTestId('catch-continue').click();
 let bag=await waitForVillageSave(page,s=>s.pockets.some(p=>p.item===fossil.id));
 assert(bag.pockets.find(p=>p.item===fossil.id)?.quantity===2&&!bag.pockets.some(p=>p.item.startsWith('unassessed:'))&&bag.collection[fossil.id],'both fossils are named and noted');
 for(const c of [fossil,fish,bug]){await page.getByTestId('museum-donate').click();assert(!(await page.getByTestId(`museum-give-${shell.id}`).count()),'shells stay out of the rooms');await page.getByTestId(`museum-give-${c.id}`).click();await panel.getByText(c.name,{exact:false}).first().waitFor();}
 await shot(page,'03-dons');assert(!(await page.getByTestId('museum-donate').count()),'nothing left to give');
 bag=await waitForVillageSave(page,s=>s.museum&&Object.keys(s.museum.donated).length===3);
 assert(bag.museum.donated[fossil.id]===save.day&&bag.museum.donated[fish.id]===save.day&&bag.museum.donated[bug.id]===save.day,'three species exhibited today');
 assert(bag.pockets.find(p=>p.item===fossil.id)?.quantity===1&&!bag.pockets.some(p=>p.item===fish.id||p.item===bug.id)&&bag.pockets.some(p=>p.item===shell.id),'one specimen each left the pockets; the shell stayed');
 await page.getByTestId('museum-visit').click();const room=page.getByTestId('collection-room');
 assert(await room.locator(`[data-species="${fish.id}"][data-exhibited]`).count()===1&&(await panel.locator('h2').textContent()).includes('Aquarium de sirop · 1 exposé /'),'the aquarium shows the fish');await shot(page,'04-aquarium');
 await page.getByTestId('collection-fossil').click();assert(await room.locator(`[data-species="${fossil.id}"][data-exhibited]`).count()===1,'the fossil gallery shows the fossil');await shot(page,'05-galerie');
 await page.getByTestId('collection-shell').click();assert(await room.locator('[data-species]').count()===CRITTERS.filter(c=>c.kind==='shell').length&&!(await room.locator('[data-exhibited]').count()),'shells are noted, never exhibited');
 await page.reload();await ready(page);const after=await readVillageSave(page);assert(Object.keys(after.museum.donated).length===3,'the museum survives a reload');
 report.donated=Object.keys(after.museum.donated);
 await page.close();
 // A group assessment names each new species once, in order, and skips an already known species.
 const fossils=CRITTERS.filter(c=>c.kind==='fossil').slice(0,3),batch=initialVillage(date);batch.collection[fossils[0].id]=batch.day;
 batch.collected=dailyPickups(batch.day,doc).map(p=>p.id);
 batch.pockets=fossils.map((c,i)=>({item:unassessed(c.id),quantity:i===1?2:1}));
 const grouped=await freshVillage(browser,new URL('apps/game/',base).href,report,{doc,date,save:batch});await grouped.getByTestId('village-target').filter({hasText:'Bonbonthèque'}).waitFor();await grouped.keyboard.press('e');await grouped.getByTestId('museum-assess').click();
 report.grouped=[];for(const [i,c] of fossils.slice(1).entries()){const card=grouped.getByTestId('catch-card');await card.waitFor();assert(await card.getAttribute('data-species')===c.id,'grouped assessment presents the next unknown species');assert((await grouped.getByTestId('village-panel').getAttribute('aria-label')).includes(c.name),'the dialog name follows the next species');assert(await grouped.getByTestId('catch-continue').textContent()===(i===0?'Prise suivante':'Continuer'),'duplicates and known fossils are skipped');report.grouped.push(c.id);await grouped.keyboard.press(i===0?'Enter':'Escape');}
 await grouped.getByTestId('museum-visit').waitFor();assert(!await grouped.getByTestId('catch-card').count(),'the last card returns to the counter');
});
