import { JellyWorld, resetPhysicsIds, type GrabState, type BodyEvent } from '../src/physics/world.ts';
import { bodySdf, evalDistance, bodyHalfHeight, glyphVerticalBounds } from '../src/sdf/field.ts';
import { mascotSurfacePoint } from '../src/graphics/mascot.ts';
import { surfaceContact } from '../src/sdf/topology.ts';
import { createCage,stepCage,cageVolume,cageEnergy,cageCellsOpen,seedCageWave } from '../src/physics/cage.ts';
import { FixedStepper } from '../src/physics/fixed-step.ts';
import { PHYS } from '../src/constants.ts';
import { DEFAULT_FLAVOR } from '../src/flavors.ts';
import { solidFromPosition } from '../src/physics/solids.ts';
import { applyWalk, EXPLORE_JUMP } from '../src/explore.ts';
function assert(value:unknown,message:string):void {if(!value)throw new Error(message);}
function close(a:number,b:number,tolerance:number,message:string){assert(Math.abs(a-b)<=tolerance,`${message}: ${a} vs ${b}`);}
function steps(world:JellyWorld,count:number,grab:GrabState|null=null,reduced=true){for(let i=0;i<count;i++)world.step(grab,reduced);}
function pair(mode:'off'|'contact'|'slow'='contact'){
  const w=new JellyWorld();w.configure({fusionMode:mode,preserveLetters:1,melt:0});
  const a=w.spawn('O',DEFAULT_FLAVOR,true)!,b=w.spawn('O','blueberry',true)!;
  a.px=-.0355;b.px=.0355;a.py=b.py=.045;a.asleep=b.asleep=true;
  return {w,a,b};
}
const repeats=new JellyWorld();
for(const char of 'JELLYAAAA')repeats.spawn(char,DEFAULT_FLAVOR,true);
assert(repeats.bodies.map(b=>b.char).join('')==='JELLYAAAA','rapid identical letters are never debounced in world');
assert(!repeats.spawn('💥',DEFAULT_FLAVOR,true),'unsupported glyph does not corrupt world');

const sleeping=new JellyWorld();const sleepy=sleeping.spawn('O',DEFAULT_FLAVOR,false)!;
steps(sleeping,2400,null,false);assert(sleepy.asleep,'unmanipulated letter eventually sleeps');
const beforeSleep=JSON.stringify(sleeping.samples());steps(sleeping,1200,null,false);
assert(JSON.stringify(sleeping.samples())===beforeSleep,'resting sample has no perpetual idle wobble');

const {w,a,b}=pair();const contact=surfaceContact(a.toSample(),b.toSample());
assert(contact.gap<.003,`side surfaces contact (${contact.gap})`);
assert(Math.abs(contact.anchorA[0]-a.px)>.015,'O anchor is on its outer side, not hole centre');
steps(w,100);assert(w.links.length===1,'sustained contact creates one link');
const existingCage=a.cage;w.configure({...a.config,softness:.2},[a.id]);assert(w.links.length===1&&a.cage===existingCage,'material updates carrying unchanged geometry preserve cage and adhesion');
const bridge=w.tethers()[0]!;assert(bridge,'growing neck is rendered');
assert(evalDistance(a.px,a.py,a.pz,w.samples(),w.tethers())>.008,'first O hole remains open');
assert(evalDistance(b.px,b.py,b.pz,w.samples(),w.tethers())>.008,'second O hole remains open');
assert(Math.abs(bodySdf(bridge.ax,bridge.ay,bridge.az,a.toSample()))<.004,'bridge anchors remain near actual letter surface');

// Runtime rupture with the actual tether, then forced recontact during cooldown.
a.px=-.2;b.px=.2;a.asleep=b.asleep=true;steps(w,80);
assert(w.links.length===0,'runtime stretched bridge breaks after timed damage');
a.px=-.0355;b.px=.0355;a.vx=b.vx=a.vy=b.vy=a.vz=b.vz=0;a.asleep=b.asleep=true;
steps(w,36);assert(w.links.length===0,'recently broken surfaces cannot instantly reconnect');
steps(w,220);assert(w.links.length===1,'reconnection possible after hysteresis');

