import * as THREE from "three/webgpu";
import { createRenderer } from "./graphics/renderer.ts";
import { createEnvironment } from "./graphics/environment.ts";
import { createTable } from "./graphics/table.ts";
import { createJellyMaterial } from "./graphics/jelly-material.ts";
import { createComposite } from "./graphics/composite.ts";
import { CausticField } from "./graphics/caustics.ts";
import { SceneLighting } from "./graphics/lighting.ts";
import { capturePng, exportDimensions } from "./graphics/capture.ts";
import { EngineHost, type EngineCheckpoint } from "./engines/host.ts";
import { PlayInput } from "./input.ts";
import { mountChrome } from "./ui/chrome.ts";
import { createDefaultDocument, createJellyApp, captureRecordedCommand, createDocumentCommandReplay, RecordingTimeline, PARAMETERS, type AppCommand, type CommandResult, type EngineMode, type JellyRuntimeAdapter, type SceneDocument, type TransactionId } from "./app/index.ts";
import { AdaptiveQualityController } from "./services/quality.ts";
import { DiagnosticsCollector, browserEnvironment, diagnosticsEnabled, measureCPU, type FrameMeasurement, type StageDurations } from "./diagnostics/metrics.ts";
import { runComparison, checkAbort, type BenchmarkGpuSampleListener } from "./services/comparison.ts";
import { GestureRecorder, ReplayClock, type RecordedClip, type RecordedIntent } from "./services/recording.ts";
import { FrameSequenceExporter } from "./services/export.ts";
import { PngZipSink } from "./services/zip.ts";
import { verifyLaboratoryGPU } from "./lab/verify-gpu.ts";
import { seedLaboratory } from "./lab/seed.ts";
import { createComparisonClip } from "./services/app-scenarios.ts";
import { verifyGpuField } from "./diagnostics/gpu-checks.ts";
import type { GrabState } from "./physics/world.ts";

const BASE_COMMANDS=["setEngine","setLabProfile","setColor","applyRecipe","setLight","setFloor","setCamera","setQuality","setPaused","frameAll","reset","loadScene","exportImage","compare","cancelOperation","startRecording","stopRecording","playRecording","stopPlayback","rewindRecording","exportAnimation"] as const;
const HYBRID_COMMANDS=[...BASE_COMMANDS,"addText","applyText","addBlob","deleteSelection","duplicateSelection","setParameter","setFusionMode","moveObjects","alignSelection","recenter"] as const;
const success=(data?:unknown):CommandResult=>({ok:true,data});
const fail=(message:string):CommandResult=>({ok:false,code:"recoverable-error",message});
const pngUrl=(blob:Blob):Promise<string>=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(r.error);r.readAsDataURL(blob);});
function nextAnimationFrame(signal:AbortSignal):Promise<number>{return new Promise((resolve,reject)=>{checkAbort(signal);const abort=()=>{cancelAnimationFrame(id);reject(new DOMException("Annulé","AbortError"));};const id=requestAnimationFrame(now=>{signal.removeEventListener("abort",abort);resolve(now);});signal.addEventListener("abort",abort,{once:true});});}

