// Read-only C5 review probe. Run from the repository via Portly with <base> <out>.
import {review,assert,state} from '../../../scripts/review-012-helpers.mjs';
import {freshVillage,moveVillagePlayer} from '../../../scripts/village-review-kit.mjs';
import {createVillageDocument} from '../../../src/app/scene.ts';
import {initialVillage} from '#sim/store.ts';
import {dailyPickups} from '#sim/items.ts';
import {NavGrid} from '#world/navgrid.ts';
import {syllables} from '../../../src/jelly-sound.ts';

await review('c5-controle-codex',async({browser,base,report,shot})=>{
 const date=new Date('2026-10-01T10:00:00+02:00'),doc=createVillageDocument(),nav=new NavGrid(doc),save=initialVillage(date);
 save.ambience=.05;save.collected=dailyPickups(save.day,doc).map(p=>p.id);
 const g=doc.objects.find(o=>o.villager==='guimauve');doc.objects[0].position=[g.position[0],.22,g.position[2]+.08];
 const page=await freshVillage(browser,base,report,{doc,date,save});await page.getByTestId('tool-explore').click();
 await page.evaluate(async()=>{
  const url=performance.getEntriesByType('resource').map(e=>e.name).find(url=>new URL(url).pathname==='/src/jelly-sound.ts');
  if(!url)throw new Error('The actual sound module URL was not observed');
  const sound=await import(url),original=sound.JellyVoice.prototype.play,oscillator=AudioContext.prototype.createOscillator,raf=window.requestAnimationFrame.bind(window);
  window.__c5={module:url,calls:[],phase:'warmup',oscillators:0,delay:0,delayedFrames:0,setSound:sound.setSoundEnabled};
  AudioContext.prototype.createOscillator=function(){window.__c5.oscillators++;return oscillator.call(this);};
  sound.JellyVoice.prototype.play=function(cue){
   const start=window.__c5.oscillators,before=this.context?.state,gapMs=this.context?(this.context.currentTime-this.lastStart)*1000:null,live=this.live,result=original.call(this,cue);
   window.__c5.calls.push({phase:window.__c5.phase,at:performance.now(),oscillators:window.__c5.oscillators-start,before,after:this.context?.state,gapMs,live,cue});return result;
  };
  // Delay only the conversation's writing callback; the engine keeps its normal frame loop.
  window.requestAnimationFrame=function(callback){
   if(callback.name==='tick'&&callback.toString().includes('writing'))return raf(time=>{
    if(window.__c5.delay){window.__c5.delayedFrames++;setTimeout(()=>callback(performance.now()),window.__c5.delay);}else callback(time);
   });return raf(callback);
  };
 });
 const complete=()=>page.waitForFunction(()=>document.querySelector('[data-testid=conversation-line]')?.dataset.writing==='false');
 const speech=()=>page.locator('.conversation-readable').textContent();
 const prompt=page.getByTestId('village-target').filter({hasText:'Parler · Guimauve'});
 for(let n=0;n<8;n++){
  if(await prompt.isVisible())break;
  const pose=JSON.parse((await state(page)).villagers).find(v=>v.id==='guimauve');assert(pose,'Guimauve is outside');
  const spot=[[0,.075],[.075,0],[-.075,0],[0,-.075]].map(([dx,dz])=>({x:pose.x+dx,z:pose.z+dz})).find(p=>nav.safe(p));
  if(spot)await moveVillagePlayer(page,spot.x,spot.z);
  await page.waitForTimeout(150);
 }
 await prompt.waitFor();await page.keyboard.press('e');await complete();await page.waitForTimeout(300);
 const phase=async(name,sound=true,delay=0)=>page.evaluate(({name,sound,delay})=>{window.__c5.phase=name;window.__c5.setSound(sound);window.__c5.delay=delay;},{name,sound,delay});
 const next=async()=>{await page.getByRole('button',{name:'Discuter',exact:true}).click();return speech();};
 const calls=async(name)=>page.evaluate(name=>window.__c5.calls.filter(c=>c.phase===name),name);
 const voiced=rows=>rows.filter(c=>c.cue?.wobble===6&&c.cue?.wobbleDepth===.025);
 const summary=(text,rows)=>({text,expected:syllables(text).length,requested:voiced(rows).length,started:voiced(rows).filter(c=>c.oscillators===3).length,calls:rows});
 await phase('normal');let text=await next();await complete();report.normal=summary(text,await calls('normal'));
 assert(report.normal.started>0,'positive control: actual voice oscillators start');
 await phase('off',false);const countBefore=(await state(page)).babble;text=await next();await complete();await page.waitForTimeout(4300);
 report.masterOff={...summary(text,await calls('off')),before:countBefore,after:(await state(page)).babble};
 assert(report.masterOff.calls.length===0&&report.masterOff.before!==report.masterOff.after,'master off blocks both village sound paths while speech still requests syllables');
 await phase('resume');text=await next();await complete();report.resume=summary(text,await calls('resume'));assert(report.resume.started>0,'master on restores speech');
 await phase('mid');text=await next();await page.waitForFunction(()=>window.__c5.calls.some(c=>c.phase==='mid'&&c.oscillators===3));
 const before=await page.evaluate(()=>{window.__c5.setSound(false);return window.__c5.calls.filter(c=>c.phase==='mid');});const writing=await page.getByTestId('conversation-line').getAttribute('data-writing');await complete();await page.waitForTimeout(300);
 const after=await calls('mid');report.midMute={writing,before:before.length,after:after.length,...summary(text,after)};
 assert(writing==='true'&&after.length===before.length,'mid-sentence master off stops further synthesiser calls');
 await phase('slow',true,100);text=await next();await complete();report.slow={...summary(text,await calls('slow')),delayedFrames:await page.evaluate(()=>window.__c5.delayedFrames)};
 assert(report.slow.delayedFrames>0,'the controlled slow-writing condition was exercised');
 report.module=await page.evaluate(()=>window.__c5.module);await page.evaluate(()=>{window.__c5.delay=0;});await shot(page,'01-voix-apres-controles');await page.close();
});
