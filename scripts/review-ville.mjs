// Real Chrome: the candy mini-town renders, and the ghost walks into the fountain under its glowing statue.
import {createRequire} from 'node:module';import {mkdir,writeFile} from 'node:fs/promises';import {join} from 'node:path';
const require=createRequire(import.meta.url),{chromium}=require('/Users/legoussejerome/.grok/tools/node_modules/playwright-core');
const base=process.argv[2]??'http://127.0.0.1:5273/',out=process.argv[3]??'docs/verification/mini-ville-2026-10-18';await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:false,args:['--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--disable-background-timer-throttling']});const report={base,errors:[],steps:[]};
const assert=(ok,message)=>{if(!ok)throw new Error(message);};
try{
 const page=await browser.newPage({viewport:{width:1280,height:860}});page.on('pageerror',e=>report.errors.push(String(e)));
 page.on('response',r=>{if(r.status()>=400&&!r.url().includes('favicon'))report.errors.push(`${r.status()} ${r.url()}`);});
 await page.goto(base);await page.evaluate(()=>{localStorage.clear();localStorage.setItem('jelly-coach-enabled','0');});await page.reload();
 await page.waitForFunction(()=>document.querySelector('canvas[data-engine]')?.dataset.p95,null,{timeout:120000});await page.waitForTimeout(1200);
 const help=page.getByTestId('help-dismiss');if(await help.isVisible())await help.click();
 const state=()=>page.locator('canvas[data-engine]').evaluate(c=>({...c.dataset}));
 const pos=s=>s.mascot.split(',').map(Number);
 const shot=async(name,extra={})=>{await page.screenshot({path:join(out,name+'.jpg'),type:'jpeg',quality:88});report.steps.push({name,...extra});console.log(name,JSON.stringify(extra));};
 const play=async()=>{const resume=page.getByRole('button',{name:'Reprendre',exact:true});if(await resume.isVisible())await resume.click();};

 await page.getByTestId('settings').click();await page.locator('.panel-nav').getByRole('button',{name:'Scènes',exact:true}).click();
 await page.locator('[data-scene="town"]').click();await page.keyboard.press('Escape');await page.waitForFunction(()=>{const s=document.querySelector('canvas[data-engine]')?.dataset;return s?.floor==='town' && s.p95;},null,{timeout:120000});await play();await page.waitForTimeout(3500);
 const start=await state();await shot('01-mini-ville',{floor:start.floor,mascot:start.mascot,p95:start.p95,median:start.median});
 assert(start.floor==='town','the mini-town is the decor');

 // Walk the ghost to the fountain and into its water.
 await page.getByTestId('tool-explore').click();await page.waitForFunction(()=>document.querySelector('canvas[data-engine]').dataset.tool==='explore');
 const fountain=[-.2,-.24];let inPool=null;
 await page.keyboard.down('ArrowUp');
 for(let i=0;i<60&&!inPool;i++){await page.waitForTimeout(60);const [x,y,z]=pos(await state());if(Math.hypot(x-fountain[0],z-fountain[1])<.1&&y<.13)inPool={x,y,z};}
 await page.keyboard.up('ArrowUp');await page.waitForTimeout(700);
 const there=await state();await shot('02-fontaine-statue',{mascot:there.mascot});
 report.inPool=inPool;
 assert(inPool,'the ghost reaches the fountain and wades under the statue');
 await page.keyboard.press('Escape');await page.waitForTimeout(800);
 // Close-up on the statue: orbit-zoom towards the square.
 await page.mouse.move(640,470);await page.mouse.wheel(0,-900);await page.waitForTimeout(900);
 await shot('03-statue-gros-plan');
 const perf=await state();report.perf={p95:perf.p95,median:perf.median,frameSamples:perf.frameSamples};
 assert(!report.errors.length,`no browser error: ${report.errors.join(' | ')}`);
}catch(e){report.failure=String(e);throw e;}finally{await writeFile(join(out,'review.json'),JSON.stringify(report,null,2));await browser.close();}
