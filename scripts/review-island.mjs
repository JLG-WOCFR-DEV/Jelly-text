// Plan 019, phase 2, lot 3: the player walks out of the town, across the meadow, down to the beach.
import {review,assert,state,ready} from './review-012-helpers.mjs';
import {walkTownTo} from './town-review-kit.mjs';
/** The game camera looks north. */
const GAME_AXIS=[0,1];
import {installVillageDate} from './village-date-clock.mjs';
import {createVillageDocument} from '../src/app/scene.ts';
import {NavGrid} from '#world/navgrid.ts';
import {groundAt,tileOf,townIsland} from '#world/island.ts';
import {TOWN,TOWN_SCALE as K} from '../src/physics/town-layout.ts';

const position=async page=>{const [x,y,z]=(await state(page)).mascot.split(',').map(Number);return {x,y,z};};
await review('island',async({browser,base,report,shot})=>{
 const date=new Date('2026-10-22T10:00:00+02:00'),doc=createVillageDocument(),nav=new NavGrid(doc),island=townIsland();
 const start=nav.nearest({x:-1.1,z:.1}),meadow=nav.nearest({x:-2.2,z:.1});
 // The westmost walking point at this latitude: the beach is the last strip before the sea.
 const beach=[...Array(60).keys()].map(n=>nav.nearest({x:-3.3+n*.02,z:.4})).find(p=>groundAt(island,...Object.values(tileOf(island,p.x,p.z)))==='sand');
 assert(beach,'the walk ends on the beach');report.goals={meadow,beach};
 doc.objects[0].position=[start.x,.22,start.z];doc.quality='balanced';
 const page=await browser.newPage({viewport:{width:1280,height:860}});page.setDefaultTimeout(90000);page.on('pageerror',e=>report.errors.push(String(e)));
 await installVillageDate(page,date);
 await page.addInitScript(doc=>{if(!sessionStorage.getItem('island-seeded')){localStorage.clear();localStorage.setItem('jelly-text-draft-v1',JSON.stringify(doc));indexedDB.deleteDatabase('jelly-save');sessionStorage.setItem('island-seeded','1');}},doc);
 await page.goto(new URL('apps/game/',base).href);await ready(page);
 await page.waitForFunction(()=>document.querySelector('canvas[data-engine]')?.dataset.tool==='explore'&&document.querySelector('canvas[data-engine]').dataset.grounded==='1');
 await shot(page,'01-depart-en-ville',{mascot:(await state(page)).mascot});

 report.walk=[];
 for(const [name,goal] of [['prairie',meadow],['plage',beach]]){
  const from=await position(page);
  for(const p of nav.path({x:from.x,z:from.z},goal))await walkTownTo(page,[p.x/K,p.z/K],{maxSteps:220,tolerance:.012,hopOverObstacles:true,axis:GAME_AXIS});
  const at=await position(page),s=await state(page);report.walk.push({name,at,grounded:s.grounded});
  assert(Math.hypot(at.x-goal.x,at.z-goal.z)<.06,`the player reaches the ${name} (${at.x.toFixed(2)}, ${at.z.toFixed(2)})`);
  assert(Math.abs(at.x)>TOWN.base.hx*K,`the ${name} lies beyond the town`);
  assert(at.y>.13&&at.y<.2,`standing on the island's ground at the ${name}, not in the sea (y ${at.y.toFixed(3)})`);
  await page.waitForTimeout(1200);await shot(page,`02-${name}`,{mascot:s.mascot});
 }
 const settled=await position(page);await page.waitForTimeout(3000);const later=await position(page);
 assert(Math.hypot(later.x-settled.x,later.z-settled.z)<.03,'nothing sends the player back to the town from the beach');
});
