import {execFileSync} from 'node:child_process';
import {review,assert,state} from './review-012-helpers.mjs';
import {freshVillage} from './village-review-kit.mjs';
await review('village-performance',async({browser,base,report,shot})=>{
 report.measures=[];
 for(const quality of (process.argv.includes('--balanced')?['balanced']:['auto','balanced','eco']))for(const [kind,date] of [['jour','2026-10-22T10:00:00+02:00'],['nuit','2026-10-29T23:00:00+01:00']]){
  const page=await freshVillage(browser,base,report,{date:new Date(date),quality});await page.waitForTimeout(8000);
  assert(await page.evaluate(()=>!window.__pwClock&&requestAnimationFrame.toString().includes('[native code]')),'native RAF performance clock');const load=execFileSync('sysctl',['-n','vm.loadavg'],{encoding:'utf8'}).trim();
  const result=await page.evaluate(()=>new Promise(resolve=>{const intervals=[],counts=[];let last=performance.now(),start=last;function tick(now){intervals.push(now-last);last=now;counts.push(Number(document.querySelector('canvas[data-engine]').dataset.villageOutside));if(now-start<30000)requestAnimationFrame(tick);else{intervals.sort((a,b)=>a-b);resolve({frames:intervals.length,median:intervals[Math.floor(intervals.length*.5)],p95:intervals[Math.floor(intervals.length*.95)],outsideMin:Math.min(...counts),outsideMax:Math.max(...counts)});}}requestAnimationFrame(tick);}));
  report.measures.push({quality,kind,load,...result});await shot(page,`${quality}-${kind}`,{state:await state(page)});await page.close();
 }
 for(const measure of report.measures){assert(measure.outsideMax<=(measure.quality==='eco'?2:3),'population cap');if(measure.quality!=='eco'){assert(measure.outsideMin===3,`${measure.quality} qualification keeps three residents throughout`);assert(measure.p95<=20,`${measure.kind} ${measure.quality} p95 ${measure.p95}`);}}
});
