import {execFileSync} from 'node:child_process';
import {review,assert,state} from './review-012-helpers.mjs';
import {freshVillage} from './village-review-kit.mjs';
import {dayEvents} from '#sim/events.ts';
import {setVillageDate} from './village-date-clock.mjs';
import {residentBudget} from '#sim/schedule.ts';
await review('village-events',async({browser,base,report,shot})=>{
 let date=new Date(2026,9,22,10);const dates={};for(const kind of ['market','festival','rain']){while(!dayEvents(`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`)[kind])date.setDate(date.getDate()+1);dates[kind]=new Date(date);date.setDate(date.getDate()+1);}
 const page=await freshVillage(browser,base,report,{date:dates.market});await page.getByTestId('frame-all').click();await page.waitForTimeout(1500);assert((await state(page)).villageEvent.includes('Marché'),'Sunday market announced');await shot(page,'01-marche',{state:await state(page)});
 dates.festival.setHours(23);await setVillageDate(page,dates.festival);await page.waitForTimeout(8000);assert(Number((await state(page)).villageOutside)===residentBudget(),'the whole village at the festival');const flies=JSON.parse((await state(page)).villageFireflies);assert(flies.length===90,'ninety visible festival fireflies');await shot(page,'02-fete-des-lucioles',{state:await state(page)});
 report.load=execFileSync('sysctl',['-n','vm.loadavg'],{encoding:'utf8'}).trim();
 const performance=await page.evaluate(()=>new Promise(resolve=>{const intervals=[];let last=performance.now(),start=last;function tick(now){intervals.push(now-last);last=now;if(now-start<30000)requestAnimationFrame(tick);else{intervals.sort((a,b)=>a-b);resolve({frames:intervals.length,median:intervals[Math.floor(intervals.length*.5)],p95:intervals[Math.floor(intervals.length*.95)]});}}requestAnimationFrame(tick);}));report.performance=performance;
 assert(Number((await state(page)).villageOutside)===residentBudget(),'festival population kept after measurement');
 await setVillageDate(page,dates.rain);await page.waitForTimeout(1500);assert((await state(page)).villageRain==='true','sprinkle rain visible');await shot(page,'03-pluie-de-vermicelles',{state:await state(page)});await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(300);assert((await state(page)).villageRain==='false','reduced motion removes rain');await shot(page,'04-pluie-desactivee');
 report.dates=Object.fromEntries(Object.entries(dates).map(([k,d])=>[k,d.toISOString()]));assert(performance.p95<=20,`festival p95 ${performance.p95} ms`);
});
