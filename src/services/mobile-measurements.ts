import { createDefaultDocument, validateScene } from "../app/scene.ts";
import type { SceneDocument } from "../app/types.ts";
import { FLAVOR_ORDER } from "../flavors.ts";
import { distribution, type DiagnosticEnvironment, type Distribution } from "../diagnostics/metrics.ts";
import type { QualityMode, RenderQuality } from "./quality.ts";
import { checkAbort } from "./comparison.ts";

export const MOBILE_PROTOCOL=Object.freeze({counts:Object.freeze([1,4,8] as const),warmupMs:2000,measurementMs:60000,floor:"pool",waveMode:"swell"});
export type MobileQuality={mode:QualityMode;effective:Exclude<QualityMode,"auto">;render:RenderQuality};
export type MobileStageResult={count:number;measurementMs:number;environment:DiagnosticEnvironment;frame:Distribution;frameMs:number[];qualityChanges:{atMs:number;quality:MobileQuality;viewport:DiagnosticEnvironment["viewport"]}[]};
export type MobileMeasurementReport={format:"jelly-mobile-measurements";version:1;createdAt:string;protocol:typeof MOBILE_PROTOCOL;requestedQuality:QualityMode;reducedMotion:boolean;runs:MobileStageResult[]};
export type MobileMeasurementProgress={count:number;phase:"warmup"|"measure"|"complete";elapsedMs:number;durationMs:number;environment:DiagnosticEnvironment;quality:MobileQuality;result?:MobileStageResult};

/** Same scene, placements and wave forcing on every device. No live companion data. */
export function mobileMeasurementScene(count:1|4|8,quality:QualityMode):SceneDocument{
  const scene=createDefaultDocument(),template=scene.objects[0]!;
  scene.name=`Mesure · ${count} personnage${count>1?"s":""}`;
  scene.engine="hybrid";scene.quality=quality;scene.floor="pool";scene.waveMachine={mode:"swell"};scene.fusionMode="off";
  scene.camera={position:[.05,.44,.74],target:[0,.065,0]};
  const columns=count===1?1:count===4?2:4;
  scene.objects=Array.from({length:count},(_,i)=>({...structuredClone(template),id:`measure-${i+1}`,companionId:`measurement-character-${i+1}`,mascot:true,mascotShape:"bunny",
    flavor:FLAVOR_ORDER[i%FLAVOR_ORDER.length]!,parameters:{...template.parameters,fusionMode:"off"},
    position:[(i%columns-(columns-1)/2)*.115,.15,count===1?0:(Math.floor(i/columns)-.5)*.13]}));
  return validateScene(scene);
}

export type MobileMeasurementPorts={
  prepare:(scene:SceneDocument)=>Promise<void>;
  nextFrame:(signal:AbortSignal)=>Promise<number>;
  tick:(seconds:number,frameMs:number,timestamp:number)=>void;
  environment:()=>DiagnosticEnvironment;
  quality:()=>MobileQuality;
  hidden:()=>boolean;
  createdAt:()=>string;
  reducedMotion:()=>boolean;
};

/** Measures real callback gaps. Slow frames are retained, including the final crossing frame. */
export async function measureMobile(ports:MobileMeasurementPorts,quality:QualityMode,progress:(state:MobileMeasurementProgress)=>void,signal:AbortSignal):Promise<MobileMeasurementReport>{
  const runs:MobileStageResult[]=[];
  for(const count of MOBILE_PROTOCOL.counts){
    checkAbort(signal);await ports.prepare(mobileMeasurementScene(count,quality));checkAbort(signal);
    const environment=ports.environment();
    let previous=await ports.nextFrame(signal),start=previous;
    const advance=async()=>{
      checkAbort(signal);if(ports.hidden())throw new Error("Mesure interrompue : garde l’onglet visible.");
      const now=await ports.nextFrame(signal);checkAbort(signal);
      if(ports.hidden())throw new Error("Mesure interrompue : garde l’onglet visible.");
      const ms=now-previous;if(!Number.isFinite(ms)||ms<=0)throw new Error("Horloge d’image invalide.");
      ports.tick(ms/1000,ms,now);previous=now;return ms;
    };
    let announced=-1;
    const note=(phase:MobileMeasurementProgress["phase"],durationMs:number,result?:MobileStageResult)=>{
      const elapsedMs=previous-start,second=Math.floor(elapsedMs/1000);
      if(second===announced&&!result)return;announced=second;
      progress({count,phase,elapsedMs,durationMs,environment:ports.environment(),quality:ports.quality(),result});
    };
    note("warmup",MOBILE_PROTOCOL.warmupMs);
    while(previous-start<MOBILE_PROTOCOL.warmupMs){await advance();note("warmup",MOBILE_PROTOCOL.warmupMs);}
    start=previous;announced=-1;
    const frameMs:number[]=[],qualityChanges:MobileStageResult["qualityChanges"]=[];
    let signature="";
    note("measure",MOBILE_PROTOCOL.measurementMs);
    while(previous-start<MOBILE_PROTOCOL.measurementMs){
      frameMs.push(await advance());
      const current=ports.quality(),next=JSON.stringify(current);
      if(next!==signature){qualityChanges.push({atMs:previous-start,quality:structuredClone(current),viewport:ports.environment().viewport});signature=next;}
      note("measure",MOBILE_PROTOCOL.measurementMs);
    }
    const result={count,measurementMs:previous-start,environment,frame:distribution(frameMs),frameMs,qualityChanges};
    runs.push(result);note("complete",MOBILE_PROTOCOL.measurementMs,result);
  }
  return {format:"jelly-mobile-measurements",version:1,createdAt:ports.createdAt(),protocol:MOBILE_PROTOCOL,requestedQuality:quality,reducedMotion:ports.reducedMotion(),runs};
}

export const serializeMobileMeasurements=(report:MobileMeasurementReport):string=>JSON.stringify(report,null,2);
