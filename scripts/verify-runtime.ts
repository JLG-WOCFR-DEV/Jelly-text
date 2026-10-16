import { Vector3 } from "three/webgpu";
import { createExplorerSession, type ExplorerSessionPorts } from "../src/runtime/explorer-session.ts";
import { createDefaultDocument, createJellyApp, MockJellyRuntime } from "../src/app/index.ts";
import type { RecordedIntent } from "../src/services/recording.ts";
import type { InteractionMode } from "../src/app/types.ts";
import { JellyWorld } from "../src/physics/world.ts";
import { createCanvasDiagnostics, type CanvasDiagnosticsPorts } from "../src/runtime/canvas-diagnostics.ts";

let assertions=0;
function assert(ok:unknown,message:string):void {assertions++;if(!ok)throw new Error(message);}
const turns=async()=>{for(let i=0;i<60;i++)await Promise.resolve();};
const document=createDefaultDocument();
document.objects=[{...document.objects[0]!,id:"mascot",mascot:true}];
const app=createJellyApp(new MockJellyRuntime(document),document);
const world=new JellyWorld();
const body=world.spawnBlob("blueberry",true);body.mascot=true;body.px=body.pz=0;body.py=.08;
const recorded:RecordedIntent[]=[];
let entered=0,focused=0,progress="",follow:number[]=[];
let reduced=false;
const input={mode:"move" as InteractionMode,controls:{target:new Vector3(),enableDamping:true},
  setMode(mode:InteractionMode){this.mode=mode;},follow:(...pose:number[])=>{follow=pose;}};
// Only the narrow host methods used by this module are doubled. Physics body and facade are real.
const host={objectId:()=>"mascot",hybrid:{world,positions:()=>[{id:"mascot",position:[body.px,body.py,body.pz]}]}} as unknown as ExplorerSessionPorts["host"];
const session=createExplorerSession({host,input:input as ExplorerSessionPorts["input"],camera:{position:new Vector3(0,.1,.4)},
  canvas:{tabIndex:0,focus:()=>{focused++;}},app:()=>app,ui:()=>({setProgress:text=>{progress=text;},setToolMode:mode=>{input.mode=mode;}}),
  document:()=>document,reduced:()=>reduced,recording:()=>true,record:intent=>{recorded.push(intent);},entered:()=>{entered++;}});
session.changeMode("explore");await turns();
assert(entered===1&&focused===1&&session.keys.enabled&&!input.controls.enableDamping,"entry admits a real transaction and focuses the canvas");
assert(app.getState().presentation.transaction?.label==="Incarner une mascotte","Explorer owns a transaction");
session.keys.control("forward",true);session.keys.control("run",true);session.keys.control("jump",true);
session.applyIntent();session.applyIntent();
assert(body.control?.z===-1&&body.control.running&&body.control.jump,"camera relative run and pending jump reach body.control");
assert(recorded.filter(i=>i.type==="jump").length===1&&recorded.filter(i=>i.type==="walk").length===1,"jump is an edge and unchanged walk is recorded once");
body.py=-1;session.recoverAndFollow();
assert(body.py>=.18&&!body.control&&follow[1]===body.py,"recovery releases control and follows safe pose");
session.returnToStart();await turns();
assert(app.getState().presentation.transaction?.label==="Explorer","return cancels and readmits the Explorer transaction");
reduced=true;session.changeMode("move");await turns();
assert(!session.keys.enabled&&!body.control&&!input.controls.enableDamping&&!app.getState().presentation.transaction,"leave releases controls, commits and respects reduced motion");
assert(recorded.at(-1)?.type==="walk"&&(recorded.at(-1) as {active?:boolean}).active===false,"leave records one final stop");
const size=recorded.length;session.flushRecordedWalk();assert(recorded.length===size,"flushing twice adds no stop");
session.resetRecording();
await app.dispatch({type:"select",ids:["mascot"]});await app.dispatch({type:"deleteSelection"});
session.changeMode("explore");await turns();
assert(input.mode==="move"&&!session.keys.enabled&&progress.includes("Ajoute une mascotte"),"missing mascot returns to move with the established message");
const dataset:DOMStringMap={reach:"stale",caress:"1",readingPhase:"stale",bodyEvent:"stale"};
let withPose=true;
const counter={liveCount:()=>3};
const diagnosticHost={...host,metrics:()=>({bricks:12,dirtyBricks:2,allocatedBufferBytes:42}),samples:()=>world.samples(),tethers:()=>[]} as unknown as CanvasDiagnosticsPorts["host"];
const canvasDiagnostics=createCanvasDiagnostics({dataset,host:diagnosticHost,input:{grab:null},salon:{group:{visible:true},meshCount:13},contactShadows:{mesh:{count:1}},
  mascotFaces:{pose:()=>undefined,report:()=>[]},mascotBubbles:counter,freeBubbles:counter,inclusions:counter,eatenLetters:counter,
  quality:{getSettings:()=>({pixelBudget:1_000_000,causticSize:256})},pokes:new Map([[body.id,[1,2]]]),mascotBody:()=>withPose?body:null,
  readingAttention:()=>undefined,welcomeCue:()=>undefined,memory:()=>({geometries:4,textures:5}),
  state:()=>({document,time:1.23456,paused:true,touch:null}),ui:()=>null});
canvasDiagnostics.paint();
assert(dataset.simulationTime==="1.235"&&dataset.paused==="1"&&dataset.bricks==="12"&&dataset.allocated==="42","diagnostic precision and resource values remain established");
assert(dataset.mascot===`${body.px.toFixed(3)},${body.py.toFixed(3)},${body.pz.toFixed(3)},${body.yaw.toFixed(3)}`&&dataset.taps==="2"&&dataset.freeBubbles==="3","pose and effect counters preserve formatting");
assert(!("reach" in dataset)&&!("caress" in dataset)&&!("readingPhase" in dataset)&&!("bodyEvent" in dataset),"optional stale diagnostics are removed");
withPose=false;canvasDiagnostics.paint();
assert(!("mascot" in dataset)&&!("running" in dataset)&&!("contactDepth" in dataset),"missing mascot clears pose diagnostics");
for(let i=0;i<44;i++)canvasDiagnostics.frame(16,false,null);
assert(!("p95" in dataset),"frame statistics wait for 45 accepted frames");
canvasDiagnostics.frame(18,false,{id:"test" as never});
assert(dataset.p95==="16.0"&&dataset.median==="16.0"&&dataset.frameSamples==="45"&&dataset.transaction==="test","frame statistics and transaction preserve values");
canvasDiagnostics.frame(900,false,null);canvasDiagnostics.frame(20,true,null);
assert(dataset.frameSamples==="45"&&dataset.transaction==="","interruptions and boot frames do not contaminate frame samples");
canvasDiagnostics.reset();assert(!("p95" in dataset)&&!("median" in dataset)&&dataset.frameSamples==="45","reset matches the existing contract, including the retained sample label");
console.log(`verify-runtime: ${assertions} assertions passed`);
