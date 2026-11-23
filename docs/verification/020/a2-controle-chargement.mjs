// Run with --import before review-village-tabs.mjs, followed by the explicit server URL.
import {chromium,studioBase} from '../../../scripts/review-012-helpers.mjs';
const villageUrl=studioBase(process.argv[2]);
villageUrl.hash='';
const imagePath='/__a2_noncritical.png';
const readyPrefix='[DEBUG-a2] application ready ';

const launch=chromium.launch.bind(chromium);
chromium.launch=async opts=>{
 const browser=await launch(opts);
 const makeContext=browser.newContext.bind(browser);
 const close=browser.close.bind(browser);
 const held=new Map(),ready=new Set();
 let visits=0;
 browser.close=async (...args)=>{
  const qualified=[...ready].sort((a,b)=>a-b);
  console.log('[DEBUG-a2] image encore retenue aux visites '+JSON.stringify(qualified));
  if(visits!==4||qualified.length!==4){
   console.error(`[DEBUG-a2] La sonde exige une image retenue aux quatre visites (${qualified.length}/${visits}).`);
   process.exitCode=1;
  }
  for(const release of held.values())release();
  await close(...args);
 };
 browser.newContext=async (...args)=>{
  const context=await makeContext(...args);
  const makePage=context.newPage.bind(context);
  context.newPage=async (...pageArgs)=>{
   const page=await makePage(...pageArgs);
   page.setDefaultNavigationTimeout(20000);
   return page;
  };
  await context.route(url=>url.origin===villageUrl.origin&&url.pathname===imagePath,async route=>{
   const visit=Number(new URL(route.request().url()).searchParams.get('visit'));
   console.log(`[DEBUG-a2] image retenue à la visite ${visit}`);
   await new Promise(resolve=>{held.set(visit,resolve);setTimeout(resolve,60000).unref();});
   held.delete(visit);
   await route.abort().catch(()=>{});
  });
  await context.route(villageUrl.href,async route=>{
   const response=await route.fetch(),visit=++visits;
   const body=(await response.text()).replace('</body>',`<img hidden alt="" data-a2-visit="${visit}" src="${imagePath}?visit=${visit}"></body>`);
   await route.fulfill({response,body});
  });
  await context.addInitScript(prefix=>{
   const observer=new MutationObserver(()=>{
    if(!document.querySelector('#status[hidden]'))return;
    observer.disconnect();
    const image=document.querySelector('img[data-a2-visit]');
    console.debug(prefix+JSON.stringify({visit:Number(image?.dataset.a2Visit),state:document.readyState,complete:image?.complete}));
   });
   observer.observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
  },readyPrefix);
  context.on('console',message=>{
   const log=message.text();if(!log.startsWith(readyPrefix))return;
   console.log(log);
   const {visit,state,complete}=JSON.parse(log.slice(readyPrefix.length));
   if(state==='interactive'&&complete===false&&held.has(visit))ready.add(visit);
  });
  return context;
 };
 return browser;
};
