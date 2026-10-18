import {recipeOutput} from './recipe-output.mjs';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const require=createRequire(import.meta.url);
export const {chromium}=require('/Users/legoussejerome/.grok/tools/node_modules/playwright-core');
export const assert=(ok,message)=>{if(!ok)throw new Error(message);};
export async function review(subject,run){
 const base=process.argv[2]??'http://127.0.0.1:5282/',out=process.argv[3]??recipeOutput(subject);
 await mkdir(out,{recursive:true});const browser=await chromium.launch({channel:'chrome',headless:false});
 const report={base,errors:[],steps:[]};const start=Date.now();
 const shot=async(page,name,extra={})=>{await page.screenshot({path:join(out,name+'.jpg'),type:'jpeg',quality:84});report.steps.push({name,...extra});console.log(name,JSON.stringify(extra));};
 try{await run({browser,base,out,report,shot});
  const page=browser.contexts().flatMap(c=>c.pages()).find(p=>!p.isClosed());
  if(page) report.cadence=await page.evaluate(()=>new Promise(resolve=>{const samples=[];let finished=false;let last=performance.now();const start=last;setTimeout(()=>{if(!finished){finished=true;resolve({frames:samples.length,seconds:(performance.now()-start)/1000,timedOut:true});}},5000);function tick(now){samples.push(now-last);last=now;if(now-start<2000)requestAnimationFrame(tick);else{if(finished)return;finished=true;samples.sort((a,b)=>a-b);resolve({frames:samples.length,seconds:(now-start)/1000,fps:samples.length/((now-start)/1000),p50ms:samples[Math.floor(samples.length*.5)],p95ms:samples[Math.floor(samples.length*.95)]});}}requestAnimationFrame(tick);}));
  assert(!report.errors.length,'no JavaScript errors');}
 catch(e){report.failure=String(e);throw e;}
 finally{report.elapsedSeconds=(Date.now()-start)/1000;await writeFile(join(out,'review.json'),JSON.stringify(report,null,2));await browser.close();}
}
export const state=page=>page.locator('canvas[data-engine]').evaluate(c=>({...c.dataset}));
export async function ready(page){
 await page.waitForSelector('#status[hidden]',{state:'attached',timeout:90000});await page.waitForTimeout(1200);
 const dismiss=page.getByTestId('help-dismiss');if(await dismiss.isVisible())await dismiss.click();
 const resume=page.getByRole('button',{name:'Reprendre',exact:true});if(await resume.isVisible())await resume.click();
}
export async function fresh(browser,base,report,options={}){
 const page=await browser.newPage({viewport:{width:1280,height:860},...options});page.setDefaultTimeout(90000);page.on('pageerror',e=>report.errors.push(String(e)));
 await page.goto(new URL('?decor=salon',base).href);await page.evaluate(()=>localStorage.clear());await page.reload();await ready(page);return page;
}
export const hold=async(page,key,ms)=>{await page.keyboard.down(key);await page.waitForTimeout(ms);await page.keyboard.up(key);};
export async function graft(page){
 await page.getByTestId('open-studio').click();await page.getByTestId('object-list').getByRole('button',{name:/^Lettre J/}).click();
 await page.getByTestId('position-x').fill('1.2');await page.getByTestId('position-z').fill('0');await page.getByTestId('apply-position').click();
 await page.keyboard.press('Escape');const resume=page.getByRole('button',{name:'Reprendre',exact:true});if(await resume.isVisible())await resume.click();
 await page.waitForFunction(()=>Number(document.querySelector('canvas[data-engine]').dataset.grafts)===1,{},{timeout:20000});
 await page.waitForTimeout(1000);
}
