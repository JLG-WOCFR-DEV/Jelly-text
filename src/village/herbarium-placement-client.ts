import type {SceneDocument} from "../app/types.ts";
import type {HerbariumLeaf} from "./herbarium-placement.ts";

export type HerbariumPlacementRequest = {id:number;document:Readonly<SceneDocument>};
export type HerbariumPlacementReply = {id:number;leaves:HerbariumLeaf[];error?:never}|{id:number;error:string;leaves?:never};
export type HerbariumPlacementWorker = {
  onmessage:((event:MessageEvent<HerbariumPlacementReply>)=>void)|null;
  onerror:((event:ErrorEvent)=>void)|null;
  onmessageerror:((event:MessageEvent)=>void)|null;
  postMessage:(request:HerbariumPlacementRequest)=>void;
  terminate:()=>void;
};
const createWorker=():HerbariumPlacementWorker=>new Worker(new URL("./herbarium-placement.worker.ts",import.meta.url),{type:"module"});

/** Never runs the planner on the loading/rendering thread. One job runs at a time;
 * intermediate edits coalesce into the newest document and obsolete leaves stay hidden. */
export class HerbariumPlacementClient {
  private worker:HerbariumPlacementWorker|null=null;
  private desired:HerbariumPlacementRequest|null=null;
  private running=0;
  private sequence=0;
  private key:string|null=null;
  private disposed=false;
  private result:HerbariumLeaf[]=[];
  private readonly factory:()=>HerbariumPlacementWorker;
  status:"idle"|"pending"|"ready"|"error"="idle";
  constructor(factory:()=>HerbariumPlacementWorker=createWorker){this.factory=factory;}
  get leaves():readonly HerbariumLeaf[]{return this.result;}
  update(document:Readonly<SceneDocument>):void {
    if(this.disposed)return;
    // The planner uses only floor, prop geometry and soft letter routing costs.
    // Exclude moving mascots/residents from the message and ignore visual-only edits.
    const objects=document.objects.filter(o=>o.prop||o.char!=="blob");
    const key=JSON.stringify([document.floor,objects.map(o=>[o.id,o.char,o.prop,o.position,o.geometry.size])]);
    if(key===this.key)return;
    this.key=key;this.result=[];this.status="pending";
    this.desired={id:++this.sequence,document:{...document,objects}};
    this.send();
  }
  private send():void {
    if(this.disposed||this.running||!this.desired)return;
    try{
      if(!this.worker){
        this.worker=this.factory();
        this.worker.onmessage=event=>{
          const reply=event.data;if(this.disposed||reply.id!==this.running)return;
          this.running=0;
          if(reply.id===this.desired?.id){
            if(reply.error!==undefined){this.fail();return;}
            this.result=reply.leaves;this.status="ready";this.desired=null;
          }else this.send();
        };
        this.worker.onerror=event=>{event.preventDefault();if(!this.disposed)this.fail();};
        this.worker.onmessageerror=()=>{if(!this.disposed)this.fail();};
      }
      this.running=this.desired.id;this.worker.postMessage(this.desired);
    }catch{this.fail();}
  }
  private release():void {
    if(!this.worker)return;
    this.worker.onmessage=null;this.worker.onerror=null;this.worker.onmessageerror=null;
    this.worker.terminate();this.worker=null;
  }
  private fail():void {
    this.release();this.running=0;this.result=[];this.status="error";
    // A later geometry edit can retry with a fresh worker; never fall back to a
    // synchronous planner in the render loop when a worker cannot be loaded.
    this.desired=null;
  }
  dispose():void {
    if(this.disposed)return;
    this.disposed=true;this.release();this.desired=null;this.running=0;this.result=[];this.status="idle";
  }
}
