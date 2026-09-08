import * as THREE from 'three/webgpu';
import { PlayInput } from '../src/input.ts';
import { consumeTextInput } from '../src/ui/text-input.ts';
import { JellyWorld } from '../src/physics/world.ts';
// Minimal DOM surface: events travel through the production PlayInput listeners.
// These tests supplement a real-browser capture/IME smoke test, not emulate layout.
class TestElement extends EventTarget {
  dataset:Record<string,string>={};style:Record<string,string>={};value='';tagName='DIV';
  parentElement:TestElement|null=null; attrs=new Map<string,string>();
  ownerDocument:TestDocument; clientHeight=720;clientWidth=1280;
  captured=new Set<number>();
  constructor(tag='DIV'){super();this.tagName=tag;this.ownerDocument=doc;}
  setAttribute(name:string,value:string){this.attrs.set(name,value);}
  getAttribute(name:string){return this.attrs.get(name)??null;}
  hasAttribute(name:string){return this.attrs.has(name);}
  getRootNode(){return doc;}
  getBoundingClientRect(){return {left:0,top:0,width:1280,height:720};}
  setPointerCapture(id:number){this.captured.add(id);}
  releasePointerCapture(id:number){this.captured.delete(id);}
  hasPointerCapture(id:number){return this.captured.has(id);}
  closest(selector:string):TestElement|null {
    let el:TestElement|null=this;
    while(el){if(selector.split(',').some(part=>{
      const s=part.trim();
      if(s==='input'||s==='textarea'||s==='select'||s==='button'||s==='a[href]')return el!.tagName===s.toUpperCase();
      if(s.startsWith('[contenteditable'))return el!.hasAttribute('contenteditable');
      if(s==='[data-jelly-ui]')return el!.hasAttribute('data-jelly-ui');
      if(s==='[role="dialog"]')return el!.getAttribute('role')==='dialog';
      if(s==='[role="button"]')return el!.getAttribute('role')==='button';
      return false;
    }))return el;el=el.parentElement;}return null;
  }
  get isContentEditable():boolean {return this.attrs.get('contenteditable')==='true'||!!this.parentElement?.isContentEditable;}
}
class TestInput extends TestElement {constructor(){super('INPUT');}}
class TestDocument extends EventTarget {activeElement:TestElement|null=null;}
const doc=new TestDocument(),win=new EventTarget();
Object.assign(globalThis,{window:win,document:doc,Element:TestElement,HTMLElement:TestElement,HTMLInputElement:TestInput,HTMLTextAreaElement:class extends TestElement {}});
function assert(value:unknown,message:string):void {if(!value)throw new Error(message);}
function keyboard(key:string,target:TestElement,extras:Record<string,unknown>={}){
  const e=new Event('keydown',{cancelable:true});Object.defineProperties(e,Object.fromEntries(Object.entries({key,target,metaKey:false,ctrlKey:false,altKey:false,shiftKey:false,isComposing:false,composedPath:()=>[target],...extras}).map(([k,v])=>[k,{value:v}])));return e;
}
const camera=new THREE.PerspectiveCamera(36,1280/720,.01,10);camera.position.set(0,.15,.4);
const canvas=new TestElement('CANVAS');const input=new PlayInput(camera,canvas as unknown as HTMLCanvasElement);
let insertions:string[]=[];input.typed=char=>insertions.push(char);
const editor=new TestElement();editor.setAttribute('contenteditable','true');const child=new TestElement('SPAN');child.parentElement=editor;
win.dispatchEvent(keyboard('A',child));
assert(insertions.length===0,'scene shortcut must not type from a nested contenteditable child');
const focused=new TestInput();doc.activeElement=focused;
win.dispatchEvent(keyboard('B',canvas));assert(insertions.length===0,'focused editor owns keyboard even when event target is canvas');doc.activeElement=null;
const portal=new TestElement();portal.setAttribute('contenteditable','true');
win.dispatchEvent(keyboard('C',canvas,{composedPath:()=>[canvas,portal]}));assert(insertions.length===0,'composed path protects shadow or portalled editor');
const button=new TestElement('BUTTON');win.dispatchEvent(keyboard('D',button));assert(insertions.length===0,'buttons never generate scene characters');
win.dispatchEvent(keyboard('E',canvas,{isComposing:true}));assert(insertions.length===0,'IME event never generates scene character');
const prevented=keyboard('F',canvas);prevented.preventDefault();win.dispatchEvent(prevented);assert(insertions.length===0,'already owned keyboard event ignored');
win.dispatchEvent(keyboard('L',canvas));win.dispatchEvent(keyboard('L',canvas));assert(insertions.join('')==='LL','rapid repeated scene keys each insert');
let deletes=0,undos=0,redos=0,resets=0,escapes=0;input.slurp=()=>deletes++;input.undo=()=>undos++;input.redo=()=>redos++;input.reset=()=>resets++;input.onEscape=()=>escapes++;
const capture=new TestInput();const chunks:string[]=[];const releaseText=consumeTextInput(capture as unknown as HTMLInputElement,text=>chunks.push(text));
capture.value='AA';win.dispatchEvent(keyboard('Backspace',capture));assert(deletes===0,'nonempty typing capture owns native deletion');
capture.value='';const del=keyboard('Backspace',capture);win.dispatchEvent(del);assert(deletes===1&&del.defaultPrevented,'empty dedicated capture routes one deletion');
win.dispatchEvent(keyboard('Backspace',button));assert(deletes===1,'button backspace cannot remove scene object');
win.dispatchEvent(keyboard('z',canvas,{metaKey:true}));win.dispatchEvent(keyboard('z',canvas,{ctrlKey:true,shiftKey:true}));assert(undos===1&&redos===1,'platform undo and redo shortcuts');
win.dispatchEvent(keyboard('z',focused,{ctrlKey:true}));assert(undos===1,'native text undo remains native');
win.dispatchEvent(keyboard('Escape',canvas));assert(escapes===1&&resets===0,'Escape closes tool and never resets scene');
capture.dispatchEvent(new Event('compositionstart'));capture.value='E';capture.dispatchEvent(new Event('input'));
assert(capture.value==='E'&&chunks.length===0,'composition remains intact until commit');
capture.value='É';capture.dispatchEvent(new Event('compositionend'));capture.dispatchEvent(new Event('input'));assert(chunks.join('')==='É','IME commit consumed once');
capture.value='JELLYAAAA';capture.dispatchEvent(new Event('input'));assert(chunks[1]==='JELLYAAAA','paste and repeated characters stay whole');
releaseText();capture.value='Z';capture.dispatchEvent(new Event('input'));assert(chunks.length===2,'text subscription disposal removes listeners');
assert(capture.dataset.jellyTextCapture===undefined,'text ownership marker removed on dispose');

