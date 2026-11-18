// Supplemental B3 review: `node docs/verification/020/b3-controle-codex.mjs --rules`, or
// `node docs/verification/020/b3-controle-codex.mjs http://127.0.0.1:5274/ <output>` (through Portly).
import {review,assert,fresh,state} from '../../../scripts/review-012-helpers.mjs';
import {freshVillage,moveVillagePlayer,villageSpawnHeight} from '../../../scripts/village-review-kit.mjs';
import {generateIsland,groundAt,islandDecor,islandSolids,LEVEL_TOP,levelAt,tileCenter,townIsland} from '#world/island.ts';
import {islandPaths,pathMask} from '#world/paths.ts';
import {createVillageDocument} from '../../../src/app/scene.ts';
import {JellyWorld} from '../../../src/physics/world.ts';
import {bodyHalfHeight} from '../../../src/sdf/field.ts';

const island=townIsland(),decor=islandDecor(island);let plateau;
for(let j=2;j<island.depth-2&&!plateau;j++)for(let i=2;i<island.width-2&&!plateau;i++){
 const p=tileCenter(island,i,j);
 if(levelAt(island,i,j)===2&&[-1,0,1].every(a=>[-1,0,1].every(b=>levelAt(island,i+a,j+b)===2))&&decor.every(d=>Math.hypot(d.x-p.x,d.z-p.z)>.2))plateau=p;
}
assert(plateau,'a clear plateau fixture exists');
if(process.argv.includes('--rules')){
 for(let n=0;n<100;n++){
  const island=generateIsland(n?'codex-b3-'+n:'bonbon'),paths=islandPaths(island);
  assert(paths.length===6,`six paths on seed ${island.seed}`);
  assert(paths.every(p=>p.tiles.every((t,i)=>groundAt(island,t.i,t.j)==='grass'&&levelAt(island,t.i,t.j)<=1&&(!i||Math.abs(t.i-p.tiles[i-1].i)+Math.abs(t.j-p.tiles[i-1].j)===1))),`grass, level and adjacent tiles on seed ${island.seed}`);
  const lit=new Set(paths.flatMap(p=>p.tiles.map(t=>t.j*island.width+t.i)));
  assert(pathMask(island,paths).every((v,i)=>v===(lit.has(i)?255:0)),`mask on seed ${island.seed}`);
 }
 const object=createVillageDocument().objects[0],spawn=[];
 for(const y of [.22,villageSpawnHeight(plateau.x,plateau.z)]){
  const world=new JellyWorld();world.solids=islandSolids(island);
  const b=world.spawnBlob(object.flavor,true);b.mascot=true;b.mascotShape=object.mascotShape;b.config.fusionMode='off';b.cage=b.makeCage();
  b.px=plateau.x;b.pz=plateau.z;b.py=y;
  const initialBottom=y-bodyHalfHeight(b.toSample());
  for(let step=0;step<480;step++)world.step(null,false);
  spawn.push({initialY:y,initialBottom,settledY:b.py,bottom:b.py-bodyHalfHeight(b.toSample()),grounded:world.grounded(b)});
 }
 assert(spawn[0].bottom<LEVEL_TOP[2]-.02,'negative control: legacy 22 cm starts inside the plateau');
 assert(Math.abs(spawn[1].bottom-LEVEL_TOP[2])<.006&&spawn[1].grounded,'the height helper lands on the plateau');
 console.log(JSON.stringify({seeds:100,plateau,top:LEVEL_TOP[2],spawn},null,2));
}else await review('b3-controle-codex',async({browser,base,report,shot})=>{
 report.decor=[];
 for(let n=0;n<3;n++){
  const page=await fresh(browser,base,report,{viewport:{width:320,height:640},hasTouch:true,isMobile:true,deviceScaleFactor:2});
  await page.emulateMedia({reducedMotion:n===2?'reduce':'no-preference'});
  if(n===0)await page.evaluate(()=>{
   function slowOpening(event){
    const panel=document.querySelector('[data-testid="decor-panel"]');
    if(event.target!==panel||event.animationName!=='jello-in')return;
    document.removeEventListener('animationstart',slowOpening);
    const animation=panel.getAnimations().find(a=>a.animationName===event.animationName&&a.playState==='running');
    if(!animation){window.slowDecorOpening={active:false};return;}
    const time=animation.currentTime;
    animation.updatePlaybackRate(.1);
    animation.ready.then(()=>{window.slowDecorOpening={active:true,name:animation.animationName,time,rate:animation.playbackRate};});
   }
   document.addEventListener('animationstart',slowOpening);
  });
  await page.getByTestId('tool-more').click();await page.getByTestId('tc-menu-item-decor').click();
  const panel=page.getByTestId('decor-panel');
  const opening=n===0?await (await page.waitForFunction(()=>window.slowDecorOpening)).jsonValue():undefined;
  if(n===0)assert(opening?.active&&opening.name==='jello-in'&&opening.rate===.1,'the active Decor opening is actually slowed to one tenth');
  await page.waitForFunction(()=>{const n=document.querySelector('[data-testid="decor-panel"]');return n&&!n.getAnimations().some(a=>a.pending||a.playState==='running');});
  const layout=await panel.evaluate(n=>{const r=n.getBoundingClientRect();return {left:r.left,right:r.right,bottom:r.bottom,position:getComputedStyle(n).position,overflow:document.documentElement.scrollWidth-innerWidth,small:[...n.querySelectorAll('button,input[type="range"]')].map(b=>{const r=b.getBoundingClientRect();return [r.width,r.height];}).filter(([w,h])=>w<44||h<44)};});
  report.decor.push({n,...layout,opening});
  assert(layout.position==='fixed'&&layout.left>=0&&layout.right<=320&&layout.bottom<=640&&layout.overflow===0&&!layout.small.length,'settled Decor sheet fits, with strictly 44 px targets');
  await shot(page,`decor-${n}`,layout);await page.close();
 }
 const page=await freshVillage(browser,base,report);report.placement=[];
 for(const y of [undefined,LEVEL_TOP[2]+.06]){
  await moveVillagePlayer(page,plateau.x,plateau.z,y);
  await page.waitForFunction(()=>document.querySelector('canvas[data-engine]').dataset.grounded==='1');
  const s=await state(page),[x,h,z]=s.mascot.split(',').map(Number);report.placement.push({requestedY:y??'automatic',mascot:s.mascot});
  assert(Math.hypot(x-plateau.x,z-plateau.z)<.01&&h>LEVEL_TOP[2]+.02,'automatic and explicit heights both stand on the plateau');
 }
 await shot(page,'plateau',{placement:report.placement});await page.close();
});