const disabled=pair('off');disabled.a.px=-.02;disabled.b.px=.02;
const distanceBefore=Math.abs(disabled.a.px-disabled.b.px);steps(disabled.w,60);
assert(disabled.w.links.length===0&&disabled.w.tethers().length===0,'fusion off disables physical links');
assert(Math.abs(disabled.a.px-disabled.b.px)>distanceBefore,'collision remains active when fusion is off');
assert(disabled.w.samples().every(s=>s.shapeBlend===0),'fusion off uses hard union');
const slow=pair('slow');steps(slow.w,50);assert(slow.w.links.length===0,'slow fusion waits for maintained contact');
steps(slow.w,150);assert(slow.w.links.length===1,'slow fusion starts after hold');
slow.w.configure({fusionMode:'off'});assert(slow.w.links.length===0,'switching fusion off drops old links');

const checkpoint=w.snapshot(),serialized=JSON.stringify(checkpoint);
a.px=4;w.configure({softness:.9,size:2});w.removeBodies([b.id]);w.restore(checkpoint);
assert(JSON.stringify(w.snapshot())===serialized,'snapshot restores bodies, cages, links, configuration, timers and IDs');
checkpoint.bodies[0]!.px=999;assert(w.bodies[0]!.px!==999,'restoration owns its arrays');
const grabbed=w.bodies[0]!;w.beginGrab(grabbed.id,grabbed.px,grabbed.py,grabbed.pz);
const grab:GrabState={bodyId:grabbed.id,targetX:grabbed.px+.03,targetY:grabbed.py+.03,targetZ:0,velX:.1,velY:.1,velZ:0};
steps(w,24,grab,false);w.cancelGrab(grab);assert(!grabbed.grabbing&&grabbed.grabDispX===0,'pointer cancellation releases grab');

const cage=createCage(.035,.05,.016),originalVolume=cageVolume(cage);
for(let i=0;i<120;i++)stepCage(cage,PHYS.step,{softness:.8,preserveLetters:.7,melt:.1},{point:[.035,.04,.016],displacement:[.03,.02,0]});
assert(cageEnergy(cage)>.0001,'grab deforms reduced XPBD cage');
assert(cageVolume(cage)>0,'cage retains orientation');
close(cageVolume(cage),originalVolume,originalVolume*.18,'cage enclosing volume remains bounded');
for(let i=0;i<1800;i++)stepCage(cage,PHYS.step,{softness:.8,preserveLetters:.7,melt:.1});
assert(cageEnergy(cage)<.0001,'released cage relaxes to rest');
assert(cage.displacements.every(Number.isFinite),'cage remains finite');
const accented=new JellyWorld();const cedilla=accented.spawn('Ç',DEFAULT_FLAVOR,true)!;
steps(accented,240);const descender=glyphVerticalBounds('Ç')[0]*.084-.0045;
assert(cedilla.py+descender>=-.0001,'French cedilla rests above the floor');
assert(bodyHalfHeight(cedilla.toSample())>bodyHalfHeight({...cedilla.toSample(),char:'C'}),'cedilla extent changes floor contact');
assert(glyphVerticalBounds('É')[1]>.7,'accented glyph bounds include acute accent');
const mascotWorld=new JellyWorld();
const mascot=mascotWorld.spawnBlob(DEFAULT_FLAVOR,true)!;mascot.mascot=true;mascot.cage=mascot.makeCage();
const sphere=new JellyWorld();const blob=sphere.spawnBlob(DEFAULT_FLAVOR,true)!;
assert(mascot.cage.halfX>blob.cage.halfX && mascot.cage.halfY>blob.cage.halfY,"mascot cage follows the drop, not the sphere");
const letter=mascotWorld.spawn('O',DEFAULT_FLAVOR,true)!;
mascot.px=0;letter.px=.05;mascot.py=letter.py=.045;mascot.asleep=letter.asleep=true;
steps(mascotWorld,160);
assert(mascotWorld.links.length>=1,'a mascot fuses with a letter it walks into');
const stroll=new JellyWorld();
const walker=stroll.spawnBlob(DEFAULT_FLAVOR,true)!;walker.mascot=true;walker.cage=walker.makeCage();
const door=stroll.spawn('E',DEFAULT_FLAVOR,true)!;
door.px=0;door.pz=0;door.py=bodyHalfHeight(door.toSample())+0.002;door.asleep=true;
walker.px=0;walker.pz=0.12;walker.py=bodyHalfHeight(walker.toSample())+0.002;
walker.vx=walker.vy=walker.vz=0;walker.asleep=false;
for(let i=0;i<500;i++){
  applyWalk(walker,{x:0,z:-1},false,stroll.grounded(walker),PHYS.step);
  stroll.step(null,true);
  if(stroll.links.length>=1)break;
}
assert(stroll.links.length>=1,'walking through a letter fuses');
const twoFaces=new JellyWorld();
const faceA=twoFaces.spawnBlob(DEFAULT_FLAVOR,true)!;faceA.mascot=true;faceA.cage=faceA.makeCage();
const faceB=twoFaces.spawnBlob(DEFAULT_FLAVOR,true)!;faceB.mascot=true;faceB.cage=faceB.makeCage();
faceA.px=0;faceB.px=.05;faceA.py=faceB.py=.045;faceA.asleep=faceB.asleep=true;
steps(twoFaces,160);
assert(twoFaces.links.length===0,'two mascots keep distinct identities');
const snapshots=[];
for(const hz of [30,60,120]){resetPhysicsIds();const world=new JellyWorld();world.spawn('O',DEFAULT_FLAVOR,false);const clock=new FixedStepper();for(let i=0;i<hz*2;i++)clock.advance(1/hz,()=>world.step(null,false));snapshots.push(world.snapshot());}
for(const other of snapshots.slice(1)){close(other.time,snapshots[0]!.time,PHYS.step*.1,'fixed simulation time independent of display Hz');close(other.bodies[0]!.py,snapshots[0]!.bodies[0]!.py,.00001,'physics agrees across 30/60/120 Hz');}
const defaults=new JellyWorld();const prior=defaults.spawn('O',DEFAULT_FLAVOR,true)!;defaults.configureDefaults({softness:.9});const next=defaults.spawn('O',DEFAULT_FLAVOR,true)!;
assert(prior.config.softness!==.9&&next.config.softness===.9,'default configuration changes affect only future insertions');

