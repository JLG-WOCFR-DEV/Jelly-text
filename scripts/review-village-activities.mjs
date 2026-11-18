import {review,assert,state} from './review-012-helpers.mjs';
import {readFile} from 'node:fs/promises';
import {freshVillage,moveVillagePlayer,readVillageSave,waitForVillageSave,inHand} from './village-review-kit.mjs';
import {createVillageDocument} from '../src/app/scene.ts';
import {initialVillage} from '#sim/store.ts';
import {ITEMS,dailyPickups,dryPoint} from '#sim/items.ts';
import {hash} from '#sim/clock.ts';
import {CAST_REACH,fishShadows} from '#world/shadows.ts';
import {NET_REACH} from '#world/bugs.ts';
import {habitatOf,habitats} from '#world/habitats.ts';
import {beachShells} from '#world/finds.ts';
import {CRITTERS,critter,unassessedFossil} from '#sim/critters.ts';
import {townIsland,tileOf,groundAt} from '#world/island.ts';
import {TOWN,TOWN_SCALE as K} from '../src/physics/town-layout.ts';
import {MUSEUM} from '#sim/museum.ts';
await review('village-activities',async({browser,base,report,shot})=>{
 report.cards=[];
 const discovery=async(page,id,label,finish='keyboard')=>{
  const found=critter(id),card=page.getByTestId('catch-card'),panel=page.getByTestId('village-panel');await card.waitFor();
  assert(await card.getAttribute('data-species')===id,`first ${found.kind}: the right species has its card`);
  assert(await card.locator('h2').textContent()===found.name&&await card.locator('.catch-phrase').textContent()===found.description,'the card names the catch and gives its own phrase');
  const portrait=await card.locator('img').evaluate(async image=>{
   await image.decode();
   return {src:image.currentSrc,width:image.naturalWidth,height:image.naturalHeight};
  });
  assert(portrait.width===128&&portrait.height===128,'the C1 portrait decodes at its native size');
  const source=new URL(portrait.src);
  assert(source.origin===new URL(page.url()).origin,'the portrait is served by the game');
  const expected=await readFile(new URL(`../src/assets/item-icons/${id}.png`,import.meta.url));
  const response=await page.request.get(source.href,{maxRedirects:0});
  assert(response.ok()&&(await response.body()).equals(expected),`${id}: the card loads the portrait of its own species`);
  assert((await card.textContent()).includes('Nouveau !')&&(await card.textContent()).includes('Bonbonthèque'),'new discovery is named for the Bonbonthèque');
  assert(await panel.getAttribute('aria-label')===`Première découverte · ${found.name}`&&await page.getByTestId('catch-continue').evaluate(b=>b===document.activeElement),'the named dialog focuses its continue button');
  const saved=await waitForVillageSave(page,s=>s.collection[id]);assert(saved.pockets.some(p=>p.item===id)&&!saved.museum.donated[id],'the card follows a saved discovery, not a museum donation');
  await page.keyboard.press('Tab');await page.keyboard.press('Shift+Tab');assert(await page.getByTestId('catch-continue').evaluate(b=>b===document.activeElement),'focus stays within the card');
  for(const width of [1440,390,320]){await page.setViewportSize({width,height:width===1440?900:740});await page.waitForTimeout(250);assert(await card.evaluate(c=>{const b=c.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight;}),'the catch fits the viewport');await shot(page,`${label}-${width}`);}
  await page.emulateMedia({reducedMotion:'reduce'});assert(await card.locator('img').evaluate(i=>getComputedStyle(i).animationName==='none'),'reduced motion disables the reveal');
  report.cards.push({id,kind:found.kind,name:found.name,phrase:found.description,portrait:portrait.src,accessible:await panel.ariaSnapshot(),saved:true});
  if(finish==='pad'){
   await page.evaluate(()=>{window.__catchPads=navigator.getGamepads.bind(navigator);window.__catchA=false;navigator.getGamepads=()=>[{connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:16},(_,i)=>({pressed:i===0&&window.__catchA}))}];});
   await page.waitForTimeout(250);await page.evaluate(()=>{window.__catchA=true;});await page.waitForTimeout(200);await page.evaluate(()=>{window.__catchA=false;});await page.waitForTimeout(200);await page.evaluate(()=>{navigator.getGamepads=window.__catchPads;});
  }else if(finish==='touch')await page.getByTestId('catch-continue').tap();else await page.keyboard.press('e');
  await card.waitFor({state:'hidden'});await page.emulateMedia({reducedMotion:'no-preference'});await page.setViewportSize({width:1280,height:860});
 };
 const doc=createVillageDocument(),tree=TOWN.trees[6];let date,save,marker;
 const clear=p=>!TOWN.trees.some(t=>Math.hypot(p.x-t[0]*K,p.z-t[1]*K)<.13)&&!TOWN.buildings.filter(b=>['hall','bakery','patisserie'].includes(b.id)).some(b=>Math.hypot(p.x-(b.x+b.w*.3)*K,p.z-(b.z+b.d/2+.04)*K)<.2);
 for(let d=22;d<=31;d++){date=new Date(2026,9,d,10);save=initialVillage(date);const items=dailyPickups(save.day,doc);marker=items[hash(save.day)%items.length];if(clear(marker))break;}
 save.pockets=[{item:'rod',quantity:1},{item:'net',quantity:1},{item:'shovel',quantity:1}];save.tools.held='net';save.collected=dailyPickups(save.day,doc).map(p=>p.id);doc.objects[0].position=[tree[0]*K+.09,.22,tree[1]*K];
 const page=await freshVillage(browser,base,report,{doc,date,save,touch:true});await page.getByTestId('tool-explore').click();await page.getByTestId('village-target').filter({hasText:'Secouer'}).waitFor();await page.keyboard.press('e');await page.waitForTimeout(250);assert(Number((await state(page)).villagePickups)>=1,'cotton fell from tree');await shot(page,'01-arbre-secoue');
 // Fishing at a shadow, from the bank behind it.
 const fishState=async()=>{const d=await state(page);return {shadows:JSON.parse(d.villageShadows||'[]'),yaw:Number(d.mascot.split(',')[3])};};
 const {shadows,yaw}=await fishState();report.shadows=shadows.length;
 assert(shadows.length>=12&&['sea','mouth','river'].every(p=>shadows.some(s=>s.place===p)),`shadows swim in the sea, the mouths and the river (${shadows.length})`);
 // The town's river first, then any shore: the bank must lie behind the shadow as the mascot faces.
 const island=townIsland(),inTown=s=>{const t=tileOf(island,s.x,s.z);return groundAt(island,t.i,t.j)==='town';};
 const ranked=[...fishShadows(habitats(island),save.day,10)].sort((a,b)=>Number(inTown(b))-Number(inTown(a)));
 let spot=null;for(const s of ranked)for(let r=.05;r<=CAST_REACH-.05&&!spot;r+=.005){const x=s.x-Math.sin(yaw)*r,z=s.z-Math.cos(yaw)*r;if(dryPoint(doc,x,z,.02))spot={shadow:s,x,z};}
 assert(spot,'a shadow can be fished from its bank');report.shadow={id:spot.shadow.id,place:spot.shadow.place,size:spot.shadow.size,catch:spot.shadow.catch};
 await moveVillagePlayer(page,spot.x,spot.z);
 // Plan 020, C3: nobody fishes with the net in hand. Over a shadow, the key first offers the rod.
 const target=page.getByTestId('village-target'),cast=target.filter({hasText:'Pêcher ·'});
 await target.filter({hasText:'Prendre · canne à guimauves'}).waitFor();
 assert((await state(page)).heldTool==='net'&&!(await cast.count()),'net in hand at the water: no fishing, the rod is offered');await target.locator('img').evaluate(i=>i.decode());assert((await target.locator('img').getAttribute('src')).includes('/rod'),'Prendre shows the proposed rod beside its text');await page.waitForTimeout(600);await shot(page,'02a-filet-en-main');
 await page.keyboard.press('e');await page.getByTestId('announcer').filter({hasText:'Canne à guimauves en main'}).waitFor();
 await cast.waitFor();await cast.locator('img').evaluate(i=>i.decode());assert((await cast.locator('img').getAttribute('src')).includes('/rod'),'Pêcher shows the held rod beside its text');report.label=await cast.textContent();
 assert((await state(page)).heldTool==='rod'&&(await state(page)).toolGesture==='','the rod is in hand, and taking it is no gesture');
 assert(/ombre/.test(report.label),`the target names the shadow's size (${report.label})`);await shot(page,'02-ombre-en-vue');
 await page.keyboard.press('e');await page.waitForFunction(()=>document.querySelector('canvas[data-engine]').dataset.villageFishing==='bite');await shot(page,'03-touche');
 assert((await state(page)).toolGesture==='rod:1','casting swings the rod');
 await page.getByTestId('announcer').filter({hasText:'La prise est repartie'}).waitFor();
 assert((await fishState()).shadows.some(s=>s.id===spot.shadow.id),'a missed strike leaves the shadow');
 await cast.waitFor();await page.keyboard.press('e');await page.waitForFunction(()=>document.querySelector('canvas[data-engine]').dataset.villageFishing==='bite');await page.keyboard.press('e');await page.waitForTimeout(300);await shot(page,'04-prise-reussie');
 let bag=await readVillageSave(page);
 assert(bag.pockets.some(p=>p.item===spot.shadow.catch)&&bag.collection[spot.shadow.catch],`the shadow's catch entered the pockets (${spot.shadow.catch})`);
 assert(!(await fishState()).shadows.some(s=>s.id===spot.shadow.id),'the caught shadow is gone');
 await discovery(page,spot.shadow.catch,'04-carte-poisson');
 // A bug of the hour, netted from dry ground within the net's reach: in October at 10 h, ants and gnats wait by the town's benches.
 const bugs=JSON.parse((await state(page)).villageBugs||'[]');report.bugs=bugs.length;
 assert(bugs.length>=8&&bugs.some(b=>b.place==='town'),`bugs are out in the morning (${bugs.length})`);
 let net=null;for(const b of bugs.filter(b=>b.pose==='resting'&&b.place==='town'))for(let r=.04;r<=NET_REACH-.02&&!net;r+=.01)for(let a=0;a<16&&!net;a++){const x=b.x+Math.cos(a*Math.PI/8)*r,z=b.z+Math.sin(a*Math.PI/8)*r;if(dryPoint(doc,x,z,.02)&&clear({x,z}))net={bug:b,x,z};}
 assert(net,'a town bug can be reached from dry ground');report.bug={id:net.bug.id,catch:net.bug.catch};
 await moveVillagePlayer(page,net.x,net.z);await inHand(page,'Attraper');assert((await state(page)).heldTool==='net','over a bug the net is taken back');const swings=Number((await state(page)).toolGesture.split(':')[1]);await page.keyboard.press('e');await page.waitForFunction(n=>document.querySelector('canvas[data-engine]').dataset.toolGesture===`net:${n+1}`,swings);await page.waitForTimeout(300);await shot(page,'05-insecte-attrape');
 bag=await readVillageSave(page);const netted=bag.pockets.find(p=>bugs.some(b=>b.catch===p.item));
 assert(netted&&bag.collection[netted.item],'a netted bug entered the pockets and the collection');
 assert(Object.keys(bag.daily).some(k=>k.startsWith('bug:')),'the netted bug is gone for the day');
 await discovery(page,netted.item,'05-carte-insecte','touch');
 // A fossil under a crack in the meadow, dug with the shovel; then a shell picked up on the beach.
 const digs=JSON.parse((await state(page)).villageDigs||'[]');report.digs=digs.length;
 assert(digs.length===4,`four fossil cracks with a shovel in the pockets (${digs.length})`);
 const flying=JSON.parse((await state(page)).villageBugs||'[]'),crack=digs.find(d=>habitatOf(habitats(island),d.x,d.z)==='meadow'&&dryPoint(doc,d.x,d.z,.02)&&!flying.some(b=>Math.hypot(b.x-d.x,b.z-d.z)<.14));assert(crack,'a crack lies in a meadow');
 await moveVillagePlayer(page,crack.x,crack.z);await inHand(page,'fissure');await page.keyboard.press('e');await page.waitForTimeout(300);await shot(page,'06-fossile');
 bag=await readVillageSave(page);const fossil=bag.pockets.map(p=>unassessedFossil(p.item)).find(Boolean);
 assert(fossil&&bag.daily[`dig:${crack.id}`]&&!bag.collection[fossil],'the fossil came up, still to be assessed, and its crack is dug');report.fossil=fossil;
 assert(!JSON.parse((await state(page)).villageDigs).some(d=>d.id===crack.id),'the dug crack is gone');
 assert(!await page.getByTestId('catch-card').isVisible(),'a dug fossil stays secret until assessed');
 const tower=TOWN.buildings.find(b=>b.id===MUSEUM.building);await moveVillagePlayer(page,(tower.x+tower.w*.3)*K,(tower.z+tower.d/2+.04)*K);
 await target.filter({hasText:'Bonbonthèque'}).waitFor();await page.keyboard.press('e');await page.getByTestId('museum-assess').click();
 await discovery(page,fossil,'06-carte-fossile','pad');await page.getByTestId('museum-visit').waitFor();assert(!await page.getByTestId('catch-card').isVisible(),'continuing returns to the curator');await page.keyboard.press('Escape');
 const shell=beachShells(habitats(island),save.day).find(p=>dryPoint(doc,p.x,p.z,.02));assert(shell,'a shell lies on dry sand');
 await moveVillagePlayer(page,shell.x,shell.z);await page.keyboard.press('e');await page.waitForTimeout(300);await shot(page,'07-coquillage');
 bag=await readVillageSave(page);assert(bag.pockets.some(p=>p.item===shell.item)&&bag.collected.includes(shell.id),`the shell was picked up (${shell.item})`);report.shell=shell.item;
 await moveVillagePlayer(page,marker.x,marker.z);await inHand(page,'Déterrer');await page.keyboard.press('e');await page.waitForTimeout(300);await shot(page,'08-tresor');bag=await readVillageSave(page);assert(bag.pockets.some(p=>p.item==='treasure'),'daily treasure');report.day=save.day;
 await page.close();
 // The same real net action with an old collection, then with full pockets: neither creates a first-discovery card.
 report.noCard=[];
 for(const mode of ['new','known','full']){const full=mode==='full';
  const oldDoc=createVillageDocument(),old=initialVillage(date);oldDoc.objects[0].position=[net.x,.22,net.z];old.tools.held='net';
  old.pockets=full?[{item:'net',quantity:1},...ITEMS.filter(i=>i.id!=='net').slice(0,19).map(i=>({item:i.id,quantity:1}))]:[{item:'net',quantity:1}];
  if(mode==='known')for(const c of CRITTERS.filter(c=>c.kind==='bug'))old.collection[c.id]=old.day;
  old.collected=dailyPickups(old.day,oldDoc).map(p=>p.id);
  const again=await freshVillage(browser,new URL('apps/game/',base).href,report,{doc:oldDoc,date,save:old,touch:true});await again.getByTestId('village-target').filter({hasText:'Attraper'}).waitFor();await again.keyboard.press('e');
  await again.getByTestId('announcer').filter({hasText:full?'Tes poches sont pleines':'Attrapé :'}).waitFor();
  if(mode==='new'){const caught=(await waitForVillageSave(again,s=>s.pockets.some(p=>critter(p.item)?.kind==='bug'))).pockets.find(p=>critter(p.item)?.kind==='bug');await discovery(again,caught.item,'09-carte-dans-le-jeu','touch');await again.close();continue;}
  assert(!await again.getByTestId('catch-card').isVisible(),full?'failed catch has no card':'known species has no first-discovery card');
  const after=await waitForVillageSave(again,s=>full?s.tools.wear.net===old.tools.wear.net:Object.keys(s.daily).some(k=>k.startsWith('bug:')));
  assert(full?after.pockets.length===20:after.pockets.some(p=>critter(p.item)?.kind==='bug'),'the action really failed or really netted a known bug');report.noCard.push(full?'full pockets':'known species');await again.close();
 }
});
