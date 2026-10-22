import {review,assert,state} from './review-012-helpers.mjs';
import {freshVillage,moveVillagePlayer} from './village-review-kit.mjs';
import {createVillageDocument} from '../src/app/scene.ts';
import {dailyPickups} from '../src/village/items.ts';
import {outsideResidents} from '../src/village/schedule.ts';
import {setVillageDate} from './village-date-clock.mjs';
await review('village-dialogue',async({browser,base,report,shot})=>{
 const doc=createVillageDocument();let day;
 for(let n=1;n<=31;n++){const d=`2026-10-${String(n).padStart(2,'0')}`,ids=outsideResidents(d,10,false);if(ids.includes('guimauve')&&ids.includes('reglisse')&&dailyPickups(d,doc).filter(p=>p.item==='berlingot').length>=3){day=d;break;}}
 assert(day,'day with both request residents');const date=new Date(`${day}T10:00:00+02:00`),g=doc.objects.find(o=>o.villager==='guimauve');doc.objects[0].position=[g.position[0],.22,g.position[2]+.08];
 const page=await freshVillage(browser,base,report,{doc,date});await page.getByTestId('tool-explore').click();
 async function approach(id){const pose=JSON.parse((await state(page)).villagers).find(v=>v.id===id);assert(pose,`${id} is outside`);await moveVillagePlayer(page,pose.x,pose.z+.075);await page.getByTestId('village-target').filter({hasText:`Parler · ${id==='reglisse'?'Réglisse':'Guimauve'}`}).waitFor();await page.keyboard.press('e');}
 await approach('guimauve');await page.getByRole('button',{name:'Discuter',exact:true}).focus();await page.keyboard.press('Enter');assert((await page.getByTestId('village-panel').textContent()).includes('♥'),'friendship heart visible');await shot(page,'01-guimauve');await page.keyboard.press('Escape');
 await approach('reglisse');await page.getByRole('button',{name:/Accepter : 3 berlingot/i}).click();await shot(page,'02-demande');await page.keyboard.press('Escape');
 for(const p of dailyPickups(day,doc).filter(p=>p.item==='berlingot').slice(0,3)){await moveVillagePlayer(page,p.x,p.z);await page.getByTestId('village-target').filter({hasText:'Ramasser'}).waitFor();await page.keyboard.press('e');}
 await approach('reglisse');await page.getByRole('button',{name:'Offrir…',exact:true}).click();await page.getByRole('button',{name:/^Berlingot · 3$/}).click();await shot(page,'03-recompense');assert((await page.getByTestId('village-nuggets').textContent()).includes('60'),'request grants sixty nuggets');await page.keyboard.press('Escape');
 const tomorrow=new Date(date);tomorrow.setDate(tomorrow.getDate()+1);await setVillageDate(page,tomorrow);await page.waitForTimeout(500);await page.getByTestId('village-mail').click();await page.getByRole('dialog',{name:'Courrier du village'}).waitFor();await shot(page,'04-lettre-du-lendemain');
 await page.waitForTimeout(400);const save=await page.evaluate(()=>JSON.parse(localStorage.getItem('jelly-village-v1')));assert(save.mail.length===2&&save.recipes.includes('lamp'),'letter and rewarded recipe persist');report.day=day;
});
