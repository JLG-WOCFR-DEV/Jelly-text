import * as THREE from "three/webgpu";
import { createRenderer } from "./graphics/renderer.ts";
import { createEnvironment } from "./graphics/environment.ts";
import { createTable } from "./graphics/table.ts";
import { nextWaveMode } from "./physics/wave-machine.ts";
import { Basin } from "./graphics/basin.ts";
import { BASIN, inBasin, submergedFraction } from "./physics/water.ts";
import { loadFloorTextures } from "./graphics/floor-textures.ts";
import { FLOOR_TEXTURE_URLS } from "./graphics/floor-assets.ts";
import { loadSalon } from "./graphics/salon.ts";
import { SalonContactShadows } from "./graphics/contact-shadows.ts";
import salonUrl from "./assets/salon.glb?url";
import { createJellyMaterial } from "./graphics/jelly-material.ts";
import { createComposite } from "./graphics/composite.ts";
import { CausticField } from "./graphics/caustics.ts";
import { SceneLighting } from "./graphics/lighting.ts";
import { capturePng, exportDimensions } from "./graphics/capture.ts";
import { EngineHost, type EngineCheckpoint } from "./engines/host.ts";
import { PlayInput } from "./input.ts";
import { admitObjectTransaction, facadeErrorText } from "./gestures.ts";
import { bounceTargetIds, movedPosition } from "./object-gestures.ts";
import { mountChrome } from "./ui/chrome.ts";
import { createWelcomeDocument, createJellyApp, captureRecordedCommand, createDocumentCommandReplay, RecordingTimeline, PARAMETERS, type AppCommand, type CommandResult, type EngineMode, type JellyRuntimeAdapter, type SceneDocument, type TransactionId } from "./app/index.ts";
import { AdaptiveQualityController, resolvedQuality } from "./services/quality.ts";
import { DiagnosticsCollector, browserEnvironment, diagnosticsEnabled, distribution, measureCPU, type FrameMeasurement, type StageDurations } from "./diagnostics/metrics.ts";
import { runComparison, checkAbort, type BenchmarkGpuSampleListener } from "./services/comparison.ts";
import { GestureRecorder, ReplayClock, type RecordedClip, type RecordedIntent } from "./services/recording.ts";
import { FrameSequenceExporter } from "./services/export.ts";
import { PngZipSink } from "./services/zip.ts";
import { verifyLaboratoryGPU } from "./lab/verify-gpu.ts";
import { seedLaboratory } from "./lab/seed.ts";
import { createComparisonClip } from "./services/app-scenarios.ts";
import { verifyGpuField } from "./diagnostics/gpu-checks.ts";
import { CAMERA, PHYS } from "./constants.ts";
import type { GrabState } from "./physics/world.ts";
import { bodyHalfHeight } from "./sdf/field.ts";
import { MascotFaces } from "./graphics/mascot.ts";
import { MascotBubbles } from "./graphics/bubbles.ts";
import { FreeBubbles } from "./graphics/free-bubbles.ts";
import { InclusionField } from "./graphics/inclusions.ts";
import { EatenLetters } from "./graphics/eaten-letters.ts";
import { presentMascotGraphics } from "./mascot-present.ts";
import { breathingSamples } from "./graphics/mascot-breath.ts";
import { groundLight } from "./graphics/ground-light.ts";
import { PropMeshes } from "./graphics/props.ts";
import { ExploreInput, walkVector } from "./explore.ts";
import { releaseMascotControl } from "./physics/mascot-control.ts";
import { EXPLORE_NEED_MASCOT, exploreMascotId, followLookHeight, recoverExplorePose, walkRecordingDelta } from "./explore-session.ts";
import { surfaceTouch, type SurfaceTouch } from "./gel-touch.ts";
import { JellyVoice, jellyCue, soundEnabled, type JellyCueKind } from "./jelly-sound.ts";
import { waterReaction, WaterSoundCadence } from "./water-reactions.ts";
import type { BodyEvent } from "./physics/world.ts";
import { TICKLE } from "./graphics/expression.ts";
import { MoodTracker, type Bath } from "./graphics/mascot-mood.ts";
import { CompanionMemory, companionEnabled, isEvening, type Welcome } from "./services/companion-memory.ts";
import type { FaceCues } from "./graphics/expression.ts";
import { SceneReader, readingLean } from "./services/scene-reading.ts";

const BASE_COMMANDS=["setEngine","setLabProfile","setColor","applyRecipe","setLight","setFloor","setCamera","setQuality","setPaused","frameAll","reset","loadScene","exportImage","compare","cancelOperation","startRecording","stopRecording","playRecording","stopPlayback","rewindRecording","exportAnimation"] as const;
const HYBRID_COMMANDS=[...BASE_COMMANDS,"setWaveMachine","addText","applyText","addBlob","setMascotShape","deleteSelection","swallowLetter","duplicateSelection","setParameter","setFusionMode","moveObjects","alignSelection","recenter"] as const;
const success=(data?:unknown):CommandResult=>({ok:true,data});
const fail=(message:string):CommandResult=>({ok:false,code:"recoverable-error",message});
const pngUrl=(blob:Blob):Promise<string>=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(r.error);r.readAsDataURL(blob);});
function nextAnimationFrame(signal:AbortSignal):Promise<number>{return new Promise((resolve,reject)=>{checkAbort(signal);const abort=()=>{cancelAnimationFrame(id);reject(new DOMException("Annulé","AbortError"));};const id=requestAnimationFrame(now=>{signal.removeEventListener("abort",abort);resolve(now);});signal.addEventListener("abort",abort,{once:true});});}