function pointer(type:string,id=1,x=640,y=360,extras:Record<string,unknown>={}){
  const event=new Event(type,{cancelable:true});Object.defineProperties(event,Object.fromEntries(Object.entries({pointerId:id,isPrimary:true,pointerType:'mouse',button:0,buttons:type==='pointerup'?0:1,clientX:x,clientY:y,shiftKey:false,ctrlKey:false,metaKey:false,target:canvas,...extras}).map(([key,value])=>[key,{value}])));return event;
}
const world=new JellyWorld();const blob=world.spawnBlob('lime',true);blob.px=0;blob.py=.034;
input.setFieldSource(()=>world.samples(),()=>[]);input.update();camera.updateMatrixWorld();
let begins=0,ends:boolean[]=[],selections:(number|null)[]=[];input.onSelect=id=>selections.push(id);input.onGrabBegin=()=>{begins++;};input.onGrabEnd=cancelled=>ends.push(cancelled);
canvas.dispatchEvent(pointer('pointerdown'));win.dispatchEvent(pointer('pointerup'));
assert(begins===0&&selections.at(-1)===blob.id,'click selects without starting drag transaction');
canvas.dispatchEvent(pointer('pointerdown'));win.dispatchEvent(pointer('pointermove',1,641,360));assert(begins===0,'sub-threshold motion stays a click');
win.dispatchEvent(pointer('pointermove',1,650,360));assert(begins===1&&input.grab?.bodyId===blob.id,'threshold begins one grab');
win.dispatchEvent(pointer('pointerup',2,650,360));assert(input.grab!==null,'another pointer cannot release active grab');
win.dispatchEvent(pointer('pointercancel',1,650,360));assert(input.grab===null&&ends[0]===true&&input.controls.enabled,'pointercancel restores interaction ownership');
canvas.dispatchEvent(pointer('lostpointercapture'));assert(ends.length===1,'late capture loss does not finish twice');
canvas.dispatchEvent(pointer('pointerdown'));win.dispatchEvent(pointer('pointermove',1,650,360));win.dispatchEvent(new Event('blur'));assert(ends[1]===true&&input.grab===null,'window blur cancels exactly once');
canvas.dispatchEvent(pointer('pointerdown'));win.dispatchEvent(pointer('pointermove',1,650,360));win.dispatchEvent(keyboard('Escape',canvas));assert(ends[2]===true&&escapes===1,'Escape cancels current gesture before closing tools');
canvas.dispatchEvent(pointer('pointerdown'));win.dispatchEvent(pointer('pointermove',1,650,360));win.dispatchEvent(pointer('pointerup',1,650,360));assert(ends[3]===false&&input.grab===null,'pointerup commits grab');
input.onGrabBegin=()=>false;canvas.dispatchEvent(pointer('pointerdown'));win.dispatchEvent(pointer('pointermove',1,650,360));assert(input.grab===null&&input.controls.enabled&&ends.length===4,'refused grab cannot move or commit');
canvas.dispatchEvent(pointer('pointerdown',1,10,10));win.dispatchEvent(pointer('pointerup',1,10,10));assert(selections.at(-1)===null,'background click clears selection');
let queuedSelection=0,acceptedBeforeSelection=false;input.onSelect=()=>{queuedSelection++;};input.onGrabBegin=()=>{acceptedBeforeSelection=queuedSelection===0;return acceptedBeforeSelection;};
canvas.dispatchEvent(pointer('pointerdown'));win.dispatchEvent(pointer('pointermove',1,650,360));assert(acceptedBeforeSelection&&queuedSelection===1&&input.grab!==null,'transaction begins before selection enqueues a pending command');win.dispatchEvent(pointer('pointerup',1,650,360));
input.dispose();const old=insertions.length;win.dispatchEvent(keyboard('A',canvas));assert(insertions.length===old,'input dispose removes global shortcuts');
console.log('verify-input: ok (editor ownership, IME, repeats, deletion, selection, pointer identity, cancellation, dispose)');
