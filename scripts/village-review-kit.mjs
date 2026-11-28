import {readFile} from 'node:fs/promises';
import {ready} from './review-012-helpers.mjs';
import {createVillageDocument} from '../src/app/scene.ts';
import {initialVillage} from '#sim/store.ts';
import {dailyPickups,dryPoint} from '#sim/items.ts';
import {beachShells} from '#world/finds.ts';
import {habitats} from '#world/habitats.ts';
import {LEVEL_TOP,levelAt,tileOf,townIsland} from '#world/island.ts';
import {installVillageDate} from './village-date-clock.mjs';
/** Finds lying on the ground on a day before anything is picked: the daily pickups and the shells on dry sand (phase 3, lot 5). */
export const groundFinds=(doc,day)=>dailyPickups(day,doc).length+beachShells(habitats(townIsland()),day).filter(p=>dryPoint(doc,p.x,p.z)).length;
export async function freshVillage(browser,base,report,options={}){
 const date=options.date??new Date('2026-10-22T10:00:00+02:00'),doc=options.doc??createVillageDocument();doc.quality=options.quality??'balanced';
 const save=options.save??initialVillage(date),page=await browser.newPage({viewport:options.viewport??{width:1280,height:860},hasTouch:!!options.touch,isMobile:!!options.touch});page.setDefaultTimeout(90000);page.on('pageerror',e=>report.errors.push(String(e)));
 await installVillageDate(page,date);await page.addInitScript(({doc,save})=>{if(sessionStorage.getItem('village-recipe-seeded'))return;localStorage.clear();localStorage.setItem('jelly-text-draft-v1',JSON.stringify(doc));localStorage.setItem('jelly-village-v1',JSON.stringify(save));indexedDB.deleteDatabase('jelly-save');sessionStorage.setItem('village-recipe-seeded','1');},{doc,save});
 await page.goto(base);await ready(page);return page;
}
/** The image at `src`, as the page receives it, is byte for byte the delivered portrait `id`: file names carry a hash in a build. */
export async function servesPortrait(page,src,id){
 const expected=await readFile(new URL(`../src/assets/item-icons/${id.replaceAll(':','-')}.png`,import.meta.url));
 const served=await page.evaluate(async src=>{const response=await fetch(src,{redirect:'error'});return response.ok&&new URL(response.url).origin===location.origin?Array.from(new Uint8Array(await response.arrayBuffer())):null;},src);
 return !!served&&Buffer.from(served).equals(expected);
}
/** The village save as the app stores it (IndexedDB, plan 019), flattened to the first format's shape the assertions read. */
export function readVillageSave(page){
 return page.evaluate(()=>new Promise((resolve,reject)=>{let created=false;const open=indexedDB.open('jelly-save');
  open.onupgradeneeded=()=>{created=true;open.transaction.abort();};
  open.onerror=()=>created?resolve(null):reject(open.error);
  open.onsuccess=()=>{const db=open.result;if(!db.objectStoreNames.contains('saves')){db.close();resolve(null);return;}
   const get=db.transaction('saves').objectStore('saves').get('village');
   get.onerror=()=>{db.close();reject(get.error);};
   get.onsuccess=()=>{db.close();if(typeof get.result!=='string')return resolve(null);const m=JSON.parse(get.result).modules;resolve({...m.village.data,version:1,herbarium:m.herbarium?.data,frost:m.frost?.data,world:m.world?.data,museum:m.museum?.data,orchard:m.orchard?.data,garden:m.garden?.data,tools:m.tools?.data,arrival:m.arrival?.data,journey:m.journey?.data,dropped:m.ground?.data});};};
 }));
}
/** Waits until the saved village satisfies `test`: writes reach IndexedDB asynchronously. */
export async function waitForVillageSave(page,test,timeout=30000){
 const until=Date.now()+timeout;
 for(;;){const save=await readVillageSave(page);if(save&&test(save))return save;if(Date.now()>until)throw new Error('sauvegarde attendue non écrite');await page.waitForTimeout(100);}
}
/**
 * Plan 020, C3: the action key does what the tool in hand does. Waits for the prompt `text`; where the place
 * first offers to take a tool ("Prendre · …"), takes it. Returns the prompt, ready for the key.
 */
export async function inHand(page,text){
 const target=page.getByTestId('village-target'),wanted=target.filter({hasText:text}),take=target.filter({hasText:'Prendre ·'});
 await wanted.or(take).first().waitFor();
 if(!(await wanted.count())){await page.keyboard.press('e');await wanted.waitFor();}
 return wanted;
}
/** Start above the walking surface, including a plateau; the centre at 22 cm intersects its 20.7 cm top. */
export function villageSpawnHeight(x,z){
 const island=townIsland(),tile=tileOf(island,x,z);
 return Math.max(.22,(tile?LEVEL_TOP[levelAt(island,tile.i,tile.j)]:0)+.1);
}
/** Puts the mascot at (x, z), dropped clear of the terrain, unless an explicit `y` is supplied. */
export async function moveVillagePlayer(page,x,z,y=villageSpawnHeight(x,z)){
 if(await page.getByTestId('village-panel').isVisible())await page.keyboard.press('Escape');
 if((await page.locator('canvas[data-engine]').getAttribute('data-tool'))==='explore')await page.keyboard.press('Escape');
 await page.waitForFunction(()=>!document.querySelector('canvas[data-engine]').dataset.transaction);
 await page.getByTestId('open-studio').click();await page.getByTestId('object-initial-blob').click();
 await page.getByTestId('position-x').fill((x*100).toFixed(1));await page.getByTestId('position-y').fill((y*100).toFixed(1));await page.getByTestId('position-z').fill((z*100).toFixed(1));await page.getByTestId('apply-position').click();
 await page.waitForFunction(p=>{const [x,,z]=document.querySelector('canvas[data-engine]').dataset.mascot.split(',').map(Number);return Math.hypot(x-p.x,z-p.z)<.01;},{x,z});
 await page.keyboard.press('Escape');await page.getByTestId('tool-explore').click();await page.waitForTimeout(250);
}

/** Selects an object in the real C2 grid before accessing its actions. */
export async function selectPocketItem(page,item,{touch=false}={}){
 const slot=page.locator(`.pocket-slot[data-item="${item}"]`).first();
 if(touch)await slot.tap();else await slot.click();
}

/** Opens a former banner entry through the real C7 launcher. No DOM bypass or application hook. */
export async function openVillageMenu(page,id,{touch=false}={}){
 const activate=locator=>touch?locator.tap():locator.click(),target=page.getByTestId(id);
 if(!await target.isVisible()){
  if(await page.getByTestId('village-panel').isVisible()){
   const back=page.getByTestId('phone-return');
   if(await back.isVisible())await activate(back);else await page.keyboard.press('Escape');
  }
  if(!await target.isVisible())await activate(page.getByTestId('village-phone'));
 }
 await activate(target);
}
