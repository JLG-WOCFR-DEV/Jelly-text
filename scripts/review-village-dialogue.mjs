import {review,assert,state} from './review-012-helpers.mjs';
import {freshVillage,moveVillagePlayer,readVillageSave} from './village-review-kit.mjs';
import {createVillageDocument} from '../src/app/scene.ts';
import {dailyPickups} from '#sim/items.ts';
import {outsideResidents} from '#sim/schedule.ts';
import {NavGrid} from '#world/navgrid.ts';
import {setVillageDate} from './village-date-clock.mjs';
await review('village-dialogue',async({browser,base,report,shot})=>{
 const doc=createVillageDocument(),nav=new NavGrid(doc);let day;
 for(let n=0;n<365;n++){const t=new Date(Date.UTC(2026,9,1+n)),d=t.toISOString().slice(0,10),ids=outsideResidents(d,10,false);if(ids.includes('guimauve')&&ids.includes('reglisse')&&dailyPickups(d,doc).filter(p=>p.item==='berlingot').length>=3){day=d;break;}}
 assert(day,'day with both request residents');const date=new Date(`${day}T10:00:00`),g=doc.objects.find(o=>o.villager==='guimauve');doc.objects[0].position=[g.position[0],.22,g.position[2]+.08];
 const page=await freshVillage(browser,base,report,{doc,date});await page.getByTestId('tool-explore').click();
 // A resident keeps walking while the player is being placed, at the world's own pace whatever the machine's (plan 020,
 // A6): the pose is read again and the approach retried until the two are close enough to talk.
 async function approach(id){
  const prompt=page.getByTestId('village-target').filter({hasText:`Parler · ${id==='reglisse'?'Réglisse':'Guimauve'}`});report.approaches??={};
  for(let attempt=1;attempt<=8;attempt++){
   const pose=JSON.parse((await state(page)).villagers).find(v=>v.id===id);assert(pose,`${id} is outside`);
   // Beside the resident, on a cell the player can stand on: a spot inside a wall or a bank would be moved by the editor.
   const spot=[[0,.075],[.075,0],[-.075,0],[0,-.075]].map(([dx,dz])=>({x:pose.x+dx,z:pose.z+dz})).find(p=>nav.safe(p));
   report.approaches[id]=attempt;if(!spot){await page.waitForTimeout(1500);continue;}
   await moveVillagePlayer(page,spot.x,spot.z);
   if(await prompt.waitFor({timeout:3000}).then(()=>true,()=>false)){await page.keyboard.press('e');return;}
  }
  assert(false,`${id} could not be approached in eight tries`);
 }
 await approach('guimauve');await page.getByRole('button',{name:'Discuter',exact:true}).focus();await page.keyboard.press('Enter');assert((await page.getByTestId('village-panel').textContent()).includes('♥'),'friendship heart visible');await shot(page,'01-guimauve');await page.keyboard.press('Escape');
 await approach('reglisse');await page.getByRole('button',{name:/Accepter : 3 berlingot/i}).click();await shot(page,'02-demande');await page.keyboard.press('Escape');
 for(const p of dailyPickups(day,doc).filter(p=>p.item==='berlingot').slice(0,3)){await moveVillagePlayer(page,p.x,p.z);await page.getByTestId('village-target').filter({hasText:'Ramasser'}).waitFor();await page.keyboard.press('e');}
 await approach('reglisse');await page.getByRole('button',{name:'Offrir…',exact:true}).click();await page.getByRole('button',{name:/^Berlingot · 3$/}).click();await shot(page,'03-recompense');assert((await page.getByTestId('village-nuggets').textContent()).includes('60'),'request grants sixty nuggets');await page.keyboard.press('Escape');
 const tomorrow=new Date(date);tomorrow.setDate(tomorrow.getDate()+1);await setVillageDate(page,tomorrow);await page.waitForTimeout(500);await page.getByTestId('village-mail').click();await page.getByRole('dialog',{name:'Courrier du village'}).waitFor();await shot(page,'04-lettre-du-lendemain');
 await page.waitForTimeout(400);const save=await readVillageSave(page);assert(save.mail.length===2&&save.recipes.includes('lamp'),'letter and rewarded recipe persist');report.day=day;
});
