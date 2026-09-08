import { JellyWorld, type GrabState } from '../src/physics/world.ts';
import { bodySdf, evalDistance, bodyHalfHeight, glyphVerticalBounds } from '../src/sdf/field.ts';
import { surfaceContact } from '../src/sdf/topology.ts';
import { createCage,stepCage,cageVolume,cageEnergy } from '../src/physics/cage.ts';
import { FixedStepper } from '../src/physics/fixed-step.ts';
import { PHYS } from '../src/constants.ts';
import { DEFAULT_FLAVOR } from '../src/flavors.ts';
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
const snapshots=[];
for(const hz of [30,60,120]){const world=new JellyWorld();world.spawn('O',DEFAULT_FLAVOR,false);const clock=new FixedStepper();for(let i=0;i<hz*2;i++)clock.advance(1/hz,()=>world.step(null,false));snapshots.push(world.snapshot());}
for(const other of snapshots.slice(1)){close(other.time,snapshots[0]!.time,PHYS.step*.1,'fixed simulation time independent of display Hz');close(other.bodies[0]!.py,snapshots[0]!.bodies[0]!.py,.00001,'physics agrees across 30/60/120 Hz');}
const defaults=new JellyWorld();const prior=defaults.spawn('O',DEFAULT_FLAVOR,true)!;defaults.configureDefaults({softness:.9});const next=defaults.spawn('O',DEFAULT_FLAVOR,true)!;
assert(prior.config.softness!==.9&&next.config.softness===.9,'default configuration changes affect only future insertions');
console.log('verify-physics: ok (repeat input, rest, surface contact, local fusion, runtime rupture, cooldown, modes, checkpoint, XPBD)');
