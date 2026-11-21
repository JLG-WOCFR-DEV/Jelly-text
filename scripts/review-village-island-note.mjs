import {review,assert,state} from './review-012-helpers.mjs';
import {freshVillage,waitForVillageSave} from './village-review-kit.mjs';
import {walkTownTo} from './town-review-kit.mjs';
import {createVillageDocument} from '../src/app/scene.ts';
import {islandNote} from '../src/ui/island-note.ts';
import {TOWN_SCALE as K} from '../src/physics/town-layout.ts';
import {initialVillage,validateVillage} from '#sim/store.ts';
import {dayEvents} from '#sim/events.ts';
import {VILLAGERS} from '#sim/residents.ts';
import {outsideResidents} from '#sim/schedule.ts';
import {NavGrid} from '#world/navgrid.ts';

await review('village-island-note',async({browser,base,report,shot})=>{
  const dates=Array.from({length:31},(_,i)=>new Date(2026,9,i+1,10));
  const date=dates.find(date=>!dayEvents(initialVillage(date).day).rain);
  const rain=dates.find(date=>dayEvents(initialVillage(date).day).rain);
  assert(date&&rain,'the fixtures include a dry day and a rain day');
  const seen={};
  report.rules=seen;
  function check(key,save,resident,wanted){
    const before=JSON.stringify(save),actual=islandNote(save,resident);
    assert(wanted.test(actual),`${key}: unexpected note ${actual}`);
    assert(JSON.stringify(save)===before,`${key}: the note only reads the save`);
    seen[key]=actual;
  }
  const start=initialVillage(date),resident='calisson';
  check('newcomer',start,resident,/choisis « Discuter »/);
  const known={...start,friendship:{...start.friendship,[resident]:1}};
  check('empty-pockets',known,resident,/poches sont vides.*atelier/);
  const letters={...known,mail:[{day:start.day,text:'Bonjour !',read:false}]};
  check('unread',letters,resident,/du courrier à lire/);
  const pockets=[{item:'sugar-firefly',quantity:1}],owned={...known,pockets};
  check('new-specimen',owned,resident,/Luciole de sucre.*Pistache/);
  check('already-donated',{...owned,museum:{...owned.museum,donated:{'sugar-firefly':owned.day}}},resident,/choisir ce que tu emportes/);
  check('examined-and-donated',{...owned,pockets:[{item:'fossil-fern',quantity:1}],museum:{...owned.museum,donated:{'fossil-fern':owned.day}}},resident,/choisir ce que tu emportes/);
  check('unexamined',{...owned,pockets:[{item:'unassessed:fossil-fern',quantity:1},...pockets]},resident,/fossile à identifier.*Pistache/);
  const gift={item:'frostlantern',quantity:1},pending={...owned,pending:[gift]};
  check('gift-ready',pending,resident,/courrier.*pour le récupérer/);
  const full={...pending,pockets:Array.from({length:20},()=>({item:'sugar',quantity:10}))};
  check('gift-full',full,resident,/Fais de la place/);
  full.pockets[0]={...gift,quantity:9};
  check('gift-fits-existing-stack',full,resident,/pour le récupérer/);
  const plot={plant:'plant:sugarflower:white',blooms:start.day};
  const garden={...known,pockets:[{item:'watering-can',quantity:1}],garden:{day:start.day,plots:{'1,1':plot}}};
  check('dry-plot',garden,resident,/plantes à arroser.*arrosoir/);
  check('watered-plot',{...garden,garden:{...garden.garden,plots:{'1,1':{...plot,watered:start.day}}}},resident,/choisir ce que tu emportes/);
  check('raining',{...garden,day:initialVillage(rain).day},resident,/choisir ce que tu emportes/);
  check('without-can',{...garden,pockets:[]},resident,/poches sont vides/);
  const {museum:oldMuseum,garden:oldGarden,tools:oldTools,...old}=known;
  check('older-save',validateVillage(old,date),resident,/poches sont vides/);

  const game=new URL('apps/game/',base).href;
  const open=async(who,when,save,quality,touch)=>{
    const doc=createVillageDocument(),from=doc.objects.find(o=>o.villager===who);
    const nav=new NavGrid(doc),spots=[[0,.09],[-.09,0],[.09,0],[0,-.09]];
    const near=(x,z)=>spots.map(([dx,dz])=>({x:x+dx,z:z+dz})).filter(p=>nav.safe(p));
    const start=near(from.position[0],from.position[2])[0];
    assert(start,'the resident has a walkable approach');
    doc.objects[0].position=[start.x,.22,start.z];
    const page=await freshVillage(browser,game,report,{doc,date:when,save,quality,touch,viewport:touch?{width:320,height:740}:{width:1440,height:900}});
    await page.emulateMedia({reducedMotion:'reduce'});
    const name=VILLAGERS.find(v=>v.id===who).name;
    const prompt=page.getByTestId('village-target').filter({hasText:`Parler · ${name}`});
    for(let attempt=1;attempt<=8&&!await prompt.isVisible();attempt++){
      const current=await state(page),pose=JSON.parse(current.villagers).find(v=>v.id===who);
      assert(pose,`${name} is outside`);
      const [x,,z]=current.mascot.split(',').map(Number);
      for(const spot of near(pose.x,pose.z)){
        const path=nav.path({x,z},spot);if(!path.length)continue;
        for(const p of path){
          if(await prompt.isVisible())break;
          await walkTownTo(page,[p.x/K,p.z/K],{axis:[0,1],tolerance:.015,maxSteps:100,stopWhen:()=>prompt.isVisible()});
        }
        break;
      }
    }
    await prompt.waitFor({timeout:5000});
    if(touch)await page.getByTestId('village-action').tap();
    else await page.keyboard.press('e');
    await page.getByTestId('conversation-line').waitFor();
    return {page,name};
  };

  const pocketReady={...owned,mail:[{day:owned.day,text:'Bonjour !',read:true}]};
  const desktop=await open(resident,date,pocketReady,'balanced',false);
  const {page}=desktop,panel=page.getByTestId('village-panel');
  const note=page.getByRole('button',{name:'Note de l’île',exact:true});
  const line=page.getByTestId('conversation-line').locator('.conversation-readable');
  const greeting=await line.textContent();
  const savedBefore=await waitForVillageSave(page,s=>!!s.daily[`lines:${resident}`]);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  assert(await note.evaluate(button=>document.activeElement===button),'the third keyboard reply is the note');
  await page.keyboard.press('Enter');
  const heading=`Note de l’île · ${desktop.name}`;
  await page.getByRole('dialog',{name:heading,exact:true}).waitFor();
  assert((await line.textContent()).includes('Luciole de sucre'),'Calisson speaks about the specimen in the save');
  assert((await panel.ariaSnapshot()).includes('Pistache'),'the entire note is available to assistive technology');
  assert(await panel.evaluate(e=>document.activeElement===e),'focus enters the new dialogue');
  await shot(page,'01-specimen-clavier');
  const savedAfter=await waitForVillageSave(page,s=>!!s.daily[`lines:${resident}`]);
  assert(savedAfter.daily[`lines:${resident}`]===savedBefore.daily[`lines:${resident}`]&&
    JSON.stringify(savedAfter.pockets)===JSON.stringify(savedBefore.pockets)&&savedAfter.friendship[resident]===savedBefore.friendship[resident],
    'asking for the note spends no pocket item, conversation line or friendship');

  await page.keyboard.press('ArrowDown');
  assert(await page.getByRole('button',{name:'Retour à la conversation',exact:true}).evaluate(e=>document.activeElement===e),'back is the first keyboard reply');
  await page.keyboard.press('Enter');
  assert(await line.textContent()===greeting,'returning restores the line that was open');
  await page.getByRole('button',{name:'Offrir…',exact:true}).click();
  await page.getByRole('button',{name:'Luciole de sucre · 1',exact:true}).click();
  await waitForVillageSave(page,s=>s.pockets.length===0);
  await note.click();
  assert((await line.textContent()).includes('poches sont vides'),'the advice reflects the removed specimen immediately');
  await shot(page,'02-apres-offre');
  await page.keyboard.press('Escape');
  assert(await panel.isHidden(),'Escape closes the note');
  await page.close();

  const mobileDate=dates.find(date=>!outsideResidents(initialVillage(date).day,10,true).includes(resident));
  assert(mobileDate,'an Eco fixture keeps Calisson indoors');
  const ecoDay=initialVillage(mobileDate).day;
  const outside=outsideResidents(ecoDay,10,true),standIn=VILLAGERS.find(v=>outside.includes(v.id));
  assert(standIn,'another resident can tell the note');
  const mobileSave={...initialVillage(mobileDate),pending:[gift]};
  const phone=await open(standIn.id,mobileDate,mobileSave,'eco',true);
  assert(!JSON.parse((await state(phone.page)).villagers).some(v=>v.id===resident),'Calisson is absent in the running Eco game');
  const phonePanel=phone.page.getByRole('dialog',{name:`Note de l’île · ${phone.name}`,exact:true});
  await phone.page.getByRole('button',{name:'Note de l’île',exact:true}).tap();
  await phonePanel.waitFor();
  report.phone=await phonePanel.evaluate(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,overflow:e.scrollWidth>e.clientWidth};});
  assert(report.phone.x>=11&&report.phone.y>=11&&report.phone.right<=309&&report.phone.bottom<=729&&!report.phone.overflow,'the note fits at 320 px');
  const phoneLine=phone.page.getByTestId('conversation-line');
  assert(await phoneLine.getAttribute('data-writing')==='false'&&(await phoneLine.textContent()).includes('t’attend au courrier'),'the full saved-gift advice is immediate in reduced motion');
  const sizes=await phonePanel.locator('.conversation-choices button:not([hidden])').evaluateAll(bs=>bs.map(b=>{const r=b.getBoundingClientRect();return {width:r.width,height:r.height};}));
  assert(sizes.length===2&&sizes.every(r=>r.width>=44&&r.height>=44),'both touch replies have 44 px targets');
  await shot(phone.page,'03-courrier-tactile-320',{resident:phone.name});
  await phone.page.getByRole('button',{name:'Au revoir',exact:true}).tap();
  assert(await phone.page.getByTestId('village-panel').isHidden(),'the touch reply closes the note');
});