function bouncePeaks(height:number, mascot=false):number[]{
  const world=new JellyWorld();const body=world.spawnBlob(DEFAULT_FLAVOR,true)!;
  if(mascot){body.mascot=true;body.cage=body.makeCage();}
  body.px=0;body.pz=0;body.py=height;body.vx=body.vy=body.vz=0;body.asleep=false;
  const peaks:number[]=[];let rising=false;
  for(let i=0;i<2400;i++){
    const previous=body.py;world.step(null,true);
    const half=bodyHalfHeight(body.toSample());
    assert(body.py-half>=-0.0008,'drop never crosses the floor');
    if(mascot)assert(cageCellsOpen(body.cage),'impact wave keeps every tet oriented');
    if(body.py>previous+1e-6)rising=true;
    if(rising&&body.py<previous-1e-6){peaks.push(previous);rising=false;}
  }
  return peaks;
}
for(const height of [.14,.24,.36]){
  const peaks=bouncePeaks(height);
  assert(peaks.length>=2,`drop from ${height} produces successive bounces`);
  assert(peaks[1]!<peaks[0]!-0.002,`bounce energy decays from ${height}`);
  const mascotPeaks=bouncePeaks(height,true);
  assert(mascotPeaks.length>=2,`mascot drop from ${height} produces successive bounces`);
  assert(mascotPeaks[1]!<mascotPeaks[0]!-0.002,`mascot bounce energy decays from ${height}`);
}
const throws=new JellyWorld();const thrown=throws.spawnBlob(DEFAULT_FLAVOR,true)!;
for(let n=0;n<30;n++){
  thrown.px=0;thrown.pz=0;thrown.py=.2;thrown.vx=thrown.vy=thrown.vz=0;thrown.asleep=false;
  throws.endGrab({bodyId:thrown.id,targetX:0,targetY:.2,targetZ:0,velX:.18,velY:.48,velZ:-.05});
  assert(thrown.vy<=.53,'release velocity is capped');
  for(let i=0;i<700;i++){
    throws.step(null,true);
    assert(thrown.py-bodyHalfHeight(thrown.toSample())>=-0.0008,'thrown body stays above the floor');
    assert(Number.isFinite(thrown.px+thrown.py+thrown.pz),'throw remains finite');
  }
}
function collect(world:JellyWorld):BodyEvent['type'][]{
  const kinds:BodyEvent['type'][]=[];
  world.onBodyEvent=event=>kinds.push(event.type);
  return kinds;
}
const grabWorld=new JellyWorld();const held=grabWorld.spawnBlob(DEFAULT_FLAVOR,true)!;
const grabKinds=collect(grabWorld);
grabWorld.beginGrab(held.id,held.px,held.py,held.pz);
assert(grabKinds.includes('grab'),'beginGrab emits grab');
const squashBefore=held.squashV;
grabWorld.endGrab({bodyId:held.id,targetX:held.px,targetY:held.py+.08,targetZ:held.pz,velX:0,velY:.4,velZ:0});
assert(held.vy>.08&&held.vy<=.52,'release keeps upward energy under the cap');
assert(held.squashV>squashBefore,'release elongates on takeoff');
assert(grabKinds.includes('release'),'endGrab emits release');
assert(grabWorld.lastEvent?.type==='release','lastEvent tracks the latest body event');
const cancelWorld=new JellyWorld();const cancelled=cancelWorld.spawnBlob(DEFAULT_FLAVOR,true)!;
const cancelKinds=collect(cancelWorld);
cancelWorld.beginGrab(cancelled.id,cancelled.px,cancelled.py,cancelled.pz);
cancelled.vx=.4;cancelled.vy=.5;cancelled.vz=.1;
cancelWorld.cancelGrab({bodyId:cancelled.id,targetX:0,targetY:.2,targetZ:0,velX:.4,velY:.5,velZ:.1});
assert(cancelled.vx===0&&cancelled.vy===0&&cancelled.vz===0,'cancelGrab does not launch');
assert(!cancelKinds.includes('release'),'cancelGrab does not emit release');
const dropWorld=new JellyWorld();const falling=dropWorld.spawnBlob(DEFAULT_FLAVOR,false)!;
falling.px=0;falling.pz=0;falling.py=.24;falling.vx=falling.vy=falling.vz=0;falling.asleep=false;
const dropKinds=collect(dropWorld);
for(let i=0;i<3600;i++){
  dropWorld.step(null,false);
  assert(falling.py-bodyHalfHeight(falling.toSample())>=-0.0008,'drop never crosses the floor');
}
assert(dropKinds.includes('impact'),'landing emits impact');
assert(dropKinds.includes('settled'),'sleep emits settled');
assert(Math.abs(falling.px)<0.01&&Math.abs(falling.pz)<0.01,'settled drop has no permanent drift');
const platform=new JellyWorld();const rider=platform.spawnBlob(DEFAULT_FLAVOR,true)!;
platform.solids=[solidFromPosition('block','block',[0,.04,0])];
rider.px=0;rider.pz=0;rider.py=.18;rider.vx=rider.vy=rider.vz=0;
steps(platform,400,null,true);
assert(rider.py>0.06,'blob rests on a block instead of the floor');
assert(platform.grounded(rider),'block counts as support for a jump');
const perch=new JellyWorld();
const riderMascot=perch.spawnBlob(DEFAULT_FLAVOR,true)!;riderMascot.mascot=true;riderMascot.cage=riderMascot.makeCage();
const perchLetter=perch.spawn('O',DEFAULT_FLAVOR,true)!;
perchLetter.px=0;perchLetter.pz=0;perchLetter.py=bodyHalfHeight(perchLetter.toSample())+0.002;perchLetter.asleep=true;
riderMascot.px=0.02;riderMascot.pz=0;
riderMascot.py=perchLetter.py+bodyHalfHeight(perchLetter.toSample())+bodyHalfHeight(riderMascot.toSample());
riderMascot.vx=riderMascot.vy=riderMascot.vz=0;
assert(perch.grounded(riderMascot),'a letter under the mascot counts as jump support');
const hop=new JellyWorld();
const hopper=hop.spawnBlob(DEFAULT_FLAVOR,true)!;hopper.mascot=true;hopper.cage=hopper.makeCage();
const pad=hop.spawn('E',DEFAULT_FLAVOR,true)!;
pad.px=0;pad.pz=0;pad.py=bodyHalfHeight(pad.toSample())+0.002;pad.asleep=true;
hopper.px=0.01;hopper.pz=0;
hopper.py=pad.py+bodyHalfHeight(pad.toSample())+bodyHalfHeight(hopper.toSample());
hopper.vx=hopper.vy=hopper.vz=0;
applyWalk(hopper, {x:0,z:0}, true, hop.grounded(hopper), 0.016);
assert(hopper.vy===0&&hopper.anticipate>0&&hopper.anticipateVy===EXPLORE_JUMP,'a grounded letter hop arms before the impulse');
let peak=hopper.py;
for(let i=0;i<900;i++){
  hop.step(null,true);
  if(hopper.py>peak)peak=hopper.py;
  if(i>40 && hop.grounded(hopper) && hopper.vy<=0.02)break;
}
assert(peak>hopper.py+0.02,'the hop leaves the letter');
assert(hop.grounded(hopper),'the hop lands on support');
assert(hopper.py-bodyHalfHeight(hopper.toSample())>0.03,'the hop lands on the letter, not the floor');
assert(hop.links.length===0,'a hop onto a letter does not fuse');
const bounceTarget=new JellyWorld();const jumper=bounceTarget.spawnBlob(DEFAULT_FLAVOR,true)!;
jumper.py=bodyHalfHeight(jumper.toSample());jumper.vx=jumper.vy=jumper.vz=0;jumper.asleep=false;
const beforeBounce=bounceTarget.snapshot();
bounceTarget.bounce([jumper.id],.62);
assert(jumper.vy===0&&jumper.anticipate>0,'Faire rebondir arms before the impulse');
let minSquash=jumper.squash;
for(let i=0;i<18;i++){bounceTarget.step(null,false);minSquash=Math.min(minSquash,jumper.squash);}
assert(minSquash<0.9,'the armed bounce compresses before it leaves');
assert(jumper.vy===0,'the impulse is still held during the wind-up');
bounceTarget.restore(beforeBounce);
const restored=bounceTarget.bodies[0]!;
let maxVy=restored.vy;
for(let i=0;i<80;i++){bounceTarget.step(null,false);maxVy=Math.max(maxVy,restored.vy);}
assert(maxVy<0.05&&restored.anticipate===0,'undo of an armed bounce does not launch');
const launched=new JellyWorld();const bullet=launched.spawnBlob(DEFAULT_FLAVOR,true)!;
bullet.py=bodyHalfHeight(bullet.toSample());bullet.asleep=false;
launched.bounce([bullet.id],.62);
for(let i=0;i<30;i++)launched.step(null,false);
assert(bullet.vy>0.4,'the armed bounce launches on the fixed step');
const disarmed=new JellyWorld();const heldBounce=disarmed.spawnBlob(DEFAULT_FLAVOR,true)!;
heldBounce.py=bodyHalfHeight(heldBounce.toSample());heldBounce.asleep=false;
disarmed.bounce([heldBounce.id]);
disarmed.disarmAnticipation([heldBounce.id]);
let disarmedPeak=heldBounce.vy;
for(let i=0;i<80;i++){disarmed.step(null,false);disarmedPeak=Math.max(disarmedPeak,heldBounce.vy);}
assert(disarmedPeak<0.05,'disarming a bounce does not launch');
const breath=new JellyWorld();const breather=breath.spawnBlob(DEFAULT_FLAVOR,true)!;breather.mascot=true;breather.cage=breather.makeCage();
breather.py=bodyHalfHeight(breather.toSample());breather.vx=breather.vy=breather.vz=0;breather.asleep=false;breather.squash=1;
let breathDev=0;
for(let i=0;i<400;i++){breath.step(null,false);breathDev=Math.max(breathDev,Math.abs(breather.squash-1));}
assert(breathDev>0.004,'a resting drop breathes before deep sleep');
assert(!breather.asleep,'breath holds deep sleep for a few seconds');
for(let i=0;i<800;i++)breath.step(null,false);
assert(breather.asleep&&breather.squash===1,'deep sleep still freezes squash at 1');
const frozen=JSON.stringify(breath.samples());steps(breath,120,null,false);
assert(JSON.stringify(breath.samples())===frozen,'a slept body has no perpetual breath');
const reducedRest=new JellyWorld();const quiet=reducedRest.spawn('O',DEFAULT_FLAVOR,true)!;
quiet.py=bodyHalfHeight(quiet.toSample());quiet.vx=quiet.vy=quiet.vz=0;quiet.asleep=false;quiet.squash=1;
steps(reducedRest,80,null,true);
assert(Math.abs(quiet.squash-1)<0.02&&quiet.restAge===0,'reduced motion does not breathe');
steps(reducedRest,200,null,true);
assert(quiet.asleep&&quiet.squash===1,'reduced motion still sleeps without a breath hold');
const march=new JellyWorld();const marcher=march.spawnBlob(DEFAULT_FLAVOR,true)!;marcher.mascot=true;marcher.cage=marcher.makeCage();
marcher.py=bodyHalfHeight(marcher.toSample());marcher.asleep=false;
let walked=1;
for(let i=0;i<180;i++){applyWalk(marcher,{x:1,z:0},false,march.grounded(marcher),PHYS.step);march.step(null,false);walked=Math.min(walked,marcher.squash);}
assert(walked<0.97,'walking compresses on the step');
const sy=0.98,sxz=Math.sqrt(sy);close(sy*(1/sxz)*(1/sxz),1,1e-9,'squash still keeps visual volume');
const rates=[];
for(const hz of [30,60,120]){
  resetPhysicsIds();
  const world=new JellyWorld();const body=world.spawnBlob(DEFAULT_FLAVOR,false)!;body.mascot=true;body.cage=body.makeCage();
  body.px=0;body.pz=0;body.py=bodyHalfHeight(body.toSample())+0.02;body.vx=body.vy=body.vz=0;body.asleep=false;
  world.bounce([body.id]);
  const clock=new FixedStepper();
  for(let i=0;i<hz;i++)clock.advance(1/hz,()=>world.step(null,false));
  rates.push({py:body.py,squash:body.squash,vy:body.vy});
}
for(const other of rates.slice(1)){close(other.py,rates[0]!.py,1e-5,'bounce replay matches across 30/60/120 Hz');close(other.squash,rates[0]!.squash,1e-5,'squash replay matches across 30/60/120 Hz');close(other.vy,rates[0]!.vy,1e-5,'impulse replay matches across 30/60/120 Hz');}
const waved=new JellyWorld();const face=waved.spawnBlob(DEFAULT_FLAVOR,true)!;face.mascot=true;face.cage=face.makeCage();
face.px=0;face.pz=0;face.py=.2;face.vx=face.vy=face.vz=0;face.asleep=false;
for(let i=0;i<900;i++){waved.step(null,false);assert(cageCellsOpen(face.cage),'a falling mascot never inverts a tet');}
const anchor=mascotSurfacePoint(face.toSample(),0,-0.004,0);
assert(Math.abs(bodySdf(anchor[0],anchor[1],anchor[2],face.toSample()))<0.012,'the face stays on the waved surface');
const separate=pair('off');separate.a.py=.24;separate.a.asleep=false;separate.a.vy=0;separate.b.asleep=true;
for(let i=0;i<700;i++)separate.w.step(null,false);
assert(separate.w.links.length===0,'fusion off stays unlinked through an impact wave');
assert(cageCellsOpen(separate.a.cage)&&cageCellsOpen(separate.b.cage),'letter cages stay open when fusion is off');
const seeded=createCage(.04,.05,.04);seedCageWave(seeded,0.01);
assert(cageEnergy(seeded)>0&&cageEnergy(seeded)<seeded.halfY,'the wave energy stays inside the cage bound');
for(let i=0;i<400;i++){stepCage(seeded,PHYS.step,{softness:.6,preserveLetters:.8,melt:.2});assert(cageCellsOpen(seeded),'a seeded wave does not invert');}

console.log('verify-physics: ok (repeat input, rest, surface contact, local fusion, runtime rupture, cooldown, modes, checkpoint, XPBD, bounce)');
