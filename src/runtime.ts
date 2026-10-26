import * as THREE from "three/webgpu";
import { createRenderer } from "./graphics/renderer.ts";
import {isWelcomeDocument} from "./app/floor-seating.ts";
import { createEnvironment } from "./graphics/environment.ts";
import { createTable } from "./graphics/table.ts";
import { nextWaveMode } from "./physics/wave-machine.ts";
import { Basin } from "./graphics/basin.ts";
import { BASIN } from "./physics/water.ts";
import { deferredFloorTextures } from "./graphics/floor-textures.ts";
import { FLOOR_TEXTURE_URLS } from "./graphics/floor-assets.ts";
import { DeferredSalon } from "./graphics/salon.ts";
import { hasBasin, hasCandy, hasSalon, hasTown, salonShiftZ } from "./app/floor.ts";
import { CANDY } from "./physics/candy-layout.ts";
import { SalonContactShadows } from "./graphics/contact-shadows.ts";
import salonUrl from "./assets/salon.glb?url";
import candyUrl from "./assets/candy.glb?url";
import candyLightmapUrl from './assets/candy-lightmap.webp?url';
import candyNightLightmapUrl from './assets/candy-lightmap-night.webp?url';
import { CandyLand } from "./graphics/candy-land.ts";
import townUrl from "./assets/town.glb?url";
import townDetailsUrl from "./assets/town-details.glb?url";
import townLightmapUrl from "./assets/town-lightmap.webp?url";
import townNightLightmapUrl from "./assets/town-lightmap-night.webp?url";
import { TownLand } from "./graphics/town-land.ts";
import { TOWN, TOWN_SCALE } from "./physics/town-layout.ts";
import { createJellyMaterial } from "./graphics/jelly-material.ts";
import { createComposite } from "./graphics/composite.ts";
import { CausticField } from "./graphics/caustics.ts";
import { SceneLighting } from "./graphics/lighting.ts";
import { daylight } from "./graphics/daylight.ts";
import { createVillageDocument, withFurniture } from "./app/scene.ts";
import { villageHour, hash as hashVillage } from "#sim/clock.ts";
import { openVillageStore } from "./services/village.ts";
import { mountVillage } from "./ui/village.ts";
import {dailyPickups, fallenCotton, collect, countItem, itemName, takeItem, dryPoint, ITEMS, type Pickup, type ItemId} from "#sim/items.ts";
import {VillagePickups} from "./graphics/village-pickups.ts";
import {PralineLeaves} from "./graphics/praline-leaf.ts";
import {PRALINE_LEAVES,observeLeaf,gatherLeaf,pralineWalkAvailable,herbariumComplete,herbariumHint,leafComment,serveHerbariumTea,receiveHerbariumGift,isPralineLeafId,type PralineLeafId,type TeaFlavor,villageSeason} from "#sim/herbarium.ts";
import {HERBARIUM_TEA,type HerbariumLeaf} from "#world/herbarium-placement.ts";
import {HerbariumPlacementClient} from "./services/herbarium-placement-client.ts";
import {FROST_SITES,frostWalkAvailable,observeFrost,frostRitual,receiveFrostGift,frostHint,isFrostSite,type FrostSiteId,type FrostRitual} from "#sim/frost.ts";
import {FrostWalk} from "./graphics/frost-walk.ts";
import {outsideResidents,residentBudget} from "#sim/schedule.ts";
import {VillageDriver,villageAuthoringPositions} from "./runtime/village-driver.ts";
import {VILLAGERS,type VillagerId} from "#sim/residents.ts";
import {nextLine,talk,acceptRequest,offer,dailyRequests,dailyMail} from "#sim/lines.ts";
import {shopStock,sellPrice,sell,buy,itemOfDay} from "#sim/economy.ts";
import {claimReward} from "#sim/rewards.ts";
import {RECIPES,craft,decorBase,decorId,decorTurn,type DecorBaseId,type DecorItemId} from "#sim/catalogue.ts";
import {placement,PLACEMENT_STEP} from "#world/placement.ts";
import {FurnishingLedger} from "#sim/furnishing.ts";
import {shakeTree,castLine,fishingPhase,reelIn,catchFirefly,digTreasure,type Fishing} from "#sim/activities.ts";
import {VillageActivities} from "./graphics/village-activities.ts";
import {sceneWaters} from "./physics/scene-waters.ts";
import {dayEvents,eventLabel,rainEnabled} from "#sim/events.ts";
import {VillageEvents} from "./graphics/village-events.ts";
import {VillageAmbience} from "./services/village-ambience.ts";
import { EngineHost, type EngineCheckpoint } from "./engines/host.ts";
import { PlayInput } from "./input.ts";
import { admitObjectTransaction, facadeErrorText } from "./gestures.ts";
import { bounceTargetIds, movedPosition, restingHeight } from "./object-gestures.ts";
import { sceneSolids } from "./physics/scene-solids.ts";
import { vibrateExplore } from "./ui/explore-pad.ts";
import { mountChrome } from "./ui/chrome.ts";
import { createJellyApp, captureRecordedCommand, RecordingTimeline, PARAMETERS, type AppCommand, type CommandResult, type EngineMode, type JellyRuntimeAdapter, type SceneDocument, type TransactionId } from "./app/index.ts";
import { glassMode } from "./services/glass-mode.ts";
import { AdaptiveQualityController, resolvedQuality } from "./services/quality.ts";
import { DiagnosticsCollector, diagnosticsEnabled, measureCPU, type FrameMeasurement, type StageDurations } from "./diagnostics/metrics.ts";
import type { BenchmarkGpuSampleListener } from "./services/comparison.ts";
import { GestureRecorder, ReplayClock, type RecordedClip, type RecordedIntent } from "./services/recording.ts";
import { seedLaboratory } from "./lab/seed.ts";
import { createComparisonClip } from "./services/app-scenarios.ts";
import { verifyGpuField } from "./diagnostics/gpu-checks.ts";
import { CAMERA } from "./constants.ts";
import { bodyHalfHeight } from "./sdf/field.ts";
import type { Bounds } from "./sdf/bricks.ts";
import { GamepadInput } from "./services/gamepad.ts";
import { furnitureOf, sameFurniture } from "#sim/furniture.ts";
import { MascotFaces } from "./graphics/mascot.ts";
import { MascotBubbles } from "./graphics/bubbles.ts";
import { FreeBubbles } from "./graphics/free-bubbles.ts";
import { InclusionField } from "./graphics/inclusions.ts";
import { EatenLetters } from "./graphics/eaten-letters.ts";
import { presentMascotGraphics } from "./mascot-present.ts";
import { breathingSamples } from "./graphics/mascot-breath.ts";
import { groundLight } from "./graphics/ground-light.ts";
import { PropMeshes } from "./graphics/props.ts";
import { createRuntimeReplay, nextAnimationFrame } from "./runtime/replay.ts";
import { runMobileMeasurements } from "./runtime/mobile-measurements.ts";
import { createCanvasDiagnostics, canvasEnvironment, beginDiagnosticGpuFrame } from "./runtime/canvas-diagnostics.ts";
import { createExplorerSession } from "./runtime/explorer-session.ts";
import { exploreMascotId } from "./explore-session.ts";
import { createCompanionSession } from "./runtime/companion-session.ts";
import { createChimeraSync } from "./runtime/chimera-sync.ts";
import { surfaceTouch, type SurfaceTouch } from "./gel-touch.ts";
import { JellyVoice, jellyCue, soundEnabled, type JellyCueKind } from "./jelly-sound.ts";
import { MoodTracker, type Bath } from "./graphics/mascot-mood.ts";
import { CompanionMemory, companionEnabled, isEvening, type Welcome } from "./services/companion-memory.ts";
import type { FaceCues } from "./graphics/expression.ts";
import { SceneReader, readingLean } from "./services/scene-reading.ts";

const BASE_COMMANDS=["setEngine","setLabProfile","setColor","applyRecipe","setLight","setFloor","setCamera","setQuality","setPaused","frameAll","reset","loadScene","exportImage","compare","cancelOperation","startRecording","stopRecording","playRecording","stopPlayback","rewindRecording","exportAnimation"] as const;
const HYBRID_COMMANDS=[...BASE_COMMANDS,"setWaveMachine","addText","applyText","addBlob","setMascotShape","deleteSelection","swallowLetter","duplicateSelection","setParameter","setFusionMode","moveObjects","syncGrafts","alignSelection","recenter"] as const;
const success=(data?:unknown):CommandResult=>({ok:true,data});
const fail=(message:string):CommandResult=>({ok:false,code:"recoverable-error",message});

