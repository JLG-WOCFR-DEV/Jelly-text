// Plan 020, lot B4: what stands on the island touches its ground, and the town's baked light meets the island's.
// 1. Contact shadows, A/B on the same view (`contactOff`): under the trees and gumdrops of the island, under the player,
//    and under a bench set down in a meadow. In the village they used to lie on the salon's floor, under the ground.
// 2. The seam between the baked town and the island: the brightness of each side at 10 h, 23 h, dawn and dusk.
import {review,assert,state,ready} from './review-012-helpers.mjs';
import {installVillageDate} from './village-date-clock.mjs';
import {createVillageDocument} from '../src/app/scene.ts';
import {initialVillage} from '#sim/store.ts';

const canvas='canvas[data-engine]';
await review('island-anchoring',async({browser,base,report,shot})=>{
 const lab=await browser.newPage();
 const pixels=async(page,clip)=>(await page.screenshot({clip,type:'png'})).toString('base64');
 const compare=async(a,b)=>{await lab.bringToFront();return lab.evaluate(async({a,b})=>{
   const load=async data=>{const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const g=c.getContext('2d');g.drawImage(img,0,0);return g.getImageData(0,0,c.width,c.height).data;};
   const on=await load(a),off=b?await load(b):null,n=on.length/4,L=(d,i)=>.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];
   let sum=0,r=0,g=0,bl=0,darker=0,lighter=0;for(let i=0;i<on.length;i+=4){sum+=L(on,i);r+=on[i];g+=on[i+1];bl+=on[i+2];if(off){const d=L(on,i)-L(off,i);if(d<-6)darker++;if(d>6)lighter++;}}
   return {luminance:+(sum/n).toFixed(2),rgb:[r/n,g/n,bl/n].map(v=>+v.toFixed(1)),darker:off?+(darker/n).toFixed(4):null,lighter:off?+(lighter/n).toFixed(4):null};},{a,b});};
 const open=async(at,iso,tag,furniture=[])=>{
  const date=new Date(iso),doc=createVillageDocument(),save=initialVillage(date);doc.objects[0].position=[at.x,.22,at.z];doc.quality='balanced';
  if(furniture.length)save.world={version:1,furniture};
  const page=await browser.newPage({viewport:{width:1280,height:860}});page.setDefaultTimeout(120000);page.on('pageerror',e=>report.errors.push(String(e)));
  await installVillageDate(page,date);
  await page.addInitScript(({doc,save,tag})=>{if(!sessionStorage.getItem(tag)){localStorage.clear();localStorage.setItem('jelly-text-draft-v1',JSON.stringify(doc));localStorage.setItem('jelly-village-v1',JSON.stringify(save));indexedDB.deleteDatabase('jelly-save');sessionStorage.setItem(tag,'1');}},{doc,save,tag});
  await page.goto(new URL('apps/game/',base).href);await ready(page);
  await page.waitForFunction(s=>document.querySelector(s)?.dataset.tool==='explore'&&document.querySelector(s).dataset.grounded==='1',canvas);
  // Enough frames for the camera to arrive and the lightmaps to settle, however slow the machine.
  await page.evaluate(()=>new Promise(r=>{let n=0;const t=()=>{if(++n>=240)r();else requestAnimationFrame(t);};requestAnimationFrame(t);}));await page.waitForTimeout(1200);
  return page;
 };
 const frames=page=>page.evaluate(()=>new Promise(r=>{let n=0;const t=()=>{if(++n>=12)r();else requestAnimationFrame(t);};requestAnimationFrame(t);}));
 const ab=async(page,clip,name)=>{
  const on=await pixels(page,clip);await page.locator(canvas).evaluate(c=>{c.dataset.contactOff='1';});await frames(page);
  const off=await pixels(page,clip);await shot(page,`${name}-sans`);await page.locator(canvas).evaluate(c=>{delete c.dataset.contactOff;});await frames(page);
  return compare(on,off);
 };

 // 1. In a grove west of the town, with a bench set down beside the player.
 const grove=await open({x:-1.75,z:.2},'2026-10-22T10:00:00+02:00','anchor-grove',[{item:'bench',position:[-1.62,.117,.32]}]);
 await shot(grove,'01-bosquet-avec',{mascot:(await state(grove)).mascot});
 report.grove=await ab(grove,{x:0,y:80,width:1280,height:700},'01-bosquet');
 // Under the player: a band of ground just below the gel's foot, at the picture's centre (not the gel itself, whose
 // face blinks between two pictures).
 report.player=await ab(grove,{x:560,y:480,width:160,height:22},'02-sous-le-joueur');
 report.bench=await ab(grove,{x:700,y:380,width:320,height:200},'03-sous-le-banc');
 await grove.close();
 // Between the two pictures a bug or a leaf may move: what lightens is that, and stays small beside what the shadows darken.
 assert(report.grove.darker>=.01&&report.grove.lighter<=report.grove.darker/3,`contact shadows darken the grove's ground, and lighten nothing (${JSON.stringify(report.grove)})`);
 assert(report.player.darker>=.2&&report.player.lighter<=.02,`the player has its shadow on the island's ground (${JSON.stringify(report.player)})`);
 assert(report.bench.darker>=.01,`so does a bench set down in the meadow (${JSON.stringify(report.bench)})`);

 // 2. The seam at four hours, west of the town: the island's grass left, the town's ground right.
 report.seam={};
 for(const [hour,iso] of [['10h','2026-10-22T10:00:00+02:00'],['23h','2026-10-22T23:00:00+02:00'],['06h30','2026-10-22T06:30:00+02:00'],['18h30','2026-10-22T18:30:00+02:00']]){
  const page=await open({x:-1.36,z:.3},iso,'anchor-seam-'+hour);
  const island=await compare(await pixels(page,{x:470,y:600,width:200,height:180})),town=await compare(await pixels(page,{x:830,y:560,width:120,height:60}));
  report.seam[hour]={island:island.rgb,town:town.rgb,ratio:+(town.luminance/island.luminance).toFixed(3)};
  await shot(page,`04-limite-${hour}`,report.seam[hour]);await page.close();
 }
 const noon=report.seam['10h'].ratio;report.seamShift=Object.fromEntries(Object.entries(report.seam).map(([h,v])=>[h,+(v.ratio/noon-1).toFixed(3)]));
 // The two sides differ by their colours (a paved town, a meadow); what must not change with the hour is how they compare.
 assert(Math.abs(report.seamShift['23h'])<=.05,`at 23 h the town and the island keep the brightness they have at 10 h, to 5 % (${JSON.stringify(report.seamShift)})`);
 await lab.close();
});