type Checkpoint={engine:EngineCheckpoint;paused:boolean;time:number;moods:ReturnType<MoodTracker["snapshot"]>};
export async function startGame(viewport:HTMLElement,chromeRoot:HTMLElement,onStage:(message:string)=>void,onFatal:(error:Error,document?:SceneDocument)=>void,initialDocument:SceneDocument=createWelcomeDocument()):Promise<()=>void>{
  let running=true,disposed=false,paused=false,simTime=0,manual=false,hidden=document.hidden;
  let simulationError:string|null=null;
  let fatalHandler=(error:Error)=>onFatal(error);
  onStage("Préparation des textures du décor…");
  const floorTextures=await loadFloorTextures(FLOOR_TEXTURE_URLS);
  onStage("Installation du salon…");
  const salon=await loadSalon(salonUrl).catch(error=>{floorTextures.dispose();throw error;});
  onStage("Initialisation WebGPU…");
  const rendererHandle=await createRenderer(viewport,error=>fatalHandler(error)).catch(error=>{salon.dispose();floorTextures.dispose();throw error;});
  const {renderer,camera}=rendererHandle;
  const scene=new THREE.Scene(),env=createEnvironment(renderer,scene),caustics=new CausticField(),table=createTable(caustics,floorTextures),lighting=new SceneLighting(scene,caustics);
  const contactShadows=new SalonContactShadows();
  const basin=new Basin(caustics);
  scene.add(table.mesh,salon.group,contactShadows.mesh,basin.group);
  const material=createJellyMaterial(),composite=createComposite(renderer,scene,camera);
  const mascotFaces=new MascotFaces();scene.add(mascotFaces.group);
  const mascotBubbles=new MascotBubbles();scene.add(mascotBubbles.group);
  const freeBubbles=new FreeBubbles(mascotBubbles.renderResources);scene.add(freeBubbles.mesh);
  const inclusions=new InclusionField();scene.add(inclusions.group);
  const eatenLetters=new EatenLetters();scene.add(eatenLetters.group);
  const props=new PropMeshes();scene.add(props.group);
  const reducedQuery=window.matchMedia("(prefers-reduced-motion: reduce)");
  const host=new EngineHost(renderer,scene,material,()=>reducedQuery.matches);
  const input=new PlayInput(camera,renderer.domElement);input.controls.enableDamping=!reducedQuery.matches;input.controls.maxDistance=Math.max(CAMERA.maxDistance*1.75,1.22);
  const voice=new JellyVoice();
  const waterSound=new WaterSoundCadence();
  const aimPoint=new THREE.Vector3();
  let liveTouch:SurfaceTouch|null=null;
  let hoverMark:{x:number;y:number}|null=null;
  const clearStroke=()=>{hoverMark=null;};
  // Clips, exports and hidden tabs stay silent; a live gesture or impact is heard.
  const ring=(id:number,kind:JellyCueKind,speed?:number)=>{
    if(hidden||operation||playing||!soundEnabled())return;
    const body=host.hybrid?.world.bodies.find(body=>body.id===id);
    // Letters dropping into a new scene would clatter; only mascots voice impacts.
    if(kind==="impact"&&!body?.mascot)return;
    voice.play(jellyCue(kind,{softness:body?.config.softness??.45,size:body?.config.size,mascot:body?.mascot,speed}));
  };
  // Taps and petting, per physical id, on the simulation clock the face uses.
  const pokes=new Map<number,number[]>();
  let lastPurr=-1;
  // Private memory is consulted only in live mode, outside deterministic clips.
  const moods=new MoodTracker();
  let moodTime=0;
  const memory=new CompanionMemory();
  const seeded=new Set<number>();
  const welcomes=new Map<number,{kind:Welcome;start:number}>();
  const reader=new SceneReader();
  const readingPoint=new THREE.Vector3();
  let cueTime=0,cueDt=0,lastMemorySave=-5;
  let evening=isEvening(new Date());
  const liveCompanion=()=>!operation&&!playing&&!recording;
  const saveCompanions=()=>{
    if(!liveCompanion())return;
    const now=Date.now();evening=isEvening(new Date(now));
    for(const object of liveDocument.objects){
      const id=host.physicalId(object.id),mood=id===null?undefined:moods.mood(id);
      if(object.companionId&&mood)memory.remember(object.companionId,mood,now);
    }
    memory.flush();lastMemorySave=cueTime;
  };
  const readingAttention=(id:number)=>{
    if(!liveCompanion()||!companionEnabled("reading"))return undefined;
    const object=liveDocument.objects.find(object=>object.mascot&&host.physicalId(object.id)===id);
    return object?reader.attention(object.mascotShape??"drop",cueTime):undefined;
  };
  const welcomeCue=(id:number):FaceCues["companion"]=>{
    if(!liveCompanion()||!companionEnabled("welcome"))return undefined;
    const welcome=welcomes.get(id);if(!welcome)return undefined;
    const age=cueTime-welcome.start;
    if(age>=4){welcomes.delete(id);return undefined;}
    return welcome.kind==="yawn"&&age<2?{kind:"yawn",progress:age/2}:{kind:"hello",progress:Math.min(1,age/4)};
  };
  const companionCue=(id:number):FaceCues["companion"]=>{
    const attention=readingAttention(id);
    if(!attention)return welcomeCue(id);
    const body=host.hybrid?.world.bodies.find(body=>body.id===id);
    if(!body)return undefined;
    const center=readingPoint.set(body.px,body.py,body.pz).project(camera);
    const cx=center.x,cy=center.y;
    let x=0,y=0;
    if(attention.world){const p=readingPoint.fromArray(attention.world).project(camera);x=p.x;y=p.y;}
    else if(attention.screen){const rect=renderer.domElement.getBoundingClientRect();x=(attention.screen.x-rect.left)/rect.width*2-1;y=1-(attention.screen.y-rect.top)/rect.height*2;}
    return {kind:attention.kind,progress:attention.progress,look:{x:(x-cx)*2.2,y:(y-cy)*2.2}};
  };
  const poke=(id:number)=>{
    const taps=(pokes.get(id)??[]).filter(tap=>simTime-tap<=TICKLE.window);taps.push(simTime);pokes.set(id,taps);
    const mascot=!!host.hybrid?.world.bodies.find(body=>body.id===id)?.mascot;
    const tickle=mascot&&taps.length>=TICKLE.taps;
    if(mascot)moods.stimulate(id,{type:tickle?"tickle":"poke"});
    ring(id,tickle?"giggle":"tap");
  };
  // The world keeps a swallowed letter hidden until the document removes it.
  // A refused command after retries gives the letter back instead of losing it.
  const swallow=async(mascot:number,letter:number)=>{
    const mascotId=host.objectId(mascot),letterId=host.objectId(letter);
    if(mascotId&&letterId)for(let attempt=0;attempt<3&&!disposed;attempt++){
      const result=await app.dispatch({type:"swallowLetter",mascotId,letterId});
      if(result.ok)return;
      await app.whenIdle();
    }
    const body=host.hybrid?.world.bodies.find(item=>item.id===letter);
    if(body){body.swallowedBy=0;body.swallow=0;body.slurp=0;body.asleep=false;}
  };
  const onBodyEvent=(event:BodyEvent)=>{
    if(event.type==="settled")return;
    const reaction=waterReaction(event,reducedQuery.matches);
    if(reaction){
      if(reaction.stimulus&&host.hybrid?.world.bodies.find(body=>body.id===event.id)?.mascot)moods.stimulate(event.id,reaction.stimulus);
      if(waterSound.allow((host.hybrid?.world.water?.ticks??0)*PHYS.step))ring(event.id,reaction.cue);
      return;
    }
    if(event.type==="waveLift"||event.type==="waveHit"||event.type==="waterEnter")return;
    if(event.type==="swallow"){
      // Clips and exports replay the recorded document command instead.
      if(!playing&&!operation&&event.letter!==undefined)void swallow(event.id,event.letter);
      return;
    }
    if(event.type==="gulp")moods.stimulate(event.id,{type:"eat"});
    if(event.type==="impact")moods.stimulate(event.id,{type:"impact",speed:event.speed??0});
    else if(event.type==="launch"||event.type==="grab"||event.type==="release")moods.stimulate(event.id,{type:event.type});
    ring(event.id,event.type,event.speed);
  };
  const currentTouch=():SurfaceTouch|null=>{
    if(!host.hybrid||input.mode==="explore"||input.grab||playing){clearStroke();return null;}
    const world=host.hybrid.world;
    camera.updateMatrixWorld();
    const basis=camera.matrixWorld.elements;
    const right:[number,number,number]=[basis[0]!,basis[1]!,basis[2]!];
    const up:[number,number,number]=[basis[4]!,basis[5]!,basis[6]!];
    const bodies=world.samples().map(sample=>{
      aimPoint.set(sample.px,sample.py,sample.pz).project(camera);
      return {sample,screenX:aimPoint.x,screenY:aimPoint.y,behind:aimPoint.z>1,softness:world.bodies.find(body=>body.id===sample.id)?.config.softness??.45};
    });
    const held=input.pressedBody();
    const hover=input.hoverNdc;
    const stroke=hover&&hoverMark?{x:hover.x-hoverMark.x,y:hover.y-hoverMark.y}:null;
    hoverMark=hover?{x:hover.x,y:hover.y}:null;
    return surfaceTouch({bodies,hover,press:held?{bodyId:held.id,x:held.x,y:held.y,z:held.z}:null,right,up,reduced:reducedQuery.matches,imprint:input.mode==="deform",stroke});
  };
  const initial=initialDocument;
  let liveDocument:Readonly<SceneDocument>=initial;
  let operation:AbortController|null=null,recording:GestureRecorder<SceneDocument>|null=null,clip:RecordedClip<SceneDocument>|null=null;
  let recordingTimeline=new RecordingTimeline();
  let commandReplay:ReturnType<typeof createDocumentCommandReplay>|null=null;
  let playing=false,playClock:ReplayClock|null=null,playTime=0,framePending=false;
  let replayGrab:GrabState|null=null;
  let replayWalk:{x:number;z:number;running?:boolean;active?:boolean}|null=null;
  let replayWalkId:string|null=null;
  let replayJumpPending=false;
  let replaySimulationPaused=false;
  let recordedWalkSig="";
  let recordedWalkId:string|null=null;
  let gesture:TransactionId|null=null,grabObject:string|null=null;
  let moveOrigin: [number, number, number] | null = null;
  let pauseBeforeMove = false;
  let moveLatest: AppCommand | null = null;
  let moveFlush: Promise<void> = Promise.resolve();
  let exploreTx: TransactionId | null = null;
  let exploreObjectId: string | null = null;
  let exploreStart: { px: number; py: number; pz: number } | null = null;
  const exploreKeys = new ExploreInput();
  input.explore = exploreKeys;
  renderer.domElement.tabIndex = -1;
  const quality=new AdaptiveQualityController(initial.quality);
  const reportEnvironment=()=>{
    const info=(renderer.backend as unknown as {device:{adapterInfo?:Record<string,string>}}).device.adapterInfo;
    const adapter=info?Object.fromEntries(["vendor","architecture","device","description"].map(key=>[key,info[key]??""])):null;
    const environment=browserEnvironment({engine:liveDocument.engine,quality:liveDocument.quality,document:liveDocument},adapter),size=renderer.getSize(new THREE.Vector2());
    environment.viewport={width:size.x,height:size.y,dpr:renderer.getPixelRatio()};return environment;
  };
  let collector=new DiagnosticsCollector(reportEnvironment());
  const diagnosticUrl=diagnosticsEnabled();
  let wasCollectingDiagnostics=false;
  let measuredTimestamp=0;
  let benchmarkGpuListener:BenchmarkGpuSampleListener|null=null;
  let ui:ReturnType<typeof mountChrome>|null=null;
  let last=0,lastPublish=0,ignoreDt=true,loopOrigin=0;
  const frameSamples:number[]=[];
  const applyPresentation=(doc:Readonly<SceneDocument>,previous?:Readonly<SceneDocument>):void=>{
    if(!previous||JSON.stringify(previous.light)!==JSON.stringify(doc.light))lighting.apply(doc.light);
    if(!previous||previous.floor!==doc.floor){
      table.setKind(doc.floor);salon.setActive(doc.floor==="salon");env.setSalon(doc.floor==="salon");
      basin.setActive(doc.floor==="pool");
      env.setBasin(doc.floor==="pool");rendererHandle.setBasinView(doc.floor==="pool");
      lighting.light.shadow.intensity=doc.floor==="salon"?.28:.14;
      lighting.invalidateShadow();
      renderer.domElement.setAttribute("aria-label",`${doc.floor==="pool"?"Bassin d’eau : les personnages flottent et créent des ondulations.":`${doc.floor==="salon"?"Salon":"Plateau"} de gelée.`} Utilise Ajouter pour créer du texte ou une mascotte, puis Déplacer ou Malaxer pour jouer.`);
    }
    if(input.mode!=="explore"&&(!previous||JSON.stringify(previous.camera)!==JSON.stringify(doc.camera))){
      camera.position.fromArray(doc.camera.position);input.controls.target.fromArray(doc.camera.target);camera.lookAt(input.controls.target);input.controls.update();
    }
    if(!previous||previous.quality!==doc.quality){const q=quality.setMode(doc.quality);rendererHandle.setPixelBudget(q.pixelBudget);caustics.setSize(q.causticSize);}
    if(host.hybrid){
      props.update(doc);
      if(previous&&JSON.stringify(previous.objects.map(o=>[o.id,o.prop,o.position,o.geometry]))!==JSON.stringify(doc.objects.map(o=>[o.id,o.prop,o.position,o.geometry])))host.hybrid.world.previewSolidContacts();
    }
    caustics.invalidate();
  };
  const prepare=async(doc:Readonly<SceneDocument>):Promise<void>=>{await host.prepare(doc);simulationError=null;liveDocument=doc;simTime=0;pokes.clear();moods.clear();waterSound.clear();moodTime=0;replayGrab=null;replayWalk=null;replayWalkId=null;replayJumpPending=false;replaySimulationPaused=false;commandReplay=null;applyPresentation(doc);caustics.updateBounds(host.bounds());frameSamples.length=0;delete renderer.domElement.dataset.p95;delete renderer.domElement.dataset.median;delete renderer.domElement.dataset.bodyEvent;};
  const beginGpuFrame=(timestamp:number):void=>{
    measuredTimestamp=timestamp;
    const target=collector,listener=benchmarkGpuListener;
    const attach=(s:import("./graphics/gpu-timing.ts").GpuTimingSample)=>{if(listener)listener(s);else target.attachGpuSample(s.timestampMs,s.gpuMs);};
    host.hybrid?.surface.beginTiming(measuredTimestamp,attach);host.laboratory?.beginTiming(measuredTimestamp,attach);
  };
  const render=(cpu:StageDurations={}):void=>{
    const reduced=reducedQuery.matches;
    if(host.hybrid&&host.hybrid.world.onBodyEvent!==onBodyEvent)host.hybrid.world.onBodyEvent=onBodyEvent;
    const raw=host.samples();
    if(liveCompanion()){
      const ids=new Set(raw.filter(body=>body.mascot).map(body=>body.id));
      for(const id of seeded)if(!ids.has(id)){seeded.delete(id);welcomes.delete(id);}
      for(const object of liveDocument.objects){
        const id=host.physicalId(object.id);
        if(!object.mascot||!object.companionId||id===null||seeded.has(id))continue;
        const visit=memory.enter(object.companionId,Date.now());moods.seed(id,visit.mood);seeded.add(id);
        if(visit.welcome)welcomes.set(id,{kind:visit.welcome,start:cueTime});
      }
      if(cueTime-lastMemorySave>=5)saveCompanions();
    }
    const caressing=liveTouch?.caress&&raw.some(body=>body.id===liveTouch!.bodyId&&body.mascot)?liveTouch.bodyId:null;
    const world=host.hybrid?.world;
    const bathOf=(id:number):Bath|null=>{
      const body=world?.bodies.find(item=>item.id===id);
      if(!world||!body||!world.swimming(body))return null;
      const waves=world.waveMachine.state.effective;
      return waves==="storm"?"storm":waves==="swell"?"swell":"calm";
    };
    moods.step(raw.filter(body=>body.mascot).map(body=>body.id),Math.min(.1,Math.max(0,simTime-moodTime)),caressing,bathOf,liveCompanion()&&evening);moodTime=simTime;
    const breath=(id:number)=>{
      const style=moods.breath(id),body=raw.find(body=>body.id===id);
      return style&&body?{...style,lean:readingLean(readingAttention(id),body)}:style;
    };
    host.hybrid?.surface.setPresentation(simTime,reduced,{breath,tint:id=>moods.look(id)?.tint});
    const changed=measureCPU(cpu,"meshing",()=>host.refresh());
    const isolated=host.hybrid?.surface.isolatedMascots;
    const samples=breathingSamples(host.samples(),simTime,reduced,id=>!!isolated?.has(id),breath);
    if(basin.update(samples,simTime,reduced,resolvedQuality(liveDocument.quality,quality.getSettings()),host.hybrid?.world.water,host.hybrid?.world.waveMachine.state))lighting.invalidateShadow();
    if(caressing!==null&&!paused&&performance.now()-lastPurr>900){lastPurr=performance.now();ring(caressing,"purr");}
    presentMascotGraphics({faces:mascotFaces,bubbles:mascotBubbles},liveDocument,samples,id=>host.physicalId(id),simTime,reducedQuery.matches,{camera,hover:input.hoverNdc,dt:liveCompanion()?cueDt:paused?0:undefined,caressing,pokes,moodOf:id=>moods.mood(id),companionOf:companionCue},quality.getSettings(),id=>moods.rise(id));
    freeBubbles.update(host.hybrid?.world.freeBubbles.states??[],reduced,resolvedQuality(liveDocument.quality,quality.getSettings())==="eco");
    inclusions.update(liveDocument,samples,id=>host.physicalId(id));
    eatenLetters.update(liveDocument,samples,id=>host.physicalId(id));
    if(host.hybrid)props.update(liveDocument);
    const lightOf=(body:import("./sdf/field.ts").BodySample)=>groundLight(body,simTime,reduced,breath(body.id),moods.look(body.id)?.tint,!!isolated?.has(body.id));
    contactShadows.update(host.hybrid?samples:[],liveDocument.floor==="salon",props.solids(liveDocument),lightOf);
    caustics.updateGround(host.hybrid?samples:[],lightOf,liveDocument.floor==="pool");
    if(changed){caustics.updateBounds(host.bounds());lighting.invalidateShadow();}
    if(host.mesh)measureCPU(cpu,"caustics",()=>caustics.render(renderer,scene,host.mesh!));
    measureCPU(cpu,"composition",()=>composite.render());
  };
  const mascotBody=()=>{
    const mascot=exploreObjectId ?? exploreMascotId(liveDocument.objects);
    return mascot?host.hybrid?.world.bodies.find(item=>host.objectId(item.id)===mascot)??null:null;
  };
  const paintCanvasDataset=():void=>{
    const metrics=host.metrics();
    renderer.domElement.dataset.mesher="gpu";renderer.domElement.dataset.engine=liveDocument.engine;renderer.domElement.dataset.bodyCount=String(liveDocument.objects.length);renderer.domElement.dataset.grabbing=input.grab?"1":"0";
    if(liveTouch)renderer.domElement.dataset.reach=String(liveTouch.bodyId);else delete renderer.domElement.dataset.reach;
    if(liveTouch?.caress)renderer.domElement.dataset.caress="1";else delete renderer.domElement.dataset.caress;
    renderer.domElement.dataset.bricks=String(metrics?.bricks??0);renderer.domElement.dataset.dirtyBricks=String(metrics?.dirtyBricks??0);renderer.domElement.dataset.simulationTime=simTime.toFixed(3);
    renderer.domElement.dataset.paused=paused?"1":"0";
    renderer.domElement.dataset.floor=liveDocument.floor;
    renderer.domElement.dataset.floating=String(liveDocument.floor==="pool"?host.samples().filter(body=>inBasin(body.px,body.pz)&&submergedFraction(body)>.01).length:0);
    const waveState=host.hybrid?.world.waveMachine.state;
    renderer.domElement.dataset.waveMode=waveState?.effective??"off";
    renderer.domElement.dataset.wavePhase=String(waveState?.phase??0);
    renderer.domElement.dataset.waveAmplitude=String(waveState?.amplitude??0);
    renderer.domElement.dataset.waterEnergy=String(host.hybrid?.world.water?.energy()??0);
    renderer.domElement.dataset.decorMeshes=String(salon.group.visible?salon.meshCount:0);
    renderer.domElement.dataset.contactShadows=String(contactShadows.mesh.count);
    const pose=mascotBody();
    const facePose=pose?mascotFaces.pose(host.objectId(pose.id)??""):undefined;
    if(facePose){renderer.domElement.dataset.mouth=facePose.mouthOpen.toFixed(2);renderer.domElement.dataset.eyes=facePose.eyeOpen.toFixed(2);}
    else{delete renderer.domElement.dataset.mouth;delete renderer.domElement.dataset.eyes;}
    const attention=pose?readingAttention(pose.id):undefined;
    if(attention?.world)renderer.domElement.dataset.readingPhase=attention.progress.toFixed(1);else delete renderer.domElement.dataset.readingPhase;
    if(pose){
      renderer.domElement.dataset.mascot=`${pose.px.toFixed(3)},${pose.py.toFixed(3)},${pose.pz.toFixed(3)},${pose.yaw.toFixed(3)}`;
      renderer.domElement.dataset.solidContacts=String(pose.dents.length);
      renderer.domElement.dataset.contactDepth=pose.dents.reduce((sum,dent)=>sum+dent.depth,0).toFixed(5);
      renderer.domElement.dataset.grounded=host.hybrid?.world.grounded(pose)?"1":"0";
      renderer.domElement.dataset.climbing=pose.climbing?"1":"0";
      renderer.domElement.dataset.running=pose.control?.running?"1":"0";
    }else{
      delete renderer.domElement.dataset.mascot;
      delete renderer.domElement.dataset.solidContacts;delete renderer.domElement.dataset.contactDepth;
      delete renderer.domElement.dataset.grounded;
      delete renderer.domElement.dataset.climbing;delete renderer.domElement.dataset.running;
    }
    let taps=0;for(const list of pokes.values())taps+=list.length;
    renderer.domElement.dataset.taps=String(taps);
    const faces=mascotFaces.report();
    ui?.setMascotFaces(faces);
    if(faces.length)renderer.domElement.dataset.face=faces.map(item=>item.situation).join(" ");
    else delete renderer.domElement.dataset.face;
    renderer.domElement.dataset.bubbles=String(mascotBubbles.liveCount());
    renderer.domElement.dataset.freeBubbles=String(freeBubbles.liveCount());
    renderer.domElement.dataset.bubblePops=String(host.hybrid?.world.freeBubbles.pops??0);
    renderer.domElement.dataset.inclusions=String(inclusions.liveCount());
    renderer.domElement.dataset.eaten=String(eatenLetters.liveCount());
    renderer.domElement.dataset.welcome=host.samples().filter(body=>body.mascot&&!readingAttention(body.id)).map(body=>welcomeCue(body.id)?.kind??"").filter(Boolean).join(" ");
    renderer.domElement.dataset.reading=host.samples().filter(body=>body.mascot).map(body=>readingAttention(body.id)?.kind??"").filter(Boolean).join(" ");
    const renderQuality=quality.getSettings();
    renderer.domElement.dataset.quality=liveDocument.quality;
    renderer.domElement.dataset.caustic=String(renderQuality.causticSize);
    if(metrics?.allocatedBufferBytes!=null)renderer.domElement.dataset.allocated=String(metrics.allocatedBufferBytes);
    else delete renderer.domElement.dataset.allocated;
    renderer.domElement.dataset.tethers=String(host.tethers().length);
    renderer.domElement.dataset.geometries=String(renderer.info.memory.geometries);
    renderer.domElement.dataset.textures=String(renderer.info.memory.textures);
    const bodyEvent=host.hybrid?.world.lastEvent;
    if(bodyEvent)renderer.domElement.dataset.bodyEvent=`${bodyEvent.type}:${bodyEvent.id}`;
    else delete renderer.domElement.dataset.bodyEvent;
  };
  const currentCheckpoint=():Checkpoint=>({engine:host.capture(),paused,time:simTime,moods:moods.snapshot()});
  const restore=async(checkpoint:Checkpoint,document:Readonly<SceneDocument>):Promise<void>=>{
    input.grab=null;input.controls.enabled=true;replayGrab=null;replayWalk=null;replayWalkId=null;replayJumpPending=false;replaySimulationPaused=false;commandReplay=null;
    await host.restore(checkpoint.engine,document);simulationError=null;liveDocument=document;paused=checkpoint.paused;simTime=checkpoint.time;moods.restore(checkpoint.moods);moodTime=simTime;seeded.clear();for(const [id] of checkpoint.moods)seeded.add(id);applyPresentation(document);caustics.updateBounds(host.bounds());last=performance.now();
  };
  const runExclusive=async<T>(label:string,fn:(signal:AbortSignal)=>Promise<T>,retainEngine=false):Promise<T>=>{
    if(operation)throw new Error("Une opération est déjà en cours.");
    const checkpoint=currentCheckpoint(),document=structuredClone(liveDocument),controller=new AbortController();operation=controller;manual=true;playing=false;input.controls.enabled=false;rendererHandle.suspendResize(true);
    ui?.setProgress(label);app.reportSimulation({status:"busy"});
    try{return await fn(controller.signal);}finally{try{if(!disposed){if(retainEngine){liveDocument=document;paused=checkpoint.paused;simTime=checkpoint.time;rendererHandle.resize();caustics.invalidate();}else await restore(checkpoint,document);}}finally{operation=null;manual=false;playing=false;if(!disposed){input.controls.enabled=true;rendererHandle.suspendResize(false);}last=performance.now();if(!disposed)app.reportSimulation({paused,status:paused?"paused":"running"});ui?.setProgress("");}}
  };
  const frameAll=()=>{
    // Playable objects only. The GPU bbox is the brick volume; the salon remains background decor.
    const b=host.bounds();
    const min=new THREE.Vector3(...b.min),max=new THREE.Vector3(...b.max);
    if(liveDocument.floor==="pool"){
      min.min(new THREE.Vector3(-BASIN.rx*BASIN.outer,0,-BASIN.rz*BASIN.outer));
      max.max(new THREE.Vector3(BASIN.rx*BASIN.outer,BASIN.rim,BASIN.rz*BASIN.outer));
    }
    for(const solid of props.solids(liveDocument)){
      min.min(new THREE.Vector3(solid.px-solid.hx,solid.py-solid.hy,solid.pz-solid.hz));
      max.max(new THREE.Vector3(solid.px+solid.hx,solid.py+solid.hy,solid.pz+solid.hz));
    }
    min.addScalar(-0.018);max.addScalar(0.018);
    const center=min.clone().add(max).multiplyScalar(.5);
    const angle=THREE.MathUtils.degToRad(camera.fov)*.5;
    const direction=camera.position.clone().sub(input.controls.target).normalize();
    const right=new THREE.Vector3().crossVectors(camera.up,direction).normalize();
    const up=new THREE.Vector3().crossVectors(direction,right).normalize();
    const margin=liveDocument.floor==="pool"?.93:.82;
    const tanY=Math.tan(angle)*margin,tanX=tanY*Math.max(.25,camera.aspect);
    // The salon keeps a room-sized view for words, but a lone mascot gets a hero close-up.
    const extent=Math.max(max.x-min.x,max.y-min.y,max.z-min.z);
    const room=Math.min(camera.aspect<.8?.78:.72,Math.max(.3,extent*3.2));
    let fitted=liveDocument.floor==="salon"?Math.max(input.controls.minDistance,room):input.controls.minDistance;
    const points:THREE.Vector3[]=[];
    const boxPoints=(lo:readonly number[],hi:readonly number[])=>{for(const x of [lo[0]!,hi[0]!])for(const y of [lo[1]!,hi[1]!])for(const z of [lo[2]!,hi[2]!])points.push(new THREE.Vector3(x,y,z));};
    if(liveDocument.floor==="pool"){
      boxPoints(b.min,b.max);
      for(const solid of props.solids(liveDocument))boxPoints([solid.px-solid.hx,solid.py-solid.hy,solid.pz-solid.hz],[solid.px+solid.hx,solid.py+solid.hy,solid.pz+solid.hz]);
      for(let i=0;i<64;i++){const theta=i/64*Math.PI*2;for(const y of [0,BASIN.rim])points.push(new THREE.Vector3(Math.cos(theta)*BASIN.rx*BASIN.outer,y,Math.sin(theta)*BASIN.rz*BASIN.outer));}
    }else boxPoints(min.toArray(),max.toArray());
    for(const point of points){
      const offset=point.sub(center),depth=offset.dot(direction);
      fitted=Math.max(fitted,depth+Math.abs(offset.dot(right))/tanX,depth+Math.abs(offset.dot(up))/tanY);
    }
    const clamped=Math.min(input.controls.maxDistance,Math.max(input.controls.minDistance,fitted));
    camera.position.copy(center).addScaledVector(direction,clamped);input.controls.target.copy(center);input.controls.update();
    const framedCamera={position:camera.position.toArray() as [number,number,number],target:input.controls.target.toArray() as [number,number,number]};
    if(recording)record({type:"command",command:{type:"setCamera",...framedCamera},selection:[]});
    return {camera:framedCamera};
  };
  const capabilities=(engine:EngineMode)=>({availableEngines:["hybrid","volumetric"] as const,maxObjects:engine==="hybrid"?32:3,commands:engine==="hybrid"?HYBRID_COMMANDS:BASE_COMMANDS,parameterIds:engine==="hybrid"?PARAMETERS.map(p=>p.id):[],history:engine==="hybrid",physicalCheckpoints:engine==="hybrid"});
  const record=(intent:RecordedIntent):void=>{
    if(!recording)return;
    try{recording.record(intent,recordingTimeline.elapsedMs);}catch(error){
      const interrupted=recording;recording=null;
      try{clip=interrupted.finish(recordingTimeline.elapsedMs);}catch{clip=null;}
      ui?.setProgress(`Enregistrement arrêté : ${error instanceof Error?error.message:String(error)}. ${clip?"Le clip jusqu’à cet arrêt est conservé.":"Aucun clip complet n’est disponible."} La dernière édition reste appliquée.`);
    }
  };
  const flushRecordedWalk=():void=>{
    if(!recording||!recordedWalkId||recordedWalkSig==="")return;
    record({type:"walk",objectId:recordedWalkId,x:0,z:0,active:false});
    recordedWalkSig="";
  };
  const applyIntent=async(intent:RecordedIntent):Promise<void>=>{
    if(intent.type==="command"){
      if(!commandReplay){
        const localAdapter:JellyRuntimeAdapter={getCapabilities:capabilities,captureCheckpoint:()=>host.capture(),restoreCheckpoint:async(c,d)=>host.restore(c as EngineCheckpoint,d),applyDocument:async(c,n,p)=>{await host.apply(c,n,p);applyPresentation(n,p);liveDocument=n;},perform:c=>c.type==="setPaused"?success():fail("Commande non rejouable dans ce clip.")};
        commandReplay=createDocumentCommandReplay(localAdapter,structuredClone(liveDocument));
      }
      await commandReplay.apply(intent);
      // Only an explicit clip pause stops physics. A structural edit's internal pause
      // does not suspend the replay transport or swallow the rest of the recording.
      if(intent.command.type==="setPaused")replaySimulationPaused=intent.command.paused===true;
      return;
    }
    const id=host.physicalId(intent.objectId);if(id===null)throw new Error(`Objet du geste introuvable : ${intent.objectId}`);
    if(intent.type==="walk"){
      for(const body of host.hybrid?.world.bodies??[])if(body.id!==id||intent.active===false)releaseMascotControl(body);
      replayWalk={x:intent.x,z:intent.z,running:intent.running,active:intent.active};replayWalkId=intent.objectId;return;
    }
    if(intent.type==="jump"){replayJumpPending=true;replayWalkId=intent.objectId;return;}
    if(intent.type==="bounce"){host.hybrid?.world.bounce([id]);return;}
    if(intent.type==="grab-start"){
      for(const body of host.hybrid?.world.bodies??[])releaseMascotControl(body);
      replayWalk=null;replayJumpPending=false;
      const object=host.samples().find(b=>b.id===id);if(!object)throw new Error("Point d’attache introuvable.");
      host.beginGrab(id,object.px+intent.localPoint[0],object.py+intent.localPoint[1],object.pz+intent.localPoint[2]);
      replayGrab={bodyId:id,targetX:intent.target[0],targetY:intent.target[1],targetZ:intent.target[2],velX:0,velY:0,velZ:0};
    }else if(intent.type==="grab-move"&&replayGrab){[replayGrab.targetX,replayGrab.targetY,replayGrab.targetZ]=intent.target;}
    else if(intent.type==="grab-end"){host.endGrab(replayGrab);replayGrab=null;}
  };
  const replayLocomotion=():void=>{
    if(!host.hybrid||!replayWalkId||(!replayWalk&&!replayJumpPending))return;
    const id=host.physicalId(replayWalkId);if(id===null)return;
    const body=host.hybrid.world.bodies.find(item=>item.id===id);if(!body)return;
    if(replayWalk?.active===false&&!replayJumpPending)releaseMascotControl(body);
    else body.control={x:replayWalk?.x??0,z:replayWalk?.z??0,running:replayWalk?.running??false,jump:replayJumpPending||!!body.control?.jump};
    replayJumpPending=false;
  };
  const stepReplay=(seconds:number)=>{if(!replaySimulationPaused){replayLocomotion();host.step(seconds,replayGrab);simTime+=seconds;}};
  const newClock=(source:RecordedClip<SceneDocument>)=>new ReplayClock(source,{apply:applyIntent,step:stepReplay});
  const adapter:JellyRuntimeAdapter={
    getCapabilities:capabilities,captureCheckpoint:currentCheckpoint,
    restoreCheckpoint:async(c,d)=>{
      if(recording){flushRecordedWalk();clip=recording.finish(recordingTimeline.elapsedMs);recording=null;ui?.setProgress("Enregistrement conservé et arrêté avant la restauration de l’historique.");}
      const before=manual;manual=true;try{await restore(c as Checkpoint,d);}finally{manual=before;last=performance.now();}
    },
    applyDocument:async(command,next,previous)=>{
      if(manual)return {ok:false,code:"busy",message:"Une mesure ou une capture est en cours."};
      const recordedCommand=recording?captureRecordedCommand(command,{document:previous,selection:app.getState().presentation.selection,nextDocument:next}):null;
      if(["loadScene","reset","setEngine","deleteSelection"].includes(command.type))saveCompanions();
      manual=true;
      try{
        await host.apply(command,next,previous);
        if(["addText","addBlob","applyText"].includes(command.type)){
          host.refresh();
          await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
          host.refresh();
        }
        applyPresentation(next,previous);liveDocument=next;
        if(command.type==="loadScene"||command.type==="reset")reader.clear();
        if((command.type==="addText"||command.type==="applyText")&&liveCompanion()&&companionEnabled("reading")){
          const previousIds=new Set(previous.objects.map(object=>object.id));
          const letters=next.objects.filter(object=>object.char!=="blob"&&!previousIds.has(object.id));
          const physical=new Set(letters.map(object=>host.physicalId(object.id)));
          const samples=host.samples().filter(body=>physical.has(body.id));
          if(samples.length)reader.submit(command.text,[samples.reduce((sum,b)=>sum+b.px,0)/samples.length,samples.reduce((sum,b)=>sum+b.py,0)/samples.length,samples.reduce((sum,b)=>sum+b.pz,0)/samples.length],cueTime);
        }
        if(command.type==="setFloor"&&next.floor==="salon"&&previous.floor!=="salon"){
          camera.position.copy(input.controls.target).add(new THREE.Vector3(.38,.265,.84));input.controls.update();
        }
        if(command.type==="setFloor"&&next.floor==="pool"&&previous.floor!=="pool"){
          camera.position.copy(input.controls.target).add(new THREE.Vector3(.10,.43,.66));input.controls.update();
        }
      }finally{manual=false;last=performance.now();}
      playClock=null;collector=new DiagnosticsCollector(reportEnvironment());
      if(["applyText","loadScene","setEngine","setLabProfile"].includes(command.type)||(command.type==="setParameter"&&command.restart)){paused=true;simTime=0;simulationError=null;}
      if(command.type==="reset"){simTime=0;simulationError=null;}
      if(command.type==="applyRecipe"&&next.engine==="volumetric")simulationError=null;
      if(recordedCommand)record(recordedCommand);
    },
    perform:async command=>{
      try{
        if(command.type==="cancelOperation"){operation?.abort();return success();}
        if(command.type==="setPaused"){
          if(!command.paused&&host.metrics()?.error)return fail(host.metrics()!.error!);
          paused=command.paused;if(paused)exploreKeys.clear();
          if(!paused){simulationError=null;ignoreDt=true;last=performance.now();}
          return success();
        }
        if(command.type==="frameAll"){host.refresh();return success(frameAll());}
        if(command.type==="exportImage")return success(await runExclusive("Export de l’image…",async signal=>{const {width,height}=exportDimensions(command.size,command.ratio);return {blob:await capturePng(renderer,camera,()=>render(),width,height,signal),filename:`jelly-${command.size}.png`};},true));
        if(command.type==="startRecording"){
          if(recording||playing)return fail("Arrête la lecture ou l’enregistrement en cours.");
          manual=true;try{await prepare(liveDocument);}finally{manual=false;last=performance.now();}recording=new GestureRecorder(structuredClone(liveDocument));recordingTimeline=new RecordingTimeline();recordedWalkSig="";recordedWalkId=null;paused=false;ui?.setProgress("Enregistrement · 0 s");return success();
        }
        if(command.type==="stopRecording"){
          if(!recording)return fail("Aucun enregistrement en cours.");flushRecordedWalk();clip=recording.finish(recordingTimeline.elapsedMs);recording=null;ui?.setProgress("");return success({clip});
        }
        if(command.type==="stopPlayback"){if(playing)operation?.abort();playing=false;return success();}
        if(command.type==="rewindRecording"){
          if(!clip)return fail("Aucun enregistrement disponible.");
          if(JSON.stringify(clip.scene)!==JSON.stringify(liveDocument))return fail("La composition a changé depuis l’enregistrement. Utilise Lire pour revoir le clip sans remplacer cette composition.");
          manual=true;try{await prepare(liveDocument);}finally{manual=false;last=performance.now();}paused=true;return success();
        }
        if(command.type==="playRecording"){
          if(!clip)return fail("Enregistre une séquence avant de la lire.");
          const source=clip;
          return success(await runExclusive("Lecture de l’enregistrement…",async signal=>{
            await prepare(source.scene);playClock=newClock(source);playTime=0;playing=true;paused=false;
            // Both stamps come from the frame clock. performance.now() just before the
            // request can sit ahead of that frame and make the first target step backwards.
            let previous=await nextAnimationFrame(signal);
            try {
              while(!playClock.complete){
                const now=await nextAnimationFrame(signal),dt=Math.max(0,(now-previous)/1000);previous=now;
                if(!paused){playTime=Math.min(source.durationMs,playTime+dt*1000);await playClock.advanceTo(playTime,signal);}
                render();paintCanvasDataset();app.reportSimulation({time:playTime/1000,paused,status:"busy"});
                ui?.setProgress(`Lecture · ${(playTime/1000).toFixed(1)} / ${(source.durationMs/1000).toFixed(1)} s`);
              }
              return {completed:true};
            }catch(error){if(signal.aborted)return {cancelled:true};throw error;}
            finally{playing=false;playClock=null;}
          }));
        }
        if(command.type==="exportAnimation"){
          if(!clip)return fail("Enregistre une séquence avant de l’exporter.");
          const source=clip;
          return success(await runExclusive("Préparation de la séquence PNG…",async signal=>{
            const exporter=new FrameSequenceExporter(),sink=new PngZipSink(),dimensions=exportDimensions(command.size,camera.aspect);
            const manifest=await exporter.export({clip:source,...dimensions,fps:command.fps,signal,sink,
              createEngine:()=>({prepare:async(doc,s)=>{checkAbort(s);await prepare(doc);},apply:applyIntent,step:stepReplay,capture:({width,height,signal})=>capturePng(renderer,camera,()=>render(),width,height,signal),dispose:()=>host.dispose()}),
              onProgress:p=>ui?.setProgress(`Capture ${p.completedFrames} / ${p.totalFrames} images`)});
            if(!sink.blob)throw new Error("Archive PNG absente.");return {blob:sink.blob,filename:"jelly-animation.zip",manifest};
          }));
        }
        if(command.type==="compare"){
          if(liveDocument.objects.length>3)return {ok:false,code:"limit-reached",message:"La comparaison accepte trois objets au maximum."};
          const document=structuredClone(liveDocument),scenario=createComparisonClip(document,command.scenario);
          seedLaboratory(document,document.labProfile);
          return success(await runExclusive("Préparation de la comparaison…",async signal=>{
            const result=await runComparison({scene:document,environment:reportEnvironment(),signal,
              createEngine:mode=>{
                let previous=0,clock:ReplayClock|null=null;
                return {setGpuSampleListener:listener=>{benchmarkGpuListener=listener;},flushGpuSamples:async()=>{await host.hybrid?.surface.flushTimings();await host.laboratory?.flushTimings();},prepare:async context=>{
                  await prepare({...context.scene,engine:mode});renderer.setPixelRatio(1);renderer.setSize(context.viewport.width,context.viewport.height,false);camera.aspect=context.viewport.width/context.viewport.height;camera.updateProjectionMatrix();caustics.setSize(context.quality.causticSize);
                  await renderer.compileAsync(scene,camera);render();await (renderer.backend as unknown as {device:GPUDevice}).device.queue.onSubmittedWorkDone();previous=performance.now();clock=newClock(scenario);
                },nextFrame:async context=>{
                  if(documentHidden())throw new Error("La comparaison a été interrompue car l’onglet est masqué.");
                  const now=await nextAnimationFrame(context.signal),frameMs=now-previous;previous=now;const cpu:StageDurations={};
                  if(frameMs>500){
                    const m=host.metrics();
                    return {timestampMs:now,frameMs,phase:context.phase,allocatedBufferBytes:m?.allocatedBufferBytes,vertices:m?.vertices??undefined,bricks:m?.bricks,particles:m?.particles,
                      haltError:`Comparaison interrompue : une image dure ${frameMs.toFixed(1)} ms (limite 500 ms). Le rapport conserve cette interruption et le profil demandé.`};
                  }
                  beginGpuFrame(now);
                  if(context.phase==="preparation")measureCPU(cpu,"physics",()=>{host.step(frameMs/1000,null);simTime+=frameMs/1000;});
                  else {const start=performance.now();await clock!.advanceTo(Math.min(scenario.durationMs,context.elapsedMs+frameMs),context.signal);cpu.physics=performance.now()-start;}
                  measuredTimestamp=now;render(cpu);await (renderer.backend as unknown as {device:GPUDevice}).device.queue.onSubmittedWorkDone();if(host.laboratory)await host.laboratory.readDiagnostics();host.sampleDiagnostics(now);const m=host.metrics();if(m?.error)throw new Error(m.error);
                  return {timestampMs:now,frameMs,phase:context.phase,cpuMs:cpu,allocatedBufferBytes:m?.allocatedBufferBytes,vertices:m?.vertices??undefined,bricks:m?.bricks,particles:m?.particles};
                },capture:async s=>({mimeType:"image/png" as const,dataURL:await pngUrl(await capturePng(renderer,camera,()=>render(),1280,720,s))}),dispose:()=>host.dispose()};
              },onProgress:p=>ui?.setProgress(`${p.mode=== "hybrid"?"Hybride":"Volumétrique"} · ${p.state} · ${p.run}/${p.totalRuns} · ${Math.round(p.progress*100)} %`)});
            return {...result,scenarioId:command.scenario,scenario};
          }));
        }
        return {ok:false,code:"unavailable",message:"Cette opération n’est pas disponible."};
      }catch(error){
        if(error instanceof DOMException&&error.name==="AbortError")return success({cancelled:true});
        return fail(error instanceof Error?error.message:String(error));
      }
    },
  };
  try{onStage("Préparation de la surface GPU…");await prepare(initial);}catch(error){host.dispose();input.dispose();voice.dispose();table.dispose();salon.dispose();basin.dispose();contactShadows.dispose();caustics.dispose();lighting.dispose();material.dispose();mascotFaces.dispose();freeBubbles.dispose();mascotBubbles.dispose();inclusions.dispose();eatenLetters.dispose();props.dispose();composite.dispose();env.dispose();rendererHandle.dispose();throw error;}
  const app=createJellyApp(adapter,initial);
  // Local facade edits (name, frame-all) also belong to the document. A temporary
  // replay owns its own document until the interactive checkpoint is restored.
  const unsubscribeDocument=app.subscribe(state=>{if(!manual)liveDocument=state.document;});
  const applyExploreIntent=():void=>{
    const body=mascotBody();
    if(!body||!exploreKeys.enabled)return;
    const buttons=exploreKeys.buttons();
    const walk={...walkVector(buttons,input.controls.target.x-camera.position.x,input.controls.target.z-camera.position.z),running:buttons.run};
    const jump=exploreKeys.consumeJump();
    if(body.asleep&&!walk.x&&!walk.z&&!jump)return;
    body.control={...walk,jump:jump||!!body.control?.jump};
    if(recording){
      const objectId=host.objectId(body.id);
      if(objectId){
        if(jump)record({type:"jump",objectId});
        recordedWalkId=objectId;
        const next=walkRecordingDelta(recordedWalkSig,walk);
        if(next.emit)record({type:"walk",objectId,...next.emit});
        recordedWalkSig=next.sig;
      }
    }
  };
  const recoverAndFollow=():void=>{
    const body=mascotBody();
    if(!body)return;
    if(recoverExplorePose(body,exploreStart))releaseMascotControl(body);
    input.follow(body.px,followLookHeight(body.py),body.pz);
  };
  const leaveExplore=():void=>{
    flushRecordedWalk();
    const body=mascotBody();if(body)releaseMascotControl(body);
    exploreKeys.enabled=false;exploreKeys.clear();
    exploreObjectId=null;
    input.controls.enableDamping=!reducedQuery.matches;
    if(exploreTx){
      const transaction=exploreTx;exploreTx=null;
      void (async()=>{
        if(host.hybrid)await app.dispatch({type:"moveObjects",positions:host.hybrid.positions()});
        await app.dispatch({type:"setCamera",position:camera.position.toArray() as [number,number,number],target:input.controls.target.toArray() as [number,number,number]});
        await app.commitTransaction(transaction);
      })().catch(error=>ui?.setProgress(facadeErrorText(error)));
    }
    ui?.setProgress("");
  };
  const unpauseSim=():void=>{
    paused=false;
    simulationError=null;
    ignoreDt=true;
    last=performance.now();
    app.reportSimulation({paused:false,status:"running",error:null});
  };
  const bounceSelection=async():Promise<void>=>{
    if(input.mode==="explore"||manual||playing||input.ownsPointer()||gesture)return;
    if(!host.hybrid){ui?.setProgress("Le rebond utilise le moteur hybride.");return;}
    const selection=app.getState().presentation.selection;
    const ids=bounceTargetIds(selection,liveDocument.objects,id=>host.physicalId(id));
    if(!ids.length)return;
    try{
      let transaction:TransactionId|null=null;
      const admitted=await admitObjectTransaction({
        whenIdle:()=>app.whenIdle(),
        stillHeld:()=>input.mode!=="explore"&&!manual&&!playing&&!input.ownsPointer()&&!gesture,
        begin:()=>{
          transaction=app.beginTransaction("Faire rebondir");
          return transaction;
        },
      });
      if(!admitted||!transaction)return;
      host.hybrid.world.bounce(ids);
      if(recording)for(const id of ids){
        const objectId=host.objectId(id);
        if(objectId)record({type:"bounce",objectId});
      }
      unpauseSim();
      await app.commitTransaction(transaction);
    }catch(error){ui?.setProgress(facadeErrorText(error));}
  };
  let occlusionSignature="";
  ui=mountChrome(chromeRoot,app,{
    onSceneTextInput:signal=>{if(liveCompanion()&&companionEnabled("reading"))reader.input(signal,cueTime);},
    onModeChange: mode => {
      if(mode==="explore"){
        const mascot=exploreMascotId(app.getState().document.objects,app.getState().presentation.selection);
        if(!mascot){ui?.setProgress(EXPLORE_NEED_MASCOT);ui?.setToolMode("move");input.setMode("move");return;}
        exploreObjectId=mascot;
        exploreKeys.enabled=true;exploreKeys.clear();input.setMode("explore");input.controls.enableDamping=false;
        renderer.domElement.tabIndex=-1;
        renderer.domElement.focus({preventScroll:true});
        void admitObjectTransaction({
          whenIdle:()=>app.whenIdle(),
          stillHeld:()=>input.mode==="explore"&&!exploreTx&&!!host.hybrid,
          begin:()=>{
            exploreTx=app.beginTransaction("Incarner une mascotte");
            return exploreTx;
          },
        }).then(admitted=>{
          if(!admitted||input.mode!=="explore")return;
          paused=false;
          simulationError=null;
          app.reportSimulation({paused:false,status:"running",error:null});
          const body=mascotBody();
          exploreStart=body?{px:body.px,py:body.py,pz:body.pz}:null;
          ui?.setProgress("Incarner · ZQSD pour marcher · Maj pour courir · Espace pour sauter · Avance contre un mur pour grimper · Échap pour quitter.");
        }).catch(error=>{
          ui?.setProgress(facadeErrorText(error));
          exploreKeys.enabled=false;ui?.setToolMode("move");input.setMode("move");
        });
        return;
      }
      leaveExplore();
      input.setMode(mode);
    },
    onBounce:()=>{void bounceSelection();},
    onExploreControl:(action,pressed)=>{exploreKeys.control(action,pressed&&!paused&&!manual&&!playing&&input.mode==="explore");},
    onExploreReturn:()=>{
      if(!exploreTx||!host.hybrid)return;
      const id=exploreTx;exploreTx=null;
      void app.cancelTransaction(id).then(async()=>{
        if(input.mode!=="explore")return;
        const admitted=await admitObjectTransaction({
          whenIdle:()=>app.whenIdle(),
          stillHeld:()=>input.mode==="explore"&&!exploreTx&&!!host.hybrid,
          begin:()=>{
            exploreTx=app.beginTransaction("Explorer");
            return exploreTx;
          },
        });
        if(!admitted)return;
        const body=mascotBody();
        exploreStart=body?{px:body.px,py:body.py,pz:body.pz}:null;
      }).catch(error=>ui?.setProgress(facadeErrorText(error)));
    },
    reportOcclusion:(rects)=>{
      if(disposed)return;
      rendererHandle.resize();
      const signature=rects.map(rect=>`${rect.id}:${Math.round(rect.x)}:${Math.round(rect.y)}:${Math.round(rect.width)}:${Math.round(rect.height)}`).join("|");
      if(signature===occlusionSignature)return;
      occlusionSignature=signature;
      if(!ignoreDt&&loopOrigin){host.refresh();frameAll();}
    },
    onGpuCheck:()=>runExclusive("Validation CPU / GPU…",async()=>{host.dispose();return {field:await verifyGpuField(renderer),laboratoryGelContact:await verifyLaboratoryGPU(renderer,{profile:"light",material:"gel",seconds:.5}),laboratoryViscousContact:await verifyLaboratoryGPU(renderer,{profile:"light",material:"viscous",seconds:.5}),laboratoryGelSettled:await verifyLaboratoryGPU(renderer,{profile:"light",material:"gel",seconds:1})};}),
    onDiagnosticExport:()=>collector.snapshot(),
  });
  input.setFieldSource(()=>host.samples(),()=>host.tethers(),()=>props.solids(liveDocument));
  const dispatch=(command:AppCommand)=>{void app.dispatch(command).then(result=>{if(!result.ok)ui?.setProgress(result.message);});};
  const queueMove=(command:AppCommand)=>{
    moveLatest=command;
    moveFlush=moveFlush.then(async()=>{
      if(!moveLatest)return;
      const next=moveLatest;moveLatest=null;
      const result=await app.dispatch(next);
      if(!result.ok)ui?.setProgress(result.message);
    });
  };
  const settleMoves=()=>moveFlush;
  input.setMode("move");
  input.slurp=()=>dispatch({type:"deleteSelection"});input.undo=()=>dispatch({type:"undo"});input.redo=()=>dispatch({type:"redo"});
  input.onEscape=()=>{
    if(ui?.closeHelp())return;
    if(input.mode==="explore"){leaveExplore();ui?.setToolMode("move");input.setMode("move");return;}
    const transaction=app.getState().presentation.transaction;if(transaction)void app.cancelTransaction(transaction.id);else dispatch({type:"openPanel",panel:null});
  };
  input.onBounce=()=>{void bounceSelection();};
  input.pickDecoration=raycaster=>liveDocument.floor==="pool"&&basin.machine.hit(raycaster)?"wave-machine":null;
  input.onDecorationTap=()=>{if(!manual&&!playing&&!operation)dispatch({type:"setWaveMachine",mode:nextWaveMode(liveDocument.waveMachine?.mode??"off",reducedQuery.matches)});};
  input.onTap=id=>{if(input.mode!=="explore")poke(id);};
  input.onSelect=(id,additive,objectId)=>{
    const selected=objectId??(id===null||id<0?null:host.objectId(id));
    const current=app.getState().presentation.selection;
    dispatch({type:"select",ids:selected?additive?(current.includes(selected)?current.filter(x=>x!==selected):[...current,selected]):[selected]:[]});
  };
  input.onGrabBegin=(id,x,y,z)=>{
    if(manual||playing||input.mode==="explore")return false;
    const generation=input.admissionGeneration();
    const solidId=input.pickedSolidId;
    if(solidId&&input.mode!=="move")return false;
    if(input.mode==="move"&&!host.hybrid)return false;
    ui?.setProgress("");
    return admitObjectTransaction({
      whenIdle:()=>app.whenIdle(),
      stillHeld:()=>input.ownsAdmission(generation,id),
      begin:()=>{
        gesture=app.beginTransaction(input.mode==="move"?"Déplacer un objet":"Malaxer la gelée");
        return gesture;
      },
    }).then(admitted=>{
      if(!admitted)return false;
      if(!input.ownsAdmission(generation,id)){
        const transaction=gesture;gesture=null;
        if(transaction)void app.cancelTransaction(transaction).catch(error=>ui?.setProgress(facadeErrorText(error)));
        return false;
      }
      ui?.setProgress("");
      void app.dispatch({type:"dismissMessage"});
      if(solidId){
        const solid=props.solids(liveDocument).find(item=>item.id===solidId);
        if(!solid){const transaction=gesture;gesture=null;if(transaction)void app.cancelTransaction(transaction);return false;}
        grabObject=solidId;moveOrigin=[solid.px,solid.py,solid.pz];pauseBeforeMove=paused;paused=true;
        return true;
      }
      grabObject=host.objectId(id);
      if(input.mode==="move") {
        const body=host.samples().find(b=>b.id===id);if(!body){const transaction=gesture;gesture=null;grabObject=null;if(transaction)void app.cancelTransaction(transaction);return false;}
        moveOrigin=[body.px,body.py,body.pz];pauseBeforeMove=paused;paused=true;
        return true;
      }
      host.beginGrab(id,x,y,z);
      unpauseSim();
      const b=host.samples().find(b=>b.id===id);if(grabObject&&b)record({type:"grab-start",objectId:grabObject,localPoint:[x-b.px,y-b.py,z-b.pz],target:[x,y,z]});return true;
    }).catch(error=>{ui?.setProgress(facadeErrorText(error));return false;});
  };
  input.onDragMove=(_id,delta)=>{
    if(!moveOrigin||!grabObject)return;
    const solid=props.solids(liveDocument).find(item=>item.id===grabObject);
    if(solid){
      queueMove({type:"moveObjects",positions:[{id:grabObject,position:movedPosition(moveOrigin,delta,solid.hy)}]});
      return;
    }
    const body=host.samples().find(b=>host.objectId(b.id)===grabObject);if(!body)return;
    queueMove({type:"moveObjects",positions:[{id:grabObject,position:movedPosition(moveOrigin,delta,bodyHalfHeight(body))}]});
  };
  input.onGrabEnd=cancelled=>{
    const restorePause=moveOrigin?pauseBeforeMove:null;
    if(moveOrigin){
      moveOrigin=null;grabObject=null;
      const transaction=gesture;gesture=null;
      void settleMoves().then(()=>{
        if(transaction)return cancelled?app.cancelTransaction(transaction):app.commitTransaction(transaction);
      }).catch(error=>ui?.setProgress(facadeErrorText(error)));
      if(restorePause!==null)queueMicrotask(()=>{paused=restorePause;});
      return;
    }
    host.endGrab(input.grab,cancelled);if(grabObject)record({type:"grab-end",objectId:grabObject});grabObject=null;
    const transaction=gesture;gesture=null;if(!transaction)return;
    if(cancelled)void app.cancelTransaction(transaction).catch(error=>ui?.setProgress(facadeErrorText(error)));
    else {if(!recording)void app.dispatch({type:"moveObjects",positions:host.hybrid?.positions()??[]});void app.commitTransaction(transaction).catch(error=>ui?.setProgress(facadeErrorText(error)));}
  };
  const onCameraEnd=()=>{if(!manual&&!playing&&input.mode!=="explore"&&!input.ownsPointer()&&!gesture&&!app.getState().presentation.transaction)dispatch({type:"setCamera",position:camera.position.toArray(),target:input.controls.target.toArray()});};input.controls.addEventListener("end",onCameraEnd);
  const onVisibility=()=>{hidden=document.hidden;last=performance.now();quality.resetMeasurements();if(hidden){saveCompanions();exploreKeys.clear();input.escape();}};document.addEventListener("visibilitychange",onVisibility);
  window.addEventListener("pagehide",saveCompanions);
  const onReduced=()=>{if(input.mode!=="explore")input.controls.enableDamping=!reducedQuery.matches;};reducedQuery.addEventListener("change",onReduced);
  function documentHidden(){return document.hidden;}
  const stop=()=>{
    if(disposed)return;
    saveCompanions();window.removeEventListener("pagehide",saveCompanions);
    disposed=true;running=false;operation?.abort();renderer.setAnimationLoop(null);document.removeEventListener("visibilitychange",onVisibility);reducedQuery.removeEventListener("change",onReduced);
    unsubscribeDocument();input.controls.removeEventListener("end",onCameraEnd);input.dispose();voice.dispose();ui?.dispose();host.dispose();table.dispose();salon.dispose();basin.dispose();contactShadows.dispose();lighting.dispose();caustics.dispose();mascotFaces.dispose();freeBubbles.dispose();mascotBubbles.dispose();inclusions.dispose();eatenLetters.dispose();props.dispose();composite.dispose();env.dispose();material.dispose();rendererHandle.dispose();
  };
  fatalHandler=error=>{running=false;renderer.setAnimationLoop(null);paused=true;app.reportSimulation({paused:true,status:"error",error:error.message});onFatal(error,structuredClone(liveDocument));};
  const frame=async(now:number)=>{
    if(!running||framePending)return;
    if(ignoreDt||last===0){ignoreDt=false;last=now;loopOrigin=now;}
    const frameMs=now-last;last=now;if(hidden||manual||operation)return;
    framePending=true;
    try{
      const dt=Math.max(0,frameMs/1000),cpu:StageDurations={};
      let simulation:FrameMeasurement["simulation"];
      const collectDiagnostics=diagnosticUrl||app.getState().presentation.panel==="diagnostics";
      if(collectDiagnostics&&!wasCollectingDiagnostics)collector=new DiagnosticsCollector(reportEnvironment());
      wasCollectingDiagnostics=collectDiagnostics;
      const bootHitch=loopOrigin!==0&&now-loopOrigin<1500;
      if(!paused&&dt>.5&&!bootHitch){paused=true;exploreKeys.clear();ui?.setProgress("Simulation mise en pause après une interruption supérieure à 500 ms. Reprends, choisis un profil moins coûteux ou relance en hybride.");}
      if(collectDiagnostics)beginGpuFrame(now);
      if(playing&&playClock&&clip){liveTouch=null;clearStroke();playTime=Math.min(clip.durationMs,playTime+dt*1000);await playClock.advanceTo(playTime);if(playClock.complete){playing=false;paused=true;}}
      else if(!paused)measureCPU(cpu,"physics",()=>{
        const grab=input.mode==="explore"?null:input.grab;
        liveTouch=currentTouch();
        if(host.hybrid)simulation=host.hybrid.stepInteractive(dt,grab,input.mode==="explore"?applyExploreIntent:undefined,liveTouch);
        else {liveTouch=null;clearStroke();host.step(dt,grab);}
        const acceptedDt=simulation?.acceptedSeconds??dt;
        simTime+=acceptedDt;if(recording)recordingTimeline.advance(acceptedDt);
        if(input.mode==="explore")recoverAndFollow();
      });
      else {liveTouch=null;clearStroke();}
      if(recording&&grabObject&&input.grab)record({type:"grab-move",objectId:grabObject,target:[input.grab.targetX,input.grab.targetY,input.grab.targetZ]});
      if(recording&&recordingTimeline.complete){flushRecordedWalk();clip=recording.finish(120000);recording=null;ui?.setProgress("Enregistrement arrêté à 120 s.");}
      cueDt=liveCompanion()?Math.min(.1,dt):0;cueTime+=cueDt;
      measuredTimestamp=now;input.update();render(cpu);
      const queuedMetrics=host.metrics();
      const measurement:FrameMeasurement={timestampMs:now,frameMs,cpuMs:cpu,simulation,phase:paused?"paused":"steady",allocatedBufferBytes:queuedMetrics?.allocatedBufferBytes,vertices:queuedMetrics?.vertices??undefined,bricks:queuedMetrics?.bricks,particles:queuedMetrics?.particles};
      // Record before awaiting GPU completion so delayed timestamp queries can attach to this frame.
      if(collectDiagnostics)collector.recordFrame(measurement);
      // Bound queued volumetric work. A slow GPU must not accumulate unbounded simulated frames.
      if(host.laboratory)await (renderer.backend as unknown as {device:GPUDevice}).device.queue.onSubmittedWorkDone();
      host.sampleDiagnostics(now);
      const metrics=host.metrics();if(metrics?.error){paused=true;simulationError=metrics.error;}
      const settings=quality.observe(frameMs,now);if(settings){rendererHandle.setPixelBudget(settings.pixelBudget);caustics.setSize(settings.causticSize);}
      paintCanvasDataset();
      const liveTx=app.getState().presentation.transaction;
      renderer.domElement.dataset.transaction=liveTx?liveTx.id:"";
      if(!bootHitch&&frameMs>0&&frameMs<200){
        frameSamples.push(frameMs);
        if(frameSamples.length>180)frameSamples.shift();
      }
      if(frameSamples.length>=45){
        const stats=distribution(frameSamples);
        if(stats.p95Ms!==null)renderer.domElement.dataset.p95=stats.p95Ms.toFixed(1);
        if(stats.medianMs!==null)renderer.domElement.dataset.median=stats.medianMs.toFixed(1);
        renderer.domElement.dataset.frameSamples=String(stats.samples);
      }
      if(now-lastPublish>500){
        lastPublish=now;app.reportSimulation({time:simTime,paused,status:simulationError?"error":paused?"paused":"running",error:simulationError});
        if(collectDiagnostics){
          const report=collector.snapshot();
          ui?.setDiagnostics(JSON.stringify({engine:liveDocument.engine,environment:report.environment,phases:{preparation:report.preparationFrames,paused:report.pausedFrames,steady:report.frame.samples},rendererTrackedResources:{...renderer.info.memory},frame:report.frame,cpu:report.cpu,gpu:report.gpu,resources:metrics},null,2));
        }
        if(simulationError)ui?.setProgress(simulationError);
        else if(recording)ui?.setProgress(`Enregistrement · ${(recordingTimeline.elapsedMs/1000).toFixed(1)} s`);
        else if(metrics?.nearBoundary)ui?.setProgress("La matière approche de la limite du laboratoire.");
      }
    }catch(error){paused=true;simulationError=error instanceof Error?error.message:String(error);ui?.setProgress(simulationError);app.reportSimulation({paused:true,status:"error",error:simulationError});}finally{framePending=false;}
  };
  onStage("Compilation du matériau…");
  try{await renderer.compileAsync(scene,camera);render();await (renderer.backend as unknown as {device:GPUDevice}).device.queue.onSubmittedWorkDone();}catch(error){stop();throw error;}
  ignoreDt=true;last=0;loopOrigin=0;
  onStage("");
  renderer.setAnimationLoop(frame);
  requestAnimationFrame(()=>{ if(!disposed){host.refresh();frameAll();} });
  return stop;
}