type Checkpoint={engine:EngineCheckpoint;paused:boolean;time:number;moods:ReturnType<MoodTracker["snapshot"]>};
/** `game` (apps/game) plays the village without the editor's tools; `studio` is the full editor. */
export type StartOptions={profile?:"studio"|"game"};
export async function startGame(viewport:HTMLElement,chromeRoot:HTMLElement,onStage:(message:string)=>void,onFatal:(error:Error,document?:SceneDocument)=>void,initialDocument:SceneDocument=createVillageDocument(),options:StartOptions={}):Promise<()=>void>{
  // The save opens (IndexedDB) while the renderer starts; the village reads it below.
  const villageOpening=openVillageStore();
  const game=options.profile==="game";
  let running=true,disposed=false,paused=false,simTime=0,manual=false,hidden=document.hidden;
  let villageQualityWarmUntil=0;
  let simulationError:string|null=null;
  let fatalHandler=(error:Error)=>onFatal(error);
  onStage("Préparation des textures du décor…");
  const floorTextures=deferredFloorTextures(FLOOR_TEXTURE_URLS);
  onStage("Installation du salon…");
  const salon=new DeferredSalon(salonUrl);
  const ensureDecor=async(floor:SceneDocument["floor"])=>{
    if(hasSalon(floor)||hasBasin(floor)||floor==="wood")await floorTextures.ensure("parquet");
    else if(floor==="plain")await floorTextures.ensure("travertine");
    if(hasSalon(floor))await salon.ensure();
  };
  onStage("Initialisation WebGPU…");
  const rendererHandle=await createRenderer(viewport,error=>fatalHandler(error)).catch(error=>{salon.dispose();floorTextures.dispose();throw error;});
  const {renderer,camera}=rendererHandle;
  const scene=new THREE.Scene(),env=createEnvironment(renderer,scene),caustics=new CausticField(),table=createTable(caustics,floorTextures),lighting=new SceneLighting(scene,caustics);
  const contactShadows=new SalonContactShadows();
  const basin=new Basin(caustics);
  const candy=new CandyLand(candyUrl,()=>lighting.invalidateShadow(),{day:candyLightmapUrl,night:candyNightLightmapUrl});
  const town=new TownLand(townUrl,{lightmap:townLightmapUrl,nightLightmap:townNightLightmapUrl,details:townDetailsUrl,probes:()=>import("./assets/town-probes.json").then(m=>m.default)},()=>{lighting.invalidateShadow();villageQualityWarmUntil=performance.now()+3000;});
  const keyLight=new THREE.Vector3();
  const villagePickups=new VillagePickups();scene.add(villagePickups.group);
  const pralineLeaves=new PralineLeaves();scene.add(pralineLeaves.group);
  const frostWalk=new FrostWalk();scene.add(frostWalk.group);
  const villageActivities=new VillageActivities();scene.add(villageActivities.group);
  const villageEvents=new VillageEvents();scene.add(villageEvents.group);const villageAmbience=new VillageAmbience();
  scene.add(table.mesh,salon.group,contactShadows.mesh,basin.group,candy.group,town.group);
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
  /** Margin around the view, in metres, so shadows and reflections near the edge keep their resident. */
  const VIEW_MARGIN=.15,viewFrustum=new THREE.Frustum(),viewMatrix=new THREE.Matrix4(),viewBox=new THREE.Box3();
  let cueTime=0,cueDt=0,lastMemorySave=-5;
  let evening=isEvening(new Date());
  let videoCapturing=false;
  const liveCompanion=()=>!operation&&!playing&&!recording&&!videoCapturing;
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
    return surfaceTouch({bodies,hover,press:held?{bodyId:held.id,x:held.x,y:held.y,z:held.z}:null,right,up,reduced:reducedQuery.matches,imprint:true,stroke});
  };
  let liveDocument:Readonly<SceneDocument>=initialDocument;
  const village = await villageOpening; void village.flush();
  // Plan 019, phase 2: the island's furniture lives in the save. A save from before adopts the draft's furniture once.
  if(initialDocument.floor==="town"&&initialDocument.objects.some(o=>o.villager)){
    const world=village.snapshot.world;
    if(world)initialDocument=withFurniture(initialDocument,world.furniture);
    else village.change(s=>{s.world={version:1,furniture:furnitureOf(initialDocument.objects)};});
    liveDocument=initialDocument;
  }
  let villageSnapshot=village.snapshot;const stopVillageSnapshot=village.subscribe(()=>{villageSnapshot=village.snapshot;});
  let villageUi: ReturnType<typeof mountVillage> | null = null;
  let pickupStamp="",pickupCache:Pickup[]=[],loosePickups:Pickup[]=[],dropSequence=0,pickupDay="",cottonStamp="",cottonCache:Pickup[]=[],pickupProps="";
  let pickupDocument:Readonly<SceneDocument>|null=null;
  let conversationId:string|null=null;
  let recentlyFound:string|undefined;
  const herbariumPlacement=new HerbariumPlacementClient();
  let herbariumDocument:Readonly<SceneDocument>|null=null;
  const herbariumGround=()=>{
    if(!pralineWalkAvailable(villageSnapshot))return [];
    if(herbariumDocument!==liveDocument){herbariumDocument=liveDocument;herbariumPlacement.update(liveDocument);}
    return herbariumPlacement.leaves.filter((p):p is HerbariumLeaf=>isPralineLeafId(p.id));
  };
  const frostPlacement=new HerbariumPlacementClient(undefined,"frost");
  let frostDocument:Readonly<SceneDocument>|null=null;
  const frostGround=()=>{
    if(!frostWalkAvailable(villageSnapshot))return [];
    if(frostDocument!==liveDocument){frostDocument=liveDocument;frostPlacement.update(liveDocument);}
    return frostPlacement.leaves;
  };
  const openFrostWindow=(id:FrostSiteId)=>{
    const site=FROST_SITES.find(p=>p.id===id)!;
    village.change(s=>{observeFrost(s,id);});village.flush();
    villageUi?.show(site.name,`${site.detail}\nLe cristal reste sur sa fenêtre. Son dessin et la date sont conservés dans le carnet.`,[
      {label:"Comparer dans le carnet",testid:"frost-open-notebook",run:()=>villageUi?.notebook("frost")},
      {label:"Continuer la promenade",run:()=>{villageUi?.close();}},
    ],undefined,site.pattern);ui?.announce(`${site.name}. ${site.detail}`);
  };
  const openFrostRitual=(message="")=>{
    const f=villageSnapshot.frost;
    villageUi?.show("La pause du givre",`${message||"La même étoile brille sur les deux fenêtres. Tu as trouvé le chemin de notre pause d'hiver."}\n${f.ritual?`Ta première pause date du ${f.ritual.day}. Tu peux reprendre un cacao ou allumer la lanterne, sans nouvelle récompense.`:"Choisis un cacao chaud ou allume la petite lanterne. Cette pause est offerte, sans place nécessaire dans les poches."}`,[
      ...([{kind:"cocoa",label:"Boire un cacao chaud"},{kind:"light",label:"Allumer la petite lanterne"}] as const).map(r=>({label:r.label,testid:`frost-ritual-${r.kind}`,run:()=>{village.change(s=>{frostRitual(s,r.kind as FrostRitual);});village.flush();openFrostRitual(r.kind==="cocoa"?"Tu réchauffes tes mains autour du cacao. Une petite lanterne garde l'étoile de cette promenade.":"La lanterne s'allume doucement. Son étoile de sucre ressemble aux deux fenêtres.");}})),
      ...(f.ritual&&!f.souvenir?[{label:"Recevoir la lanterne givrée",item:"frostlantern",testid:"frost-receive-gift",run:()=>{try{village.change(s=>{receiveFrostGift(s);});village.flush();openFrostRitual(villageSnapshot.pending.some(p=>p.item==="frostlantern")?"Ta lanterne givrée t'attend au courrier. Libère une case dans tes poches pour la récupérer.":"La lanterne givrée est dans tes poches. Tu peux l'installer et l'exposer.");}catch(e){openFrostRitual(e instanceof Error?e.message:"La lanterne reste disponible ici.");}}}]:[]),
      {label:"Ouvrir la page de cristaux",run:()=>villageUi?.notebook("frost")},
      {label:"Continuer la promenade",run:()=>{villageUi?.close();}},
    ]);
  };
  const frostTarget=()=>{
    if(!inVillage()||!liveCompanion()||paused||fishing||input.mode!=="explore"||villageUi?.isOpen()||!frostWalkAvailable(villageSnapshot))return null;
    const player=explorer.mascotBody();if(!player)return null;
    const point=frostGround().filter(p=>Math.hypot(player.px-p.x,player.pz-p.z)<.09).sort((a,b)=>Math.hypot(player.px-a.x,player.pz-a.z)-Math.hypot(player.px-b.x,player.pz-b.z))[0];
    const ritual=!!villageSnapshot.frost.matched&&Math.hypot(player.px-HERBARIUM_TEA.x,player.pz-HERBARIUM_TEA.z)<.14;
    const candidate=ritual?{...HERBARIUM_TEA,ritual:true,verb:"Se réchauffer",label:"La pause du givre · salon de thé",run:()=>openFrostRitual()}:point&&isFrostSite(point.id)?{...point,ritual:false,verb:"Observer le givre",label:`Observer · ${FROST_SITES.find(s=>s.id===point.id)!.name}`,run:()=>openFrostWindow(point.id as FrostSiteId)}:null;
    if(!candidate)return null;
    const resident=residentTarget(),mailbox=mailboxTarget(),business=businessTarget(),activity=activityTarget();
    const prior=resident?{x:resident.body!.px,z:resident.body!.pz}:mailbox?{x:mailbox.position[0],z:mailbox.position[2]}:business??activity;
    if(prior&&Math.hypot(player.px-prior.x,player.pz-prior.z)+.003<Math.hypot(player.px-candidate.x,player.pz-candidate.z))return null;
    if(ritual&&activity?.verb==="Pêcher")return null;return candidate;
  };
  const openHerbariumLeaf=(id:PralineLeafId,message="")=>{
    if(!liveCompanion()||!inVillage()||!pralineWalkAvailable(villageSnapshot))return;
    const leaf=PRALINE_LEAVES.find(l=>l.id===id)!;
    if(!villageSnapshot.herbarium.observations[id]){village.change(s=>{observeLeaf(s,id);});village.flush();ui?.announce(`${leaf.name} observée. Une nervure est ajoutée au carnet.`);}
    villageUi?.show(leaf.name,`${leaf.detail}\n${leafComment(villageSnapshot.day,id)}\n${message||"Cette observation reste dans ton carnet, même si tu laisses la feuille ici."}`,[
      {label:villageSnapshot.herbarium.gathered.includes(id)?"Spécimen déjà ramassé":"Ramasser ce spécimen (facultatif)",testid:"herbarium-gather",disabled:villageSnapshot.herbarium.gathered.includes(id),run:()=>{let ok=false;village.change(s=>{ok=gatherLeaf(s,id);});village.flush();const line=ok?"La feuille de biscuit est dans tes poches.":"Tes poches sont pleines. L'observation est déjà conservée dans le carnet.";ui?.announce(line);openHerbariumLeaf(id,line);}},
      {label:"Comparer dans le carnet",testid:"herbarium-open-notebook",run:()=>villageUi?.notebook()},
      {label:"Continuer la promenade",run:()=>{villageUi?.close();}},
    ],id);
  };
  const openHerbariumTea=(message="")=>{
    if(!liveCompanion()||!inVillage()||!pralineWalkAvailable(villageSnapshot))return;
    const h=villageSnapshot.herbarium,complete=herbariumComplete(h);
    const text=complete?`${message||"Les nervures réunies dessinent la tasse de notre enseigne. Bienvenue pour un goûter de découverte !"}\n${h.tea?`Ton premier goûter, le ${h.tea.day}, était au ${h.tea.flavor==="cocoa"?"cacao":"parfum de noisette"}.`:"Choisis ton parfum. Le goûter est offert, et ne prend aucune place dans tes poches."}${h.souvenir?"\nTon cachet de feuille garde le souvenir de cette promenade.":""}`:
      `Le salon de thé sent le praliné. Trois feuilles de biscuit cachent notre signe.\n${herbariumHint(villageSnapshot)}`;
    const flavors=complete?([{id:"hazelnut",name:"à la noisette"},{id:"cocoa",name:"au cacao"}] as const).map(f=>({label:`${h.tea?"Reprendre":"Prendre"} un goûter ${f.name}`,testid:`herbarium-tea-${f.id}`,run:()=>{
      village.change(s=>{serveHerbariumTea(s,f.id as TeaFlavor);});village.flush();const line=`Tu savoures un goûter ${f.name}. Une petite pause après les découvertes.`;ui?.announce(line);openHerbariumTea(line);
    }})):[];
    villageUi?.show("Le goûter de praliné",text,[...flavors,
      ...(h.tea&&!h.souvenir?[{label:"Recevoir le cachet de feuille",testid:"herbarium-receive-gift",item:"leafstamp",run:()=>{
        try{village.change(s=>{receiveHerbariumGift(s);});village.flush();const line=villageSnapshot.pending.some(p=>p.item==="leafstamp")?"Ton cachet de feuille t'attend dans le courrier. Libère une case pour le récupérer.":"Ton cachet de feuille est dans tes poches. Tu peux l'installer dans le village.";ui?.announce(line);openHerbariumTea(line);}catch(error){openHerbariumTea(error instanceof Error?error.message:"Le cadeau reste disponible ici.");}
      }}]:[]),
      {label:"Ouvrir le carnet",run:()=>villageUi?.notebook()},
      {label:"Continuer la promenade",run:()=>{villageUi?.close();}},
    ]);
  };
  const herbariumTarget=()=>{
    if(!inVillage()||!liveCompanion()||paused||fishing||input.mode!=="explore"||villageUi?.isOpen()||!pralineWalkAvailable(villageSnapshot))return null;
    const player=explorer.mascotBody();if(!player)return null;
    const tea=Math.hypot(player.px-HERBARIUM_TEA.x,player.pz-HERBARIUM_TEA.z)<.14;
    const leaf=herbariumGround().filter(p=>Math.hypot(player.px-p.x,player.pz-p.z)<.09).sort((a,b)=>Math.hypot(player.px-a.x,player.pz-a.z)-Math.hypot(player.px-b.x,player.pz-b.z))[0];
    const candidate=tea&&herbariumComplete(villageSnapshot.herbarium)?{...HERBARIUM_TEA,verb:"Goûter",label:"Le goûter de praliné · salon de thé",run:()=>openHerbariumTea()}:
      leaf?{...leaf,verb:"Observer",label:`Observer · ${PRALINE_LEAVES.find(l=>l.id===leaf.id)!.name}`,run:()=>openHerbariumLeaf(leaf.id)}:null;
    if(!candidate)return null;
    const resident=residentTarget(),mailbox=mailboxTarget(),business=businessTarget(),activity=activityTarget();
    const prior=resident?{x:resident.body!.px,z:resident.body!.pz}:mailbox?{x:mailbox.position[0],z:mailbox.position[2]}:business??activity;
    // A nearby discovery must not cover a closer villager, tool or counter.
    if(prior&&Math.hypot(player.px-prior.x,player.pz-prior.z)+.003<Math.hypot(player.px-candidate.x,player.pz-candidate.z))return null;
    // The river is beside the tea room: facing water with a rod still means fishing.
    if(candidate.verb==="Goûter"&&activity?.verb==="Pêcher")return null;
    return candidate;
  };
  const walkTarget=()=>{
    const frost=frostTarget(),praline=herbariumTarget();
    if(frost?.ritual&&praline?.verb==="Goûter")return {...frost,verb:"Choisir une pause",label:"Les promenades du salon de thé",run:()=>villageUi?.show("Les promenades du salon","Deux promenades conduisent à ce salon. Choisis ta pause.",[
      {label:"Le goûter de praliné",testid:"walk-choose-praline",run:()=>openHerbariumTea()},
      {label:"La pause du givre",testid:"walk-choose-frost",run:()=>openFrostRitual()},
    ])};
    if(!frost)return praline;if(!praline)return frost;
    if(!frost.ritual&&praline.verb==="Observer"&&Math.hypot(frost.x-praline.x,frost.z-praline.z)<.02)return {...frost,verb:"Observer la façade",label:"Deux découvertes à observer",run:()=>villageUi?.show("Deux découvertes","Une feuille de biscuit et un cristal de fenêtre se trouvent près d'ici. Que veux-tu observer ?",[
      {label:"La feuille de praliné",testid:"walk-choose-praline",run:praline.run},{label:"Le cristal de givre",testid:"walk-choose-frost",run:frost.run},
    ])};
    const p=explorer.mascotBody()!;return Math.hypot(p.px-frost.x,p.pz-frost.z)<=Math.hypot(p.px-praline.x,p.pz-praline.z)?frost:praline;
  };
  let fishing:(Fishing&{x:number;y:number;z:number;fx:number;fz:number})|null=null,fishCue="";
  const activityTarget=()=>{
    if(!inVillage()||!liveCompanion()||paused||input.mode!=="explore"||villageUi?.isOpen())return null;
    const player=explorer.mascotBody();if(!player)return null;const s=villageSnapshot,hour=villageHour(liveDocument.light.hour,s.realTime,true,new Date())??15;
    if(fishing)return {verb:fishingPhase(fishing,simTime,s.lessReflex)==="bite"?"Ferrer":"Pêcher",label:fishingPhase(fishing,simTime,s.lessReflex)==="bite"?"Plouf ! E pour ferrer":"Le bouchon attend…",x:fishing.x,z:fishing.z,run:()=>{let ok=false;village.change(s=>{ok=reelIn(s,fishing!,simTime);});ui?.announce(ok?`Prise réussie : ${itemName(fishing!.item)} !`:"La prise est repartie. Tu peux réessayer.");fishing=null;}};
    const tree=TOWN.trees.map((t,i)=>({i,x:t[0]*TOWN_SCALE,z:t[1]*TOWN_SCALE})).find(t=>!s.daily[`tree:${t.i}`]&&Math.hypot(player.px-t.x,player.pz-t.z)<.12);
    if(tree)return {verb:"Secouer",label:"Secouer l’arbre",...tree,run:()=>{let count=0;village.change(s=>{count=shakeTree(s,tree.i);});if(!reducedQuery.matches)town.shakeCanopy(tree.i,simTime);ui?.announce(`${count} boule${count>1?"s":""} de barbe à papa tombée${count>1?"s":""}.`);}};
    if(countItem(s,"net")){const fly=town.fireflies().find(f=>Math.hypot(f.x-player.px,f.z-player.pz)<.14);if(fly)return {verb:"Attraper",label:"Attraper une luciole",...fly,run:()=>{let ok=false;village.change(s=>{ok=catchFirefly(s,fly.id,hour);});ui?.announce(ok?"Luciole de sucre attrapée.":"Tes poches sont pleines.");}};}
    groundPickups();const treasure=pickupCache[hashVillage(s.day)%Math.max(1,pickupCache.length)];
    if(treasure&&countItem(s,"shovel")&&!s.daily.treasure&&Math.hypot(treasure.x-player.px,treasure.z-player.pz)<.08)return {verb:"Déterrer",label:"Déterrer le trésor",x:treasure.x,z:treasure.z,run:()=>{let ok=false;village.change(s=>{ok=digTreasure(s);});ui?.announce(ok?"Trésor praliné déterré.":"Tes poches sont pleines.");}};
    if(countItem(s,"rod")&&dryPoint(liveDocument,player.px,player.pz,.005))for(const water of sceneWaters(liveDocument)){if(water.kind!=="reach")continue;const x=Math.max(water.x0,Math.min(water.x1,player.px)),z=Math.max(water.z0,Math.min(water.z1,player.pz)),d=Math.hypot(x-player.px,z-player.pz);if(d>.025&&d<.15&&(Math.sin(player.yaw)*(x-player.px)+Math.cos(player.yaw)*(z-player.pz))>d*.25)return {verb:"Pêcher",label:"Pêcher dans la rivière",x,z,run:()=>{const attempt=s.daily.fishing??0;fishing={...castLine(s.day,attempt,simTime),x,y:water.level+.004,z,fx:water.fx/Math.max(.001,Math.hypot(water.fx,water.fz)),fz:water.fz/Math.max(.001,Math.hypot(water.fx,water.fz))};village.change(s=>{s.daily.fishing=attempt+1;});ui?.announce("Attends le plouf pour ferrer.");}};}
    return null;
  };
  const furnishingLedger=new FurnishingLedger(initialDocument);
  let furnishing:{id:DecorItemId;x:number;z:number}|null=null;
  const stopFurnishing=()=>{furnishing=null;props.preview(null);input.controls.enabled=true;ensureExplore();};
  const finishExplore=async()=>{if(input.mode==="explore"){explorer.leave();ui?.setToolMode("move");input.setMode("move");}for(let n=0;n<60;n++){await app.whenIdle();if(!app.getState().presentation.transaction)return;await new Promise<void>(r=>requestAnimationFrame(()=>r()));}throw Error("Termine le geste avant d’aménager.");};
  /** The game always plays as the player mascot: whatever leaves Incarner (furnishing, the pad, Escape) hands it back once idle. */
  /** The game's camera, tilted like Animal Crossing's and looking north; zoom only, the view never swings round. */
  const frameGameCamera=()=>{
    const controls=input.controls,target=controls.target,pitch=THREE.MathUtils.degToRad(45),distance=1;
    camera.position.set(target.x,target.y+Math.sin(pitch)*distance,target.z+Math.cos(pitch)*distance);
    controls.enableRotate=false;controls.minDistance=.6;controls.maxDistance=1.6;controls.update();
  };
  const ensureExplore=()=>{
    if(!game)return;
    void (async()=>{
      for(let n=0;n<60&&app.getState().presentation.transaction;n++){await app.whenIdle();await new Promise<void>(r=>setTimeout(r,16));}
      const player=liveDocument.objects.find(o=>o.mascot&&!o.villager);
      if(disposed||!player||furnishing||input.mode==="explore"||!liveCompanion()||app.getState().presentation.transaction)return;
      if(!app.getState().presentation.selection.includes(player.id))await app.dispatch({type:"select",ids:[player.id]});
      if(paused&&!simulationError)unpauseSim();
      explorer.changeMode("explore");ui?.setToolMode("explore");frameGameCamera();
    })().catch(error=>ui?.setProgress(facadeErrorText(error)));
  };
  const paintFurnishing=()=>{
    if(!furnishing)return;const p=placement(liveDocument,furnishing.id,furnishing.x,furnishing.z);props.preview(furnishing.id,p.position,!p.reason);
    const shift=(x:number,z:number)=>{if(furnishing){furnishing.x+=x*PLACEMENT_STEP;furnishing.z+=z*PLACEMENT_STEP;paintFurnishing();}};
    villageUi?.show("Aménager",`${itemName(decorBase(furnishing.id))} · quart de tour ${decorTurn(furnishing.id)+1}\n${p.reason??"Cet endroit est libre."}\nFlèches : grille de 5 cm · R : tourner · Entrée : poser · Échap : annuler`,[{label:"Vers le fond",run:()=>shift(0,-1)},{label:"Vers la gauche",run:()=>shift(-1,0)},{label:"Vers la droite",run:()=>shift(1,0)},{label:"Vers le devant",run:()=>shift(0,1)},{label:"Tourner",run:()=>{if(furnishing){furnishing.id=decorId(decorBase(furnishing.id),decorTurn(furnishing.id)+1);paintFurnishing();}}},{label:"Poser ici",disabled:!!p.reason,run:poseFurnishing},{label:"Annuler la pose",run:()=>{stopFurnishing();villageUi?.close();}}]);
  };
  const poseFurnishing=async()=>{
    if(!furnishing)return;const current=furnishing,p=placement(liveDocument,current.id,current.x,current.z);if(p.reason){ui?.announce(p.reason);return;}
    const result=await app.dispatch({type:"addBlob",decorItem:current.id,position:p.position});
    if(result.ok){stopFurnishing();villageUi?.close();ui?.announce(`Objet installé : ${itemName(decorBase(current.id))}. Tu peux annuler la pose.`);}else ui?.announce(result.message);
  };
  const startFurnishing=async(id:DecorBaseId)=>{
    if(!liveCompanion()||!inVillage()||!countItem(villageSnapshot,id))return;const player=explorer.mascotBody();villageUi?.close();await finishExplore();
    let best={x:player?.px??0,z:(player?.pz??0)+.12};
    // Search in stable distance order around the player's proposed position, anywhere on the island.
    const candidates=[],cx=Math.round(best.x/PLACEMENT_STEP),cz=Math.round(best.z/PLACEMENT_STEP);
    for(let i=-8;i<=8;i++)for(let j=-8;j<=8;j++){const x=(cx+i)*PLACEMENT_STEP,z=(cz+j)*PLACEMENT_STEP;if(!placement(liveDocument,id,x,z).reason)candidates.push({x,z,d:Math.hypot(x-best.x,z-best.z)});}
    candidates.sort((a,b)=>a.d-b.d);best=candidates[0]??best;furnishing={id,...best};input.controls.enabled=false;paintFurnishing();
  };
  const rangeFurnishing=async(id:string)=>{villageUi?.close();await finishExplore();await app.dispatch({type:"select",ids:[id]});const result=await app.dispatch({type:"deleteSelection"});ui?.announce(result.ok?"Objet rangé. Si les poches sont pleines, il attend dans le courrier.":result.message);ensureExplore();};
  const openWorkshop=()=>{
    const s=villageSnapshot;villageUi?.show("Atelier de la halle","Choisis une recette connue. Les ingrédients manquants restent indiqués.",s.recipes.filter(id=>RECIPES[id]).map(id=>({label:`Fabriquer · ${itemName(id)} — ${Object.entries(RECIPES[id]!).map(([item,n])=>`${itemName(item)} ${countItem(s,item)}/${n}`).join(", ")}`,disabled:Object.entries(RECIPES[id]!).some(([item,n])=>countItem(s,item)<n),run:()=>{let ok=false;village.change(s=>{ok=craft(s,id);});ui?.announce(ok?`Fabrication terminée : ${itemName(id)}.`:"Libère une case dans tes poches avant de fabriquer.");openWorkshop();}})));
  };
  const openCounter=()=>{
    const s=villageSnapshot;
    villageUi?.show("Comptoir de la pâtisserie",`Aujourd’hui : ${itemName(itemOfDay(s.day))}, +20 %. Choisis une pile à vendre.`,s.pockets.map((p,i)=>({p,i})).filter(({p})=>sellPrice(s.day,p.item)>0).map(({p,i})=>({label:`${itemName(p.item)} × ${p.quantity} · ${sellPrice(s.day,p.item)*p.quantity} pépites`,run:()=>villageUi?.show("Vendre cette pile ?",`${p.quantity} ${itemName(p.item).toLocaleLowerCase("fr")} contre ${sellPrice(s.day,p.item)*p.quantity} pépites.`,[{label:"Confirmer la vente",run:()=>{let earned=0;village.change(s=>{if(s.pockets[i]?.item===p.item&&s.pockets[i]?.quantity===p.quantity)earned=sell(s,i);});ui?.announce(`${earned} pépites reçues.`);openCounter();}},{label:"Garder mes trouvailles",run:openCounter}])})));
  };
  const openShop=()=>{
    const s=villageSnapshot;
    const purchase=(id:string)=>{let accepted=false;village.change(s=>{accepted=buy(s,id);});ui?.announce(accepted?"Ton achat est dans tes poches.":"Il manque des pépites ou une place dans tes poches.");openShop();};
    villageUi?.show("Boutique de la boulangerie",`Tu as ${s.nuggets} pépites. Le choix change chaque matin à 5 h.`,shopStock(s.day).map(p=>({item:p.id.replace("recipe-",""),label:`${p.recipe?"Recette · "+itemName(p.id.replace("recipe-","")):itemName(p.id)} · ${p.price} pépites`,disabled:s.nuggets<p.price||!!s.daily[`bought:${p.id}`]||!!p.recipe&&s.recipes.includes(p.id.replace("recipe-","")),run:()=>{if(p.price>500)villageUi?.show("Confirmer cet achat ?",`${itemName(p.id)} coûte ${p.price} pépites.`,[{label:"Acheter",run:()=>purchase(p.id)},{label:"Revenir à la boutique",run:openShop}]);else purchase(p.id);}})));
  };
  const businessTarget=()=>{
    if(!inVillage()||!liveCompanion()||paused||input.mode!=="explore"||villageUi?.isOpen())return null;
    const player=explorer.mascotBody();if(!player)return null;
    return [{id:"patisserie",verb:"Vendre",run:openCounter},{id:"bakery",verb:"Acheter",run:openShop},{id:"hall",verb:"Fabriquer",run:openWorkshop}].map(b=>{const building=TOWN.buildings.find(t=>t.id===b.id)!;return {...b,x:(building.x+building.w*.3)*TOWN_SCALE,z:(building.z+building.d/2+.04)*TOWN_SCALE};}).find(b=>Math.hypot(b.x-player.px,b.z-player.pz)<.17)??null;
  };
  const residentTarget=()=>{
    if(!inVillage()||!liveCompanion()||paused||input.mode!=="explore"||villageUi?.isOpen())return null;
    const player=explorer.mascotBody();if(!player)return null;
    return liveDocument.objects.filter(o=>o.villager&&host.physicalId(o.id)!==player.id).map(o=>({object:o,body:host.hybrid?.world.bodies.find(b=>b.id===host.physicalId(o.id))})).filter(p=>p.body&&Math.hypot(p.body.px-player.px,p.body.pz-player.pz)<=.14).sort((a,b)=>Math.hypot(a.body!.px-player.px,a.body!.pz-player.pz)-Math.hypot(b.body!.px-player.px,b.body!.pz-player.pz))[0]??null;
  };
  const speak=(id:VillagerId,text?:string)=>{
    const resident=VILLAGERS.find(v=>v.id===id)!;conversationId=liveDocument.objects.find(o=>o.villager===id)?.id??null;
    const physical=conversationId?host.physicalId(conversationId):null,body=host.hybrid?.world.bodies.find(b=>b.id===physical),player=explorer.mascotBody();
    if(body&&player){body.control={x:0,z:0,jump:false,running:false};body.yaw=Math.atan2(player.px-body.px,player.pz-body.pz);moods.stimulate(body.id,{type:"tickle"});}
    if(!text)village.change(s=>{text=nextLine(s,id,{hour:villageHour(liveDocument.light.hour,s.realTime,true,new Date())??15,recent:recentlyFound,event:eventLabel(s.day)||undefined,chimera:!!host.hybrid?.grafts().length,wet:player?!!host.hybrid?.world.wading(player):false});});
    const s=villageSnapshot,request=dailyRequests(s.day).find(r=>r.resident===id);
    const choices=[{label:"Discuter",run:()=>{village.change(s=>talk(s,id));speak(id);}}, {label:"Offrir…",run:()=>villageUi?.show(`Offrir à ${resident.name}`,"Choisis une trouvaille dans tes poches.",villageSnapshot.pockets.map(p=>({label:`${itemName(p.item)} · ${p.quantity}`,run:()=>{let result={ok:false,request:false};village.change(s=>{result=offer(s,id,p.item);});const line=result.ok?result.request?"Merci, tu as tout trouvé ! Voici des pépites et une recette.":"Merci pour cette petite attention !":"Il en manque encore un peu pour ma demande.";ui?.announce(line);speak(id,line);}})))}];
    if(request&&!s.requests[id])choices.push({label:`Accepter : ${request.quantity} ${itemName(request.item).toLocaleLowerCase("fr")}`,run:()=>{village.change(s=>{acceptRequest(s,id);});speak(id,"Prends ton temps. Je serai dans le village.");}});
    if(id==="dragee"&&pralineWalkAvailable(s))choices.push({label:"Un indice pour l'herbier",run:()=>speak(id,herbariumHint(villageSnapshot))});
    if(id==="caramel"&&frostWalkAvailable(s))choices.push({label:"Un indice pour le givre",run:()=>speak(id,frostHint(villageSnapshot))});
    choices.push({label:"Au revoir",run:()=>{villageUi?.close();}});
    const progress=request&&s.requests[id]===1?`\nDemande : ${countItem(s,request.item)} / ${request.quantity} ${itemName(request.item).toLocaleLowerCase("fr")}.`:"";
    villageUi?.show(`${resident.name} · ${"♥".repeat(s.friendship[id])}${"♡".repeat(5-s.friendship[id])}`,text!+progress,choices);ui?.announce(`${resident.name} : ${text}`);
  };
  const readVillageMail=()=>{
    village.change(s=>{dailyMail(s);s.mail.forEach(m=>{m.read=true;});});
    villageUi?.show("Courrier du village",villageSnapshot.mail.map(m=>`${m.day}\n${m.text}`).join("\n\n"),[...villageSnapshot.pending.map((p,i)=>({label:`Récupérer ${itemName(p.item)} × ${p.quantity}`,run:()=>{let ok=false;village.change(s=>{ok=claimReward(s,i);});ui?.announce(ok?"Ton cadeau est dans tes poches.":"Libère une case dans tes poches pour ce cadeau.");readVillageMail();}})),{label:"Fermer la lettre",run:()=>{villageUi?.close();}}]);
  };
  const mailboxTarget=()=>{
    if(!inVillage()||!liveCompanion()||paused||input.mode!=="explore"||villageUi?.isOpen())return null;
    const player=explorer.mascotBody(),box=liveDocument.objects.find(o=>o.id==="village-mailbox");
    return player&&box&&Math.hypot(player.px-box.position[0],player.pz-box.position[2])<.13?box:null;
  };
  const inVillage=()=>liveDocument.floor==="town"&&liveDocument.objects.some(o=>o.villager);
  const groundPickups=():Pickup[]=>{
    if(pickupDocument!==liveDocument){pickupDocument=liveDocument;pickupProps=JSON.stringify(liveDocument.objects.filter(o=>o.prop));}
    const s=villageSnapshot,stamp=s.day+pickupProps;
    if(stamp!==pickupStamp){pickupStamp=stamp;pickupCache=dailyPickups(s.day,liveDocument);if(pickupDay!==s.day){pickupDay=s.day;loosePickups=[];}}
    const cottonKey=stamp+TOWN.trees.map((_,i)=>s.daily[`tree:${i}`]??0).join();if(cottonKey!==cottonStamp){cottonStamp=cottonKey;cottonCache=fallenCotton(s.day,liveDocument,s.daily);}
    return [...pickupCache,...cottonCache,...loosePickups].filter(p=>!s.collected.includes(p.id));
  };
  const pickupTarget=():Pickup|null=>{
    if(!inVillage()||!liveCompanion()||paused||input.mode!=="explore"||villageUi?.isOpen())return null;
    const body=explorer.mascotBody();if(!body)return null;
    return groundPickups().filter(p=>Math.hypot(p.x-body.px,p.z-body.pz)<=.06).sort((a,b)=>Math.hypot(a.x-body.px,a.z-body.pz)-Math.hypot(b.x-body.px,b.z-body.pz))[0]??null;
  };
  const villageAction=()=>{
    const target=pickupTarget();if(!target){const herb=walkTarget();if(herb){herb.run();return;}const resident=residentTarget();if(resident)speak(resident.object.villager!);else if(mailboxTarget())readVillageMail();else {const business=businessTarget();if(business)business.run();else activityTarget()?.run();}return;}
    let accepted=false;village.change(s=>{accepted=collect(s,target);});
    const body=explorer.mascotBody();
    if(accepted){recentlyFound=itemName(target.item).toLocaleLowerCase("fr");ui?.announce(`Objet ramassé : ${itemName(target.item)} (${countItem(villageSnapshot,target.item)}).`);if(body)ring(body.id,"tap");}
    else{ui?.announce("Tes poches sont pleines.");if(body)ring(body.id,"purr");}
  };
  const dropVillageItem=(item:string)=>{
    if(!inVillage()||!liveCompanion()||!ITEMS.some(i=>i.id===item))return;
    const body=explorer.mascotBody();if(!body||!dryPoint(liveDocument,body.px,body.pz)){ui?.announce("Reviens sur la terre ferme pour poser ta trouvaille.");return;}
    const next=takeItem(villageSnapshot.pockets,item);if(!next)return;
    village.change(s=>{s.pockets=next;});loosePickups.push({id:`drop-${++dropSequence}`,item:item as ItemId,x:body.px,z:body.pz});
    ui?.announce(`Au sol : ${itemName(item)}.`);
  };
  let projectedDocument:Readonly<SceneDocument>|null=null,villageSuspended=false;
  let villageDriver:VillageDriver|null=null,navStamp="",navDocument:Readonly<SceneDocument>|null=null;
  const lastVillageWalk=new Map<number,number>();
  const villageProjection = (doc: Readonly<SceneDocument>): Readonly<SceneDocument> => {
    if(doc.floor!=="town"||!doc.objects.some(o=>o.villager))return doc;
    // The population follows the chosen quality only: Auto adapting to a load spike must not make residents vanish mid-walk.
    const s=villageSnapshot,eco=doc.quality==="eco";
    const hour=villageHour(doc.light.hour,s.realTime,liveCompanion(),new Date())??15;
    const wanted=liveCompanion()&&!villageSuspended?outsideResidents(s.day,hour,eco):[];
    const controlled=input.mode==="explore"?explorer.objectId():null;
    const residents=doc.objects.filter(o=>o.villager),first=residents.find(o=>o.id===controlled);
    const admitted=new Set([...(first?[first]:[]),...residents.filter(o=>o.id!==controlled&&wanted.includes(o.villager!))].slice(0,residentBudget(eco)).map(o=>o.id));
    return {...doc,objects:doc.objects.filter(o=>!o.villager||admitted.has(o.id))};
  };
  const syncVillagePresence=()=>{
    if(!host.hybrid||!inVillage()||!liveCompanion())return;
    const next=villageProjection(liveDocument),actual=host.hybrid.world.bodies.map(b=>host.objectId(b.id)).sort().join(),wanted=next.objects.filter(o=>!o.prop).map(o=>o.id).sort().join();
    if(actual!==wanted){host.hybrid.applyDocument(next,projectedDocument??next);projectedDocument=next;}
  };
  const driveVillage=(seconds:number)=>{
    if(!host.hybrid||!inVillage())return;
    if(navDocument!==liveDocument){navDocument=liveDocument;const stamp=JSON.stringify(liveDocument.objects.filter(o=>o.prop||o.char!=="blob"));if(stamp!==navStamp){villageDriver=null;navStamp=stamp;}}
    const stamp=navStamp;
    if(!villageDriver||stamp!==navStamp){villageDriver=new VillageDriver(liveDocument);navStamp=stamp;}
    const bodyOf=(id:string)=>host.hybrid!.world.bodies.find(b=>host.objectId(b.id)===id)??null;
    const grafted=new Set(host.hybrid.grafts().flatMap(g=>[g.id,g.host]));
    if(conversationId)grafted.add(conversationId);
    villageDriver.step(liveDocument,bodyOf,seconds,simTime,villageSnapshot.day,liveCompanion()&&!villageUi?.isOpen(),input.mode==="explore"?explorer.mascotBody()?.id??null:null,input.grab?.bodyId??null,grafted);
    if(liveCompanion())for(const o of liveDocument.objects.filter(o=>o.villager)){
      const b=bodyOf(o.id);if(!b)continue;
      if(b.control&&Math.hypot(b.control.x,b.control.z)>.1&&simTime-(lastVillageWalk.get(b.id)??-10)>10){moods.stimulate(b.id,{type:"poke"});lastVillageWalk.set(b.id,simTime);}
      const player=explorer.mascotBody(),key=`hello:${o.villager}`;
      if(player&&player.id!==b.id&&Math.hypot(player.px-b.px,player.pz-b.pz)<.22&&!villageSnapshot.daily[key]){welcomes.set(b.id,{kind:welcomes.get(b.id)?.kind??"hello",start:cueTime});village.change(s=>{s.daily[key]=1;});}
    }
  };
  let realLightStamp = "";
  let operation:AbortController|null=null,recording:GestureRecorder<SceneDocument>|null=null,clip:RecordedClip<SceneDocument>|null=null;
  let recordingTimeline=new RecordingTimeline();
  let playing=false,framePending=false;
  let gesture:TransactionId|null=null,grabObject:string|null=null;
  let moveOrigin: [number, number, number] | null = null;
  let pauseBeforeMove = false;
  let moveLatest: AppCommand | null = null;
  let moveFlush: Promise<void> = Promise.resolve();
  const explorer=createExplorerSession({host,input,camera,canvas:renderer.domElement,
    app:()=>app,ui:()=>ui,document:()=>liveDocument,reduced:()=>reducedQuery.matches,
    recording:()=>!!recording,record:intent=>record(intent),
    entered:()=>{companion.entered();paused=false;simulationError=null;app.reportSimulation({paused:false,status:"running",error:null});}});
  const chimera=createChimeraSync({host:{get hybrid(){const h=host.hybrid;return h?{positions:()=>villageAuthoringPositions(liveDocument,h.positions(),explorer.objectId()??grabObject),grafts:()=>h.grafts()}:null;}},app:()=>app,live:liveCompanion,exploring:()=>input.mode==="explore",gesturing:()=>!!gesture,progress:text=>ui?.setProgress(text)});
  const companion=createCompanionSession({host,ui:()=>ui,document:()=>inVillage()&&liveCompanion()?{...liveDocument,light:{...liveDocument.light,hour:villageHour(liveDocument.light.hour,villageSnapshot.realTime,true,new Date())}}:liveDocument,live:liveCompanion,
    playing:()=>playing,operating:()=>!!operation,exploring:()=>input.mode==="explore",reduced:()=>reducedQuery.matches,
    mascotBody:explorer.mascotBody,transaction:()=>app.getState().presentation.transaction?.id??"",
    moods,ring,swallow,pokes,time:()=>simTime,recordChimera:kind=>{void chimera.record(kind);},vibrate:vibrateExplore});
  const onBodyEvent=companion.onBodyEvent;
  const exploreKeys=explorer.keys,gamepad=new GamepadInput();
  input.explore=exploreKeys;
  renderer.domElement.tabIndex = -1;
  const quality=new AdaptiveQualityController(initialDocument.quality);
  const reportEnvironment=()=>canvasEnvironment(renderer,liveDocument);
  let collector=new DiagnosticsCollector(reportEnvironment());
  const diagnosticUrl=diagnosticsEnabled();
  let wasCollectingDiagnostics=false;
  let measuredTimestamp=0;
  let benchmarkGpuListener:BenchmarkGpuSampleListener|null=null;
  let ui:ReturnType<typeof mountChrome>|null=null;
  let last=0,lastPublish=0,ignoreDt=true,loopOrigin=0;
  const applyPresentation=(doc:Readonly<SceneDocument>,previous?:Readonly<SceneDocument>):void=>{
    realLightStamp="";
    if(!previous||JSON.stringify(previous.light)!==JSON.stringify(doc.light)){
      lighting.apply(doc.light);env.setPresetEnvironment(SceneLighting.environmentLevel(doc.light));
      const day=daylight(doc.light.hour);env.setDaylight(day);town.setDaylight(day);candy.setDaylight(day);
    }
    if(!previous||previous.floor!==doc.floor){
      const room=hasSalon(doc.floor),water=hasBasin(doc.floor),village=hasTown(doc.floor),sweets=hasCandy(doc.floor)||village;
      table.setKind(sweets?"plain":doc.floor);salon.setActive(room);salon.group.position.z=salonShiftZ(doc.floor);env.setSalon(room);
      candy.setActive(hasCandy(doc.floor));town.setActive(village);table.mesh.visible=!sweets;
      basin.setActive(water);
      env.setBasin(water);rendererHandle.setBasinView(water);
      lighting.setExtent(village?TOWN_SCALE*1.25:1,doc.light); // before setCandy, which owns the decor's IBL level
      // The larger town: the view reaches past its fog, and the orbit may back off to see it whole.
      camera.far=village?16:8;camera.updateProjectionMatrix();input.controls.maxDistance=CAMERA.maxDistance*(village?TOWN_SCALE:1);
      env.setCandy(sweets,village?TOWN_SCALE:1); // after the basin: its fog reset must not haze the diorama
      lighting.setShadowStrength(village?.9:sweets?.55:room?.28:.14,doc.light);
      lighting.invalidateShadow();
      renderer.domElement.setAttribute("aria-label",`${village?"Mini-ville en sucre : une rivière rose, deux ponts, une fontaine et sa statue lumineuse.":sweets?"Rivière de bonbons : une eau rose coule sous un pont en réglisse.":water?`${room?"Salon avec bassin d’eau":"Bassin d’eau"} : les personnages flottent et créent des ondulations.`:`${room?"Salon":"Plateau"} de gelée.`} Glisse une forme pour l’attraper et la lancer, ou utilise les flèches pour jouer avec la mascotte.`);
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
  const prepare=async(doc:Readonly<SceneDocument>):Promise<void>=>{await ensureDecor(doc.floor);const projected=villageProjection(doc);await host.prepare(projected);projectedDocument=projected;simulationError=null;liveDocument=doc;simTime=0;pokes.clear();moods.clear();companion.resetWaterSound();moodTime=0;replay.reset();applyPresentation(doc);caustics.updateBounds(host.bounds());canvasDiagnostics.reset();};
  const beginGpuFrame=(timestamp:number):void=>{measuredTimestamp=timestamp;beginDiagnosticGpuFrame(host,measuredTimestamp,collector,benchmarkGpuListener);};
  const render=(cpu:StageDurations={}):void=>{
    const reduced=reducedQuery.matches;
    const inVillage=liveDocument.floor==="town"&&liveDocument.objects.some(o=>o.villager);
    if (inVillage&&liveCompanion()) village.rollover();
    if(inVillage&&liveCompanion()&&!villageSnapshot.mail.some(m=>m.day===villageSnapshot.day))village.change(dailyMail);
    villageUi?.render(liveDocument,liveCompanion());

    const hour=villageHour(liveDocument.light.hour,inVillage&&villageSnapshot.realTime,liveCompanion(),new Date());
    const lightStamp=JSON.stringify([liveDocument.light,hour]);
    if(lightStamp!==realLightStamp){realLightStamp=lightStamp;const light={...liveDocument.light,hour};lighting.apply(light);const day=daylight(hour);env.setDaylight(day);town.setDaylight(day);candy.setDaylight(day);}
    const villageState=villageSnapshot;
    const events=dayEvents(villageState.day),ecoVillage=resolvedQuality(liveDocument.quality,quality.getSettings())==="eco";
    town.setFestival(inVillage&&liveCompanion()&&events.festival);
    town.setSeason(villageSeason(villageState.day));renderer.domElement.dataset.season=town.currentSeason;
    villageEvents.group.visible=inVillage&&liveCompanion();
    villageEvents.update(villageState.day,simTime,ecoVillage,reduced,host.hybrid?.world.bodies.filter(b=>liveDocument.objects.some(o=>o.villager&&host.physicalId(o.id)===b.id)).map(b=>({x:b.px,y:b.py,z:b.pz}))??[]);
    villageAmbience.update(simTime,hour??15,villageState.ambience??(reduced?0:.05),inVillage&&liveCompanion()&&!paused&&!hidden,cue=>voice.play(cue));
    renderer.domElement.dataset.villageEvent=eventLabel(villageState.day);
    renderer.domElement.dataset.villageRain=String(inVillage&&liveCompanion()&&rainEnabled(villageState.day,ecoVillage,reduced));
    town.setCaughtFireflies(inVillage&&liveCompanion()?Object.keys(villageState.daily).filter(k=>k.startsWith("fly:")).map(k=>k.slice(4)):[]);
    if(fishing&&(!liveCompanion()||!inVillage||input.mode!=="explore"))fishing=null;
    const phase=fishing?fishingPhase(fishing,simTime,villageState.lessReflex):"";
    renderer.domElement.dataset.villageFishing=phase;
    if(phase!==fishCue){fishCue=phase;if(phase==="bite"){ui?.announce("Plouf ! Appuie sur E ou Action.");const body=explorer.mascotBody();if(body)ring(body.id,"purr");}if(phase==="escaped"){ui?.announce("La prise est repartie. Tu peux réessayer.");fishing=null;}}
    const treasureMarker=pickupCache[hashVillage(villageState.day)%Math.max(1,pickupCache.length)];
    villageActivities.group.visible=inVillage&&liveCompanion();
    villageActivities.update(fishing?{...fishing,bite:phase==="bite",age:simTime-fishing.start}:null,countItem(villageState,"shovel")&&!villageState.daily.treasure&&treasureMarker?{...treasureMarker,y:TOWN.base.top*TOWN_SCALE+.014}:null,simTime,reduced);
    renderer.domElement.dataset.villageFireflies=JSON.stringify(town.fireflies());
    renderer.domElement.dataset.villageHour=String(hour??"");
    villagePickups.group.visible=inVillage&&liveCompanion();
    const pickups=inVillage&&liveCompanion()?groundPickups():[];villagePickups.update(pickups,simTime,reduced);
    renderer.domElement.dataset.villagePickups=String(pickups.length);
    pralineLeaves.group.visible=inVillage&&liveCompanion();
    const leaves=inVillage&&liveCompanion()?herbariumGround():[];pralineLeaves.update(leaves,villageState.day);
    renderer.domElement.dataset.herbariumLeaves=JSON.stringify(leaves);
    renderer.domElement.dataset.herbariumPlacement=herbariumPlacement.status;
    const frostActive=inVillage&&liveCompanion()&&frostWalkAvailable(villageState),frostPoints=frostActive?frostGround():[];
    frostWalk.update(frostActive,frostPoints,!!villageState.frost.ritual);town.setFrost(frostActive);
    renderer.domElement.dataset.frostSites=JSON.stringify(frostPoints);renderer.domElement.dataset.frostPlacement=frostPlacement.status;renderer.domElement.dataset.frostActive=String(frostActive);
    const residents=liveDocument.objects.filter(o=>o.villager&&host.physicalId(o.id)!==null);
    renderer.domElement.dataset.villageOutside=String(residents.length);
    renderer.domElement.dataset.simulatedBodies=String(host.hybrid?.world.bodies.length??0);
    renderer.domElement.dataset.villagers=JSON.stringify(residents.map(o=>{const b=host.hybrid!.world.bodies.find(b=>b.id===host.physicalId(o.id))!;return {id:o.villager,x:b.px,y:b.py,z:b.pz};}));
    const target=pickupTarget(),herb=target?null:walkTarget(),resident=target||herb?null:residentTarget(),business=target||herb||resident?null:businessTarget(),activity=target||herb||resident||business?null:activityTarget();
    const aim=target?{x:target.x,y:TOWN.base.top*TOWN_SCALE+.05,z:target.z,label:`Ramasser · ${itemName(target.item)}`,verb:"Ramasser"}:herb?{...herb,y:TOWN.base.top*TOWN_SCALE+.05}:resident?{x:resident.body!.px,y:resident.body!.py+.07,z:resident.body!.pz,label:`Parler · ${VILLAGERS.find(v=>v.id===resident.object.villager)!.name}`,verb:"Parler"}:business?{x:business.x,y:TOWN.base.top*TOWN_SCALE+.08,z:business.z,label:business.verb,verb:business.verb}:activity?{x:activity.x,y:TOWN.base.top*TOWN_SCALE+.07,z:activity.z,label:activity.label,verb:activity.verb}:null;
    ui?.setVillageAction(inVillage?aim?.verb??(mailboxTarget()?"Lire":"Action"):null);
    const talking=conversationId&&!villageUi?.isNotebook()?host.hybrid?.world.bodies.find(b=>b.id===host.physicalId(conversationId!)):null;
    if(talking){const screen=new THREE.Vector3(talking.px,talking.py+.07,talking.pz).project(camera),box=renderer.domElement.getBoundingClientRect();villageUi?.anchor(box.left+(screen.x+1)*box.width/2,box.top+(1-screen.y)*box.height/2);}else villageUi?.anchor();
    if(aim){const screen=new THREE.Vector3(aim.x,aim.y,aim.z).project(camera),box=renderer.domElement.getBoundingClientRect();villageUi?.target(aim.label,box.left+(screen.x+1)*box.width/2,box.top+(1-screen.y)*box.height/2);}else villageUi?.target(null);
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
    // On the island the sun's shadow map follows what the camera looks at; elsewhere it stays on the decor.
    if(inVillage)lighting.follow(input.controls.target.x,input.controls.target.z);else lighting.follow(0,0);
    // In the village, residents beyond the camera's view (with a margin for shadows and reflections) are not skinned.
    let view:((bounds:Bounds)=>boolean)|undefined;
    if(inVillage){
      camera.updateMatrixWorld();viewMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);viewFrustum.setFromProjectionMatrix(viewMatrix,camera.coordinateSystem);
      view=b=>{viewBox.min.set(b.min[0]-VIEW_MARGIN,b.min[1]-VIEW_MARGIN,b.min[2]-VIEW_MARGIN);viewBox.max.set(b.max[0]+VIEW_MARGIN,b.max[1]+VIEW_MARGIN,b.max[2]+VIEW_MARGIN);return viewFrustum.intersectsBox(viewBox);};
    }
    host.hybrid?.surface.setPresentation(simTime,reduced,{breath,tint:id=>moods.look(id)?.tint,view});
    const changed=measureCPU(cpu,"meshing",()=>host.refresh());
    const isolated=host.hybrid?.surface.isolatedMascots;
    const samples=breathingSamples(host.samples(),simTime,reduced,id=>!!isolated?.has(id),breath);
    const glass=glassMode(resolvedQuality(liveDocument.quality,quality.getSettings()));if(document.documentElement.dataset.glass!==glass){if(glass)document.documentElement.dataset.glass=glass;else delete document.documentElement.dataset.glass;}
    town.setEco(resolvedQuality(liveDocument.quality,quality.getSettings())==="eco");
    const nightEffects=town.nightEffects();renderer.domElement.dataset.nightPointLights=String(nightEffects.pointLights);renderer.domElement.dataset.nightLampPools=String(nightEffects.lampPools);
    candy.update(simTime,reduced);
    const candyMaps=candy.lightmapState();renderer.domElement.dataset.candyBaked=String(Number(candyMaps.baked));renderer.domElement.dataset.candyNightMap=String(Number(candyMaps.nightMap));renderer.domElement.dataset.candyNightGlobes=String(candyMaps.globes);
    town.update(simTime,reduced,keyLight.copy(lighting.light.position).sub(lighting.light.target.position));
    if(basin.update(samples,simTime,reduced,resolvedQuality(liveDocument.quality,quality.getSettings()),host.hybrid?.world.water,host.hybrid?.world.waveMachine.state))lighting.invalidateShadow();
    if(caressing!==null&&!paused&&performance.now()-lastPurr>900){lastPurr=performance.now();ring(caressing,"purr");}
    presentMascotGraphics({faces:mascotFaces,bubbles:mascotBubbles},liveDocument,samples,id=>host.physicalId(id),simTime,reducedQuery.matches,{camera,hover:input.hoverNdc,dt:liveCompanion()?cueDt:paused?0:undefined,caressing,pokes,moodOf:id=>moods.mood(id),companionOf:companionCue},quality.getSettings(),id=>moods.rise(id));
    freeBubbles.update(host.hybrid?.world.freeBubbles.states??[],reduced,resolvedQuality(liveDocument.quality,quality.getSettings())==="eco");
    inclusions.update(liveDocument,samples,id=>host.physicalId(id));
    eatenLetters.update(liveDocument,samples,id=>host.physicalId(id));
    if(host.hybrid)props.update(liveDocument);
    const lightOf=(body:import("./sdf/field.ts").BodySample)=>groundLight(body,simTime,reduced,breath(body.id),moods.look(body.id)?.tint,!!isolated?.has(body.id));
    contactShadows.update(host.hybrid?samples:[],hasSalon(liveDocument.floor),props.solids(liveDocument),lightOf,salonShiftZ(liveDocument.floor));
    caustics.updateGround(host.hybrid?samples:[],lightOf,hasBasin(liveDocument.floor));
    if(changed){caustics.updateBounds(host.bounds());lighting.invalidateShadow();}
    if(host.mesh)measureCPU(cpu,"caustics",()=>caustics.render(renderer,scene,host.mesh!));
    measureCPU(cpu,"composition",()=>composite.render());
  };
  const canvasDiagnostics=createCanvasDiagnostics({dataset:renderer.domElement.dataset,host,input,salon,contactShadows,mascotFaces,mascotBubbles,freeBubbles,inclusions,eatenLetters,quality,pokes,
    mascotBody:explorer.mascotBody,readingAttention,welcomeCue,memory:()=>renderer.info.memory,
    state:()=>({document:liveDocument,time:simTime,paused,touch:liveTouch}),ui:()=>ui});
  const currentCheckpoint=():Checkpoint=>({engine:host.capture(),paused,time:simTime,moods:moods.snapshot()});
  const restore=async(checkpoint:Checkpoint,document:Readonly<SceneDocument>):Promise<void>=>{
    input.grab=null;input.controls.enabled=true;replay.reset();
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
    if(hasTown(liveDocument.floor)){
      min.min(new THREE.Vector3(-TOWN.base.hx,0,-TOWN.base.hz).multiplyScalar(TOWN_SCALE));
      max.max(new THREE.Vector3(TOWN.base.hx,TOWN.base.top+.25,TOWN.base.hz).multiplyScalar(TOWN_SCALE));
    }
    if(hasCandy(liveDocument.floor)){
      // The whole diorama, banks and trees, frames the view.
      min.min(new THREE.Vector3(-CANDY.base.hx,0,-CANDY.base.hz));
      max.max(new THREE.Vector3(CANDY.base.hx,CANDY.base.top+CANDY.tree.trunkHeight+CANDY.tree.canopy*2,CANDY.base.hz));
    }
    if(hasBasin(liveDocument.floor)){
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
    const margin=hasBasin(liveDocument.floor)?.93:.82;
    const tanY=Math.tan(angle)*margin,tanX=tanY*Math.max(.25,camera.aspect);
    // The salon keeps a room-sized view for words, but a lone mascot gets a hero close-up.
    const extent=Math.max(max.x-min.x,max.y-min.y,max.z-min.z);
    const room=Math.min(camera.aspect<.8?.78:.72,Math.max(.3,extent*3.2));
    let fitted=hasSalon(liveDocument.floor)?Math.max(input.controls.minDistance,room):input.controls.minDistance;
    const points:THREE.Vector3[]=[];
    const boxPoints=(lo:readonly number[],hi:readonly number[])=>{for(const x of [lo[0]!,hi[0]!])for(const y of [lo[1]!,hi[1]!])for(const z of [lo[2]!,hi[2]!])points.push(new THREE.Vector3(x,y,z));};
    if(hasBasin(liveDocument.floor)){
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
  const replay=createRuntimeReplay({host,capabilities,document:()=>liveDocument,
    applyDocument:async(c,n,p)=>{await host.apply(c,n,p);applyPresentation(n,p);liveDocument=n;},advanceTime:seconds=>{simTime+=seconds;},prepare,
    paused:()=>paused,setPaused:value=>{paused=value;},setPlaying:value=>{playing=value;},nextFrame:nextAnimationFrame,
    presentPlayback:(time,duration)=>{render();canvasDiagnostics.paint();app.reportSimulation({time,paused,status:"busy"});ui?.setProgress(`Lecture · ${time.toFixed(1)} / ${duration.toFixed(1)} s`);},
    capture:async(width,height,signal)=>(await import("./graphics/capture.ts")).capturePng(renderer,camera,()=>render(),width,height,signal),aspect:()=>camera.aspect,progress:text=>ui?.setProgress(text)});
  const adapter:JellyRuntimeAdapter={
    getCapabilities:capabilities,captureCheckpoint:currentCheckpoint,
    restoreCheckpoint:async(c,d)=>{
      const furniture=liveCompanion()?furnishingLedger.plan(d,villageSnapshot):null;
      if(recording){explorer.flushRecordedWalk();clip=recording.finish(recordingTimeline.elapsedMs);recording=null;ui?.setProgress("Enregistrement conservé et arrêté avant la restauration de l’historique.");}
      const before=manual;manual=true;try{await restore(c as Checkpoint,d);if(furniture){furniture.commit();village.change(s=>{s.pockets=furniture.state.pockets;s.pending=furniture.state.pending;s.collection=furniture.state.collection;});}}finally{manual=before;last=performance.now();}
    },
    applyDocument:async(command,next,previous)=>{
      if(manual)return {ok:false,code:"busy",message:"Une mesure ou une capture est en cours."};
      const adoptFurniture=command.type==="loadScene"||command.type==="reset",furniture=liveCompanion()&&!adoptFurniture?furnishingLedger.plan(next,villageSnapshot,command.type==="addBlob"&&!!command.decorItem):null;
      const recordedCommand=recording?captureRecordedCommand(command,{document:previous,selection:app.getState().presentation.selection,nextDocument:next}):null;
      if(["loadScene","reset","setEngine","deleteSelection"].includes(command.type))saveCompanions();
      manual=true;
      try{
        await ensureDecor(next.floor);
        // A fresh welcome layout must not carry transient letter contacts from the previous decor.
        if(command.type==="setFloor"&&isWelcomeDocument(next))await host.prepare(villageProjection(next));
        else {const projected=villageProjection(next);await host.apply(command,projected,projectedDocument??villageProjection(previous));projectedDocument=projected;}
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
        const frameDecor=command.type==="setFloor"&&!isWelcomeDocument(next);
        if(frameDecor&&next.floor==="salon"&&previous.floor!=="salon"){
          camera.position.copy(input.controls.target).add(new THREE.Vector3(.38,.265,.84));input.controls.update();
        }
        if(frameDecor&&next.floor==="salon-pool"&&previous.floor!=="salon-pool"){
          // High enough to read the water, low enough to keep the sofa behind it.
          camera.position.copy(input.controls.target).add(new THREE.Vector3(.30,.36,.80));input.controls.update();
        }
        if(frameDecor&&next.floor==="town"&&previous.floor!=="town"){
          camera.position.copy(input.controls.target).add(new THREE.Vector3(.62,.72,1.05).multiplyScalar(TOWN_SCALE*.85));input.controls.update();
        }
        if(frameDecor&&next.floor==="candy"&&previous.floor!=="candy"){
          // A three-quarter view over the canal, like the reference diorama.
          camera.position.copy(input.controls.target).add(new THREE.Vector3(.42,.46,.78));input.controls.update();
        }
        if(frameDecor&&next.floor==="pool"&&previous.floor!=="pool"){
          camera.position.copy(input.controls.target).add(new THREE.Vector3(.10,.43,.66));input.controls.update();
        }
      }finally{manual=false;last=performance.now();}
      replay.clearTransport();collector=new DiagnosticsCollector(reportEnvironment());
      if(["applyText","loadScene","setEngine","setLabProfile"].includes(command.type)||(command.type==="setParameter"&&command.restart)){paused=true;simTime=0;simulationError=null;}
      if(command.type==="loadScene")companion.cue({type:"scene",hasMascot:next.objects.some(object=>object.mascot)});
      if(command.type==="reset"){simTime=0;simulationError=null;}
      if(command.type==="applyRecipe"&&next.engine==="volumetric")simulationError=null;
      if(recordedCommand)record(recordedCommand);
      if(adoptFurniture)furnishingLedger.adopt(next);else if(furniture){furniture.commit();village.change(s=>{s.pockets=furniture.state.pockets;s.pending=furniture.state.pending;s.collection=furniture.state.collection;});}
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
        if(command.type==="exportImage")return success(await runExclusive("Export de l’image…",async signal=>{const {capturePng,exportDimensions}=await import("./graphics/capture.ts");const {width,height}=exportDimensions(command.size,command.ratio);return {blob:await capturePng(renderer,camera,()=>render(),width,height,signal),filename:`jelly-${command.size}.png`};},true));
        if(command.type==="startRecording"){
          if(recording||playing)return fail("Arrête la lecture ou l’enregistrement en cours.");
          villageSuspended=true;manual=true;try{await prepare(liveDocument);}finally{villageSuspended=false;manual=false;last=performance.now();}recording=new GestureRecorder(structuredClone(liveDocument));recordingTimeline=new RecordingTimeline();explorer.resetRecording();paused=false;ui?.setProgress("Enregistrement · 0 s");return success();
        }
        if(command.type==="stopRecording"){
          if(!recording)return fail("Aucun enregistrement en cours.");explorer.flushRecordedWalk();clip=recording.finish(recordingTimeline.elapsedMs);recording=null;ui?.setProgress("");return success({clip});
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
          return success(await runExclusive("Lecture de l’enregistrement…",signal=>replay.play(source,signal)));
        }
        if(command.type==="exportAnimation"){
          if(!clip)return fail("Enregistre une séquence avant de l’exporter.");
          const source=clip;
          return success(await runExclusive("Préparation de la séquence PNG…",signal=>replay.exportFrames(source,command.size,command.fps,signal)));
        }
        if(command.type==="compare"){
          if(liveDocument.objects.length>3)return {ok:false,code:"limit-reached",message:"La comparaison accepte trois objets au maximum."};
          const document=structuredClone(liveDocument),scenario=createComparisonClip(document,command.scenario);
          seedLaboratory(document,document.labProfile);
          return success(await runExclusive("Préparation de la comparaison…",async signal=>{
            const {runComparison}=await import("./services/comparison.ts");
            const {capturePng,pngUrl}=await import("./graphics/capture.ts");
            const result=await runComparison({scene:document,environment:reportEnvironment(),signal,
              createEngine:mode=>{
                let previous=0,clock:ReplayClock|null=null;
                return {setGpuSampleListener:listener=>{benchmarkGpuListener=listener;},flushGpuSamples:async()=>{await host.hybrid?.surface.flushTimings();await host.laboratory?.flushTimings();},prepare:async context=>{
                  await prepare({...context.scene,engine:mode});renderer.setPixelRatio(1);renderer.setSize(context.viewport.width,context.viewport.height,false);camera.aspect=context.viewport.width/context.viewport.height;camera.updateProjectionMatrix();caustics.setSize(context.quality.causticSize);
                  await renderer.compileAsync(scene,camera);render();await (renderer.backend as unknown as {device:GPUDevice}).device.queue.onSubmittedWorkDone();previous=performance.now();clock=replay.clock(scenario);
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
  try{onStage("Préparation de la surface GPU…");await prepare(initialDocument);}catch(error){frostWalk.dispose();frostPlacement.dispose();host.dispose();input.dispose();voice.dispose();table.dispose();salon.dispose();candy.dispose();town.dispose();basin.dispose();contactShadows.dispose();caustics.dispose();lighting.dispose();material.dispose();mascotFaces.dispose();freeBubbles.dispose();mascotBubbles.dispose();inclusions.dispose();eatenLetters.dispose();props.dispose();composite.dispose();env.dispose();rendererHandle.dispose();throw error;}
  const app=createJellyApp(adapter,initialDocument);
  // Local facade edits (name, frame-all) also belong to the document. A temporary
  // replay owns its own document until the interactive checkpoint is restored.
  const unsubscribeDocument=app.subscribe(state=>{
    if(manual)return;liveDocument=state.document;
    // Whatever moves the village's furniture (a pose, putting away, undo) is saved with the village.
    if(inVillage()&&liveCompanion()){const furniture=furnitureOf(state.document.objects);if(!sameFurniture(furniture,villageSnapshot.world?.furniture??[]))village.change(s=>{s.world={version:1,furniture};});}
  });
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
  ui=mountChrome(chromeRoot,app,{
    onVillageAction: villageAction,
    onVideoReady:companion.videoReady,
    onVideoRecordingChange:active=>{videoCapturing=active;realLightStamp="";if(active)for(const o of liveDocument.objects.filter(o=>o.villager)){const b=host.hybrid?.world.bodies.find(b=>b.id===host.physicalId(o.id));if(b){b.control={x:0,z:0,running:false,jump:false};b.vx=0;b.vz=0;}}},
    videoCanvas:()=>renderer.domElement,
    onSceneTextInput:signal=>{if(liveCompanion()&&companionEnabled("reading"))reader.input(signal,cueTime);},
    profile:options.profile,
    onModeChange:mode=>{explorer.changeMode(mode);if(mode!=="explore")ensureExplore();},
    onBounce:()=>{void bounceSelection();},
    onStick:(x,y)=>{exploreKeys.setStick(...(!paused&&!manual&&!playing&&input.mode==="explore"?[x,y] as const:[0,0] as const));},
    onExploreControl:(action,pressed)=>{
      const admitted=pressed&&!paused&&!manual&&!playing&&input.mode==="explore";
      exploreKeys.control(action,admitted);
      if(action==="jump"&&admitted)companion.jump();
    },
    onExploreReturn:explorer.returnToStart,
    // Layout changes resize the viewport; only an explicit action reframes the scene.
    reportOcclusion:()=>{if(!disposed)rendererHandle.resize();},
    onGpuCheck:()=>runExclusive("Validation CPU / GPU…",async()=>{const {verifyLaboratoryGPU}=await import("./lab/verify-gpu.ts");host.dispose();return {field:await verifyGpuField(renderer),laboratoryGelContact:await verifyLaboratoryGPU(renderer,{profile:"light",material:"gel",seconds:.5}),laboratoryViscousContact:await verifyLaboratoryGPU(renderer,{profile:"light",material:"viscous",seconds:.5}),laboratoryGelSettled:await verifyLaboratoryGPU(renderer,{profile:"light",material:"gel",seconds:1})};}),
    onDiagnosticExport:()=>collector.snapshot(),
    onMobileMeasure:async(mode,progress,signal)=>{
      if(recording||playing||input.mode==="explore")throw new Error("Termine l’enregistrement, la lecture ou le mode Incarner avant la mesure.");
      ui?.closeHelp();await app.dispatch({type:"openPanel",panel:null});
      try{await nextAnimationFrame(signal);rendererHandle.resize();return await runExclusive("Mesures sur cet appareil…",operationSignal=>runMobileMeasurements({host,prepare:async doc=>{await prepare(doc);paused=false;await renderer.compileAsync(scene,camera);},render,advanceTime:seconds=>{simTime+=seconds;},nextFrame:nextAnimationFrame,environment:reportEnvironment,quality,
        applyQuality:settings=>{rendererHandle.suspendResize(false);rendererHandle.setPixelBudget(settings.pixelBudget);rendererHandle.suspendResize(true);caustics.setSize(settings.causticSize);},reduced:()=>reducedQuery.matches},mode,state=>{progress(state);ui?.setProgress(`${state.phase==="warmup"?"Préparation":"Mesure"} · ${state.count} pers. · ${Math.floor(state.elapsedMs/1000)} / ${state.durationMs/1000} s`);},AbortSignal.any([signal,operationSignal]),liveDocument.floor==="town"?{floor:"town",hour:liveDocument.light.hour}:undefined));}
      finally{if(!disposed)await app.dispatch({type:"openPanel",panel:"measurements"});}
    },
  });
  villageUi = mountVillage(chromeRoot, village, {drop:dropVillageItem,action:villageAction,mail:readVillageMail,onOpen:()=>{ui?.closeHelp();ui?.closeDecor();},onClose:()=>{conversationId=null;stopFurnishing();},install:id=>{void startFurnishing(id);},installed:()=>liveDocument.objects.filter(o=>o.decorItem).map(o=>({id:o.id,name:itemName(decorBase(o.decorItem!))})),range:id=>{void rangeFurnishing(id);},key:e=>{if(!furnishing)return false;if(e.key==="Escape"){stopFurnishing();villageUi?.close();return true;}if(e.key.toLowerCase()==="r"){furnishing.id=decorId(decorBase(furnishing.id),decorTurn(furnishing.id)+1);paintFurnishing();return true;}if(e.key==="Enter"){void poseFurnishing();return true;}const shift:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};const v=shift[e.key];if(v){furnishing.x+=v[0]*PLACEMENT_STEP;furnishing.z+=v[1]*PLACEMENT_STEP;paintFurnishing();return true;}return false;}});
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
  // Backspace deletes the selection in the editor; in the game the selection is the player.
  input.slurp=game?null:()=>dispatch({type:"deleteSelection"});input.undo=()=>dispatch({type:"undo"});input.redo=()=>dispatch({type:"redo"});
  input.onEscape=()=>{
    if(villageUi?.close())return;
    if(ui?.closeHelp())return;
    if(ui?.closeDecor())return;
    // In the game, Escape only closes panels: the player stays embodied.
    if(input.mode==="explore"){if(game)return;explorer.leave();ui?.setToolMode("move");input.setMode("move");return;}
    const transaction=app.getState().presentation.transaction;if(transaction)void app.cancelTransaction(transaction.id);else dispatch({type:"openPanel",panel:null});
  };
  input.onBounce=()=>{void bounceSelection();};
  // A direction key outside Incarner takes control of the selected (or first) mascot at once.
  input.onExploreKey=()=>{
    if(furnishing||villageUi?.isOpen())return false;
    if(manual||playing||operation||recording||!host.hybrid||input.ownsPointer()||gesture||app.getState().presentation.transaction)return false;
    if(!exploreMascotId(liveDocument.objects,app.getState().presentation.selection))return false;
    if(paused&&!simulationError)unpauseSim();
    explorer.changeMode("explore");ui?.setToolMode("explore");
    return input.mode==="explore";
  };
  input.onExploreTouch=()=>{if(game)return;explorer.leave();ui?.setToolMode("move");input.setMode("move");};
  // Right click on a shape: select it, then offer its colours at the pointer.
  input.onContextPick=({bodyId,solidId},clientX,clientY)=>{
    if(game)return;
    const objectId=solidId??(bodyId===null?null:host.objectId(bodyId));
    if(!objectId||manual||playing||operation){ui?.closeColorMenu();return;}
    if(input.mode==="explore"){explorer.leave();ui?.setToolMode("move");input.setMode("move");}
    void app.whenIdle().then(()=>app.dispatch({type:"select",ids:[objectId]})).then(result=>{if(result.ok)ui?.openColorMenu(objectId,clientX,clientY);}).catch(error=>ui?.setProgress(facadeErrorText(error)));
  };
  input.pickDecoration=raycaster=>hasBasin(liveDocument.floor)&&basin.machine.hit(raycaster)?"wave-machine":null;
  input.onDecorationTap=()=>{if(!manual&&!playing&&!operation)dispatch({type:"setWaveMachine",mode:nextWaveMode(liveDocument.waveMachine?.mode??"off",reducedQuery.matches)});};
  input.onTap=id=>{if(input.mode!=="explore")companion.poke(id);};
  input.onSelect=(id,additive,objectId)=>{
    if(furnishing)return;
    const selected=objectId??(id===null||id<0?null:host.objectId(id));
    if(selected&&input.mode!=="explore")companion.cue({type:"select",mascot:!!liveDocument.objects.find(object=>object.id===selected)?.mascot});
    const current=app.getState().presentation.selection;
    dispatch({type:"select",ids:selected?additive?(current.includes(selected)?current.filter(x=>x!==selected):[...current,selected]):[selected]:[]});
  };
  input.onGrabBegin=(id,x,y,z,precise)=>{
    if(furnishing)return false;
    if(manual||playing||input.mode==="explore")return false;
    const generation=input.admissionGeneration();
    const solidId=input.pickedSolidId;
    if(solidId&&(input.mode!=="move"||!host.hybrid))return false;
    // One touch tool: a drag grabs and can throw; obstacles, a paused scene, a long press or Alt place precisely.
    const placing=input.mode==="move"&&!!host.hybrid&&(!!solidId||precise||paused);
    ui?.setProgress("");
    return admitObjectTransaction({
      whenIdle:()=>app.whenIdle(),
      stillHeld:()=>input.ownsAdmission(generation,id),
      begin:()=>{
        gesture=app.beginTransaction(placing?"Déplacer un objet":"Attraper la gelée");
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
      if(placing) {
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
    // Dropping onto the sofa, the table or a block rests on it instead of sinking into it.
    const supports=sceneSolids(liveDocument),x=moveOrigin[0]+delta[0],z=moveOrigin[2]+delta[2];
    if(solid){
      queueMove({type:"moveObjects",positions:[{id:grabObject,position:movedPosition(moveOrigin,delta,restingHeight(x,z,solid.hy,supports,grabObject))}]});
      return;
    }
    const body=host.samples().find(b=>host.objectId(b.id)===grabObject);if(!body)return;
    queueMove({type:"moveObjects",positions:[{id:grabObject,position:movedPosition(moveOrigin,delta,restingHeight(x,z,bodyHalfHeight(body),supports,grabObject))}]});
  };
  input.onGrabEnd=cancelled=>{
    if(!cancelled&&grabObject)companion.cue({type:"gesture",kind:moveOrigin?"place":"grab"});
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
    else {if(!recording)void chimera.sync();void app.commitTransaction(transaction).catch(error=>ui?.setProgress(facadeErrorText(error)));}
  };
  const onCameraEnd=()=>{if(!manual&&!playing&&input.mode!=="explore"&&!input.ownsPointer()&&!gesture&&!app.getState().presentation.transaction)dispatch({type:"setCamera",position:camera.position.toArray(),target:input.controls.target.toArray()});};input.controls.addEventListener("end",onCameraEnd);
  const onVisibility=()=>{hidden=document.hidden;last=performance.now();quality.resetMeasurements();if(hidden){saveCompanions();exploreKeys.clear();input.escape();}};document.addEventListener("visibilitychange",onVisibility);
  window.addEventListener("pagehide",saveCompanions);
  const saveVillage=()=>void village.flush();window.addEventListener("pagehide",saveVillage);
  const onReduced=()=>{if(input.mode!=="explore")input.controls.enableDamping=!reducedQuery.matches;};reducedQuery.addEventListener("change",onReduced);
  function documentHidden(){return document.hidden;}
  const stop=()=>{
    if(disposed)return;
    saveCompanions();window.removeEventListener("pagehide",saveCompanions);
    window.removeEventListener("pagehide",saveVillage);
    stopVillageSnapshot();villageUi?.dispose();villagePickups.dispose();pralineLeaves.dispose();herbariumPlacement.dispose();frostWalk.dispose();frostPlacement.dispose();villageActivities.dispose();villageEvents.dispose();
    disposed=true;running=false;operation?.abort();renderer.setAnimationLoop(null);document.removeEventListener("visibilitychange",onVisibility);reducedQuery.removeEventListener("change",onReduced);
    unsubscribeDocument();input.controls.removeEventListener("end",onCameraEnd);input.dispose();voice.dispose();ui?.dispose();host.dispose();table.dispose();salon.dispose();candy.dispose();town.dispose();basin.dispose();contactShadows.dispose();lighting.dispose();caustics.dispose();mascotFaces.dispose();freeBubbles.dispose();mascotBubbles.dispose();inclusions.dispose();eatenLetters.dispose();props.dispose();composite.dispose();env.dispose();material.dispose();rendererHandle.dispose();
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
      // A long frame (occluded window, shader compile, GC) is dropped rather than pausing the toy:
      // the engine already discards excess real time.
      const stalled=dt>.5&&!bootHitch;
      if(collectDiagnostics)beginGpuFrame(now);
      syncVillagePresence();
      gamepad.poll({stick:(x,y)=>exploreKeys.setStick(x,y),control:(action,pressed)=>exploreKeys.control(action,pressed),panelOpen:()=>!!villageUi?.isOpen(),
        key:key=>document.body.dispatchEvent(new KeyboardEvent("keydown",{key,bubbles:true,cancelable:true}))});
      if(playing&&replay.hasTransport()&&clip){liveTouch=null;clearStroke();if(await replay.advanceTransport(dt,clip)){playing=false;paused=true;}}
      else if(!paused&&!stalled)measureCPU(cpu,"physics",()=>{
        const grab=input.mode==="explore"?null:input.grab;
        liveTouch=currentTouch();
        if(host.hybrid)simulation=host.hybrid.stepInteractive(dt,grab,seconds=>{driveVillage(seconds);if(input.mode==="explore"){if(villageUi?.isOpen()){exploreKeys.clear();const b=explorer.mascotBody();if(b)b.control={x:0,z:0,jump:false,running:false};}else explorer.applyIntent();}},liveTouch);
        else {liveTouch=null;clearStroke();host.step(dt,grab);}
        const acceptedDt=simulation?.acceptedSeconds??dt;
        simTime+=acceptedDt;if(recording)recordingTimeline.advance(acceptedDt);
        if(input.mode==="explore"){
          explorer.recoverAndFollow();
          companion.stepExplore(now,simTime,acceptedDt);
        }
      });
      else {liveTouch=null;clearStroke();}
      if(recording&&grabObject&&input.grab)record({type:"grab-move",objectId:grabObject,target:[input.grab.targetX,input.grab.targetY,input.grab.targetZ]});
      if(recording&&recordingTimeline.complete){explorer.flushRecordedWalk();clip=recording.finish(120000);recording=null;ui?.setProgress("Enregistrement arrêté à 120 s.");}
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
      const settings=quality.observe(frameMs,now,{preparation:inVillage()&&(bootHitch||!town.isLoaded()||now<villageQualityWarmUntil)});if(settings){rendererHandle.setPixelBudget(settings.pixelBudget);caustics.setSize(settings.causticSize);}
      canvasDiagnostics.paint();
      canvasDiagnostics.frame(frameMs,bootHitch,app.getState().presentation.transaction);
      if(now-lastPublish>500){
        lastPublish=now;app.reportSimulation({time:simTime,paused,status:simulationError?"error":paused?"paused":"running",error:simulationError});
        if(collectDiagnostics)canvasDiagnostics.report(collector.snapshot(),metrics);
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
  // In the town the composition's own camera is the view (close on the square); elsewhere frame the jelly.
  requestAnimationFrame(()=>{ if(!disposed){host.refresh();if(!hasTown(liveDocument.floor))frameAll();companion.cue({type:"scene",hasMascot:liveDocument.objects.some(object=>object.mascot)});ensureExplore();} });
  return stop;
}