type Checkpoint={engine:EngineCheckpoint;paused:boolean;time:number};
export async function startGame(viewport:HTMLElement,chromeRoot:HTMLElement,onStage:(message:string)=>void,onFatal:(error:Error,document?:SceneDocument)=>void,initialDocument:SceneDocument=createDefaultDocument()):Promise<()=>void>{
  let running=true,disposed=false,paused=false,simTime=0,manual=false,hidden=document.hidden;
  let simulationError:string|null=null;
  let fatalHandler=(error:Error)=>onFatal(error);
  onStage("Initialisation WebGPU…");
  const rendererHandle=await createRenderer(viewport,error=>fatalHandler(error));
  const {renderer,camera}=rendererHandle;
  const scene=new THREE.Scene(),env=createEnvironment(renderer,scene),caustics=new CausticField(),table=createTable(caustics),lighting=new SceneLighting(scene,caustics);
  scene.add(table.mesh);
  const material=createJellyMaterial(),composite=createComposite(renderer,scene,camera);
  const reducedQuery=window.matchMedia("(prefers-reduced-motion: reduce)");
  const host=new EngineHost(renderer,scene,material,()=>reducedQuery.matches);
  const input=new PlayInput(camera,renderer.domElement);input.controls.enableDamping=!reducedQuery.matches;input.controls.maxDistance=2;
  const initial=initialDocument;
  let liveDocument:Readonly<SceneDocument>=initial;
  let operation:AbortController|null=null,recording:GestureRecorder<SceneDocument>|null=null,clip:RecordedClip<SceneDocument>|null=null;
  let recordingTimeline=new RecordingTimeline();
  let commandReplay:ReturnType<typeof createDocumentCommandReplay>|null=null;
  let playing=false,playClock:ReplayClock|null=null,playTime=0,framePending=false;
  let replayGrab:GrabState|null=null;
  let replaySimulationPaused=false;
  let gesture:TransactionId|null=null,grabObject:string|null=null;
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
  let last=performance.now(),lastPublish=0;
  const applyPresentation=(doc:Readonly<SceneDocument>,previous?:Readonly<SceneDocument>):void=>{
    if(!previous||JSON.stringify(previous.light)!==JSON.stringify(doc.light))lighting.apply(doc.light);
    if(!previous||previous.floor!==doc.floor)table.setKind(doc.floor);
    if(!previous||JSON.stringify(previous.camera)!==JSON.stringify(doc.camera)){
      camera.position.fromArray(doc.camera.position);input.controls.target.fromArray(doc.camera.target);camera.lookAt(input.controls.target);input.controls.update();
    }
    if(!previous||previous.quality!==doc.quality){const q=quality.setMode(doc.quality);rendererHandle.setPixelBudget(q.pixelBudget);caustics.setSize(q.causticSize);}
    caustics.invalidate();
  };
  const prepare=async(doc:Readonly<SceneDocument>):Promise<void>=>{await host.prepare(doc);simulationError=null;liveDocument=doc;simTime=0;replayGrab=null;replaySimulationPaused=false;commandReplay=null;applyPresentation(doc);caustics.updateBounds(host.bounds());};
  const beginGpuFrame=(timestamp:number):void=>{
    measuredTimestamp=timestamp;
    const target=collector,listener=benchmarkGpuListener;
    const attach=(s:import("./graphics/gpu-timing.ts").GpuTimingSample)=>{if(listener)listener(s);else target.attachGpuSample(s.timestampMs,s.gpuMs);};
    host.hybrid?.surface.beginTiming(measuredTimestamp,attach);host.laboratory?.beginTiming(measuredTimestamp,attach);
  };
  const render=(cpu:StageDurations={}):void=>{
    const changed=measureCPU(cpu,"meshing",()=>host.refresh());
    if(changed){caustics.updateBounds(host.bounds());lighting.invalidateShadow();}
    if(host.mesh)measureCPU(cpu,"caustics",()=>caustics.render(renderer,scene,host.mesh!));
    measureCPU(cpu,"composition",()=>composite.render());
  };
  const currentCheckpoint=():Checkpoint=>({engine:host.capture(),paused,time:simTime});
  const restore=async(checkpoint:Checkpoint,document:Readonly<SceneDocument>):Promise<void>=>{
    input.grab=null;input.controls.enabled=true;replayGrab=null;replaySimulationPaused=false;commandReplay=null;
    await host.restore(checkpoint.engine,document);simulationError=null;liveDocument=document;paused=checkpoint.paused;simTime=checkpoint.time;applyPresentation(document);caustics.updateBounds(host.bounds());last=performance.now();
  };
  const runExclusive=async<T>(label:string,fn:(signal:AbortSignal)=>Promise<T>,retainEngine=false):Promise<T>=>{
    if(operation)throw new Error("Une opération est déjà en cours.");
    const checkpoint=currentCheckpoint(),document=structuredClone(liveDocument),controller=new AbortController();operation=controller;manual=true;playing=false;input.controls.enabled=false;rendererHandle.suspendResize(true);
    ui?.setProgress(label);app.reportSimulation({status:"busy"});
    try{return await fn(controller.signal);}finally{try{if(!disposed){if(retainEngine){liveDocument=document;paused=checkpoint.paused;simTime=checkpoint.time;rendererHandle.resize();caustics.invalidate();}else await restore(checkpoint,document);}}finally{operation=null;manual=false;playing=false;if(!disposed){input.controls.enabled=true;rendererHandle.suspendResize(false);}last=performance.now();if(!disposed)app.reportSimulation({paused,status:paused?"paused":"running"});ui?.setProgress("");}}
  };
  const frameAll=()=>{
    const b=host.bounds(),center=new THREE.Vector3(...b.min).add(new THREE.Vector3(...b.max)).multiplyScalar(.5);
    const span=new THREE.Vector3(...b.max).sub(new THREE.Vector3(...b.min));
    const radius=Math.max(.05,span.length()*.5),angle=THREE.MathUtils.degToRad(camera.fov)*.5;
    const distance=radius/Math.sin(Math.atan(Math.tan(angle)*Math.min(1,camera.aspect)))*1.1;
    const direction=camera.position.clone().sub(input.controls.target).normalize();camera.position.copy(center).addScaledVector(direction,distance);input.controls.target.copy(center);input.controls.update();
    const framedCamera={position:camera.position.toArray(),target:input.controls.target.toArray()};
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
    if(intent.type==="grab-start"){
      const object=host.samples().find(b=>b.id===id);if(!object)throw new Error("Point d’attache introuvable.");
      host.beginGrab(id,object.px+intent.localPoint[0],object.py+intent.localPoint[1],object.pz+intent.localPoint[2]);
      replayGrab={bodyId:id,targetX:intent.target[0],targetY:intent.target[1],targetZ:intent.target[2],velX:0,velY:0,velZ:0};
    }else if(intent.type==="grab-move"&&replayGrab){[replayGrab.targetX,replayGrab.targetY,replayGrab.targetZ]=intent.target;}
    else if(intent.type==="grab-end"){host.endGrab(replayGrab);replayGrab=null;}
  };
  const stepReplay=(seconds:number)=>{if(!replaySimulationPaused){host.step(seconds,replayGrab);simTime+=seconds;}};
  const newClock=(source:RecordedClip<SceneDocument>)=>new ReplayClock(source,{apply:applyIntent,step:stepReplay});
  const adapter:JellyRuntimeAdapter={
    getCapabilities:capabilities,captureCheckpoint:currentCheckpoint,
    restoreCheckpoint:async(c,d)=>{
      if(recording){clip=recording.finish(recordingTimeline.elapsedMs);recording=null;ui?.setProgress("Enregistrement conservé et arrêté avant la restauration de l’historique.");}
      const before=manual;manual=true;try{await restore(c as Checkpoint,d);}finally{manual=before;last=performance.now();}
    },
    applyDocument:async(command,next,previous)=>{
      if(manual)return {ok:false,code:"busy",message:"Une mesure ou une capture est en cours."};
      const recordedCommand=recording&&command.type!=="moveObjects"?captureRecordedCommand(command,{document:previous,selection:app.getState().presentation.selection,nextDocument:next}):null;
      manual=true;
      try{await host.apply(command,next,previous);applyPresentation(next,previous);liveDocument=next;}finally{manual=false;last=performance.now();}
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
          paused=command.paused;if(!paused)simulationError=null;last=performance.now();return success();
        }
        if(command.type==="frameAll")return success(frameAll());
        if(command.type==="exportImage")return success(await runExclusive("Export de l’image…",async signal=>{const {width,height}=exportDimensions(command.size,command.ratio);return {blob:await capturePng(renderer,camera,()=>render(),width,height,signal),filename:`jelly-${command.size}.png`};},true));
        if(command.type==="startRecording"){
          if(recording||playing)return fail("Arrête la lecture ou l’enregistrement en cours.");
          manual=true;try{await prepare(liveDocument);}finally{manual=false;last=performance.now();}recording=new GestureRecorder(structuredClone(liveDocument));recordingTimeline=new RecordingTimeline();paused=false;ui?.setProgress("Enregistrement · 0 s");return success();
        }
        if(command.type==="stopRecording"){
          if(!recording)return fail("Aucun enregistrement en cours.");clip=recording.finish(recordingTimeline.elapsedMs);recording=null;ui?.setProgress("");return success({clip});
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
            let previous=performance.now();
            try {
              while(!playClock.complete){
                const now=await nextAnimationFrame(signal),dt=(now-previous)/1000;previous=now;
                if(!paused){playTime=Math.min(source.durationMs,playTime+dt*1000);await playClock.advanceTo(playTime,signal);}
                render();app.reportSimulation({time:playTime/1000,paused,status:"busy"});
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
  try{onStage("Préparation de la surface GPU…");await prepare(initial);}catch(error){host.dispose();input.dispose();table.dispose();caustics.dispose();lighting.dispose();material.dispose();composite.dispose();env.dispose();rendererHandle.dispose();throw error;}
  const app=createJellyApp(adapter,initial);
  // Local facade edits (name, frame-all) also belong to the document. A temporary
  // replay owns its own document until the interactive checkpoint is restored.
  const unsubscribeDocument=app.subscribe(state=>{if(!manual)liveDocument=state.document;});
  ui=mountChrome(chromeRoot,app,{onGpuCheck:()=>runExclusive("Validation CPU / GPU…",async()=>{host.dispose();return {field:await verifyGpuField(renderer),laboratoryGelContact:await verifyLaboratoryGPU(renderer,{profile:"light",material:"gel",seconds:.5}),laboratoryViscousContact:await verifyLaboratoryGPU(renderer,{profile:"light",material:"viscous",seconds:.5}),laboratoryGelSettled:await verifyLaboratoryGPU(renderer,{profile:"light",material:"gel",seconds:1})};}),onDiagnosticExport:()=>collector.snapshot()});
  input.setFieldSource(()=>host.samples(),()=>host.tethers());
  const dispatch=(command:AppCommand)=>{void app.dispatch(command).then(result=>{if(!result.ok)ui?.setProgress(result.message);});};
  input.typed=text=>dispatch({type:"addText",text});input.slurp=()=>dispatch({type:"deleteSelection"});input.undo=()=>dispatch({type:"undo"});input.redo=()=>dispatch({type:"redo"});
  input.onEscape=()=>{const transaction=app.getState().presentation.transaction;if(transaction)void app.cancelTransaction(transaction.id);else dispatch({type:"openPanel",panel:null});};
  input.onSelect=(id,additive)=>{const selected=id===null?null:host.objectId(id),current=app.getState().presentation.selection;dispatch({type:"select",ids:selected?additive?(current.includes(selected)?current.filter(x=>x!==selected):[...current,selected]):[selected]:[]});};
  input.onGrabBegin=(id,x,y,z)=>{
    if(manual||playing)return false;
    try{if(host.hybrid)gesture=app.beginTransaction("Déplacer une lettre");}catch(error){ui?.setProgress(String(error));return false;}
    grabObject=host.objectId(id);host.beginGrab(id,x,y,z);
    const b=host.samples().find(b=>b.id===id);if(grabObject&&b)record({type:"grab-start",objectId:grabObject,localPoint:[x-b.px,y-b.py,z-b.pz],target:[x,y,z]});return true;
  };
  input.onGrabEnd=cancelled=>{
    host.endGrab(input.grab,cancelled);if(grabObject)record({type:"grab-end",objectId:grabObject});grabObject=null;
    const transaction=gesture;gesture=null;if(!transaction)return;
    if(cancelled)void app.cancelTransaction(transaction).catch(error=>ui?.setProgress(String(error)));
    else {if(!recording)void app.dispatch({type:"moveObjects",positions:host.hybrid?.positions()??[]});void app.commitTransaction(transaction).catch(error=>ui?.setProgress(String(error)));}
  };
  const onCameraEnd=()=>{if(!manual&&!playing)dispatch({type:"setCamera",position:camera.position.toArray(),target:input.controls.target.toArray()});};input.controls.addEventListener("end",onCameraEnd);
  const onVisibility=()=>{hidden=document.hidden;last=performance.now();quality.resetMeasurements();if(hidden)input.escape();};document.addEventListener("visibilitychange",onVisibility);
  const onReduced=()=>{input.controls.enableDamping=!reducedQuery.matches;};reducedQuery.addEventListener("change",onReduced);
  function documentHidden(){return document.hidden;}
  const stop=()=>{
    if(disposed)return;disposed=true;running=false;operation?.abort();renderer.setAnimationLoop(null);document.removeEventListener("visibilitychange",onVisibility);reducedQuery.removeEventListener("change",onReduced);
    unsubscribeDocument();input.controls.removeEventListener("end",onCameraEnd);input.dispose();ui?.dispose();host.dispose();table.dispose();lighting.dispose();caustics.dispose();composite.dispose();env.dispose();material.dispose();rendererHandle.dispose();
  };
  fatalHandler=error=>{running=false;renderer.setAnimationLoop(null);paused=true;app.reportSimulation({paused:true,status:"error",error:error.message});onFatal(error,structuredClone(liveDocument));};
  const frame=async(now:number)=>{
    if(!running||framePending)return;
    const frameMs=now-last;last=now;if(hidden||manual)return;
    framePending=true;
    try{
      const dt=Math.max(0,frameMs/1000),cpu:StageDurations={};
      const collectDiagnostics=diagnosticUrl||app.getState().presentation.panel==="diagnostics";
      if(collectDiagnostics&&!wasCollectingDiagnostics)collector=new DiagnosticsCollector(reportEnvironment());
      wasCollectingDiagnostics=collectDiagnostics;
      if(!paused&&dt>.5){paused=true;ui?.setProgress("Simulation mise en pause après une interruption supérieure à 500 ms. Reprends, choisis un profil moins coûteux ou relance en hybride.");}
      if(collectDiagnostics)beginGpuFrame(now);
      if(playing&&playClock&&clip){playTime=Math.min(clip.durationMs,playTime+dt*1000);await playClock.advanceTo(playTime);if(playClock.complete){playing=false;paused=true;}}
      else if(!paused)measureCPU(cpu,"physics",()=>{host.step(dt,input.grab);simTime+=dt;if(recording)recordingTimeline.advance(dt);});
      if(recording&&grabObject&&input.grab)record({type:"grab-move",objectId:grabObject,target:[input.grab.targetX,input.grab.targetY,input.grab.targetZ]});
      if(recording&&recordingTimeline.complete){clip=recording.finish(120000);recording=null;ui?.setProgress("Enregistrement arrêté à 120 s.");}
      measuredTimestamp=now;input.update();render(cpu);
      const queuedMetrics=host.metrics();
      const measurement:FrameMeasurement={timestampMs:now,frameMs,cpuMs:cpu,phase:paused?"paused":"steady",allocatedBufferBytes:queuedMetrics?.allocatedBufferBytes,vertices:queuedMetrics?.vertices??undefined,bricks:queuedMetrics?.bricks,particles:queuedMetrics?.particles};
      // Record before awaiting GPU completion so delayed timestamp queries can attach to this frame.
      if(collectDiagnostics)collector.recordFrame(measurement);
      // Bound queued volumetric work. A slow GPU must not accumulate unbounded simulated frames.
      if(host.laboratory)await (renderer.backend as unknown as {device:GPUDevice}).device.queue.onSubmittedWorkDone();
      host.sampleDiagnostics(now);
      const metrics=host.metrics();if(metrics?.error){paused=true;simulationError=metrics.error;}
      const settings=quality.observe(frameMs,now);if(settings){rendererHandle.setPixelBudget(settings.pixelBudget);caustics.setSize(settings.causticSize);}
      renderer.domElement.dataset.mesher="gpu";renderer.domElement.dataset.engine=liveDocument.engine;renderer.domElement.dataset.bodyCount=String(liveDocument.objects.length);renderer.domElement.dataset.grabbing=input.grab?"1":"0";
      renderer.domElement.dataset.bricks=String(metrics?.bricks??0);renderer.domElement.dataset.dirtyBricks=String(metrics?.dirtyBricks??0);renderer.domElement.dataset.simulationTime=simTime.toFixed(3);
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
  last=performance.now();renderer.setAnimationLoop(frame);onStage("");return stop;
}
