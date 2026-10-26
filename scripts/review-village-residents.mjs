import {execFileSync} from 'node:child_process';
import {review,assert,ready,state} from './review-012-helpers.mjs';
import {installVillageDate,setVillageDate} from './village-date-clock.mjs';
import {residentBudget} from '#sim/schedule.ts';
await review('village-residents',async({browser,base,report,shot})=>{
 const page=await browser.newPage({viewport:{width:1280,height:860}});page.setDefaultTimeout(120000);page.on('pageerror',e=>report.errors.push(String(e)));
 await installVillageDate(page,new Date('2026-10-22T10:00:00+02:00'));await page.addInitScript(()=>localStorage.clear());await page.goto(base);await ready(page);
 report.nativeFrameClock=await page.evaluate(()=>!window.__pwClock&&requestAnimationFrame.toString().includes('[native code]')&&performance.now.toString().includes('[native code]'));
 assert(report.nativeFrameClock,'frame measurements use the native browser clocks');
 report.load=[];report.presence=[];report.performance=[];
 for(const hour of [10,23]){
  await setVillageDate(page,new Date(`2026-10-22T${hour}:00:00+02:00`));await page.waitForTimeout(8000);
  const initial=await state(page);assert(Number(initial.villageOutside)===(hour===10?residentBudget():0),'scheduled presence');
  await page.evaluate(()=>{window.villageIntervals=[];window.villageMeasuring=true;let last=performance.now();function sample(now){if(!window.villageMeasuring)return;window.villageIntervals.push(now-last);last=now;requestAnimationFrame(sample);}requestAnimationFrame(sample);});
  report.load.push({hour,start:execFileSync('sysctl',['-n','vm.loadavg'],{encoding:'utf8'}).trim()});
  for(let step=0;step<18;step++){await page.waitForTimeout(10000);const s=await state(page);report.presence.push({hour,seconds:(step+1)*10,outside:s.villageOutside,villagers:JSON.parse(s.villagers),p95:s.p95});assert(Number(s.villageOutside)<=residentBudget(s.caustic==='256'),'outside budget');if(step===0||step===17)await shot(page,`${hour}h-${step+1}`,{state:s});}
  const perf=await page.evaluate(()=>{window.villageMeasuring=false;const a=window.villageIntervals.sort((a,b)=>a-b);return {frames:a.length,median:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)]};});report.performance.push({hour,...perf});
  report.load.at(-1).end=execFileSync('sysctl',['-n','vm.loadavg'],{encoding:'utf8'}).trim();
  if(hour===10){const first=JSON.parse(initial.villagers),last=JSON.parse((await state(page)).villagers);assert(first.some(a=>last.some(b=>b.id===a.id&&Math.hypot(a.x-b.x,a.z-b.z)>.03)),'residents walk in Chrome');}
 }
 for(const perf of report.performance)assert(perf.p95<=20,`p95 budget at ${perf.hour}: ${perf.p95} ms`);
 assert(report.presence.filter(p=>p.hour===10).every(p=>Number(p.outside)===residentBudget()),'the full village never falls back to the eco budget');
});
