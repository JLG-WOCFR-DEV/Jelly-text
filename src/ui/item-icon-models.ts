/** Offline portrait scene (020 C1). This module is never imported by the game. */
import * as T from "three/webgpu";
import {ITEMS} from "#sim/items.ts";
import {CRITTERS,type Critter} from "#sim/critters.ts";
import {PLANT_IDS,plantOf,plantTint,FLOWERS} from "#sim/plants.ts";
import {hash} from "#sim/clock.ts";
import {loadSalon} from "../graphics/salon.ts";
import {VillageGarden} from "../graphics/village-garden.ts";
import {pralineLeafModel} from "../graphics/praline-leaf.ts";
import {frostLanternModel} from "../graphics/frost-walk.ts";
import furnitureUrl from "../assets/village-items.glb?url";

export const ICON_IDS=[...ITEMS.map(i=>i.id),...CRITTERS.map(c=>c.id),...PLANT_IDS,"unassessed"];
const CREAM="#fff1d5",INK="#49382e",MINT="#7cad83",BISCUIT="#c99759";
const flavours:readonly [string,string][]=[
 ["blackcurrant","#6d477f"],["blueberry","#6c82bd"],["peppermint","#95d9c5"],["lemon","#edcb42"],["citrus","#eab149"],
 ["cherry","#d75461"],["raspberry","#bd4f76"],["strawberry","#e9859b"],["mint","#76c6a5"],["pistachio","#a6bf79"],
 ["apple","#91bc65"],["anise","#b6ca8a"],["caramel","#c58d4b"],["honey","#d6ac47"],["candied","#d9ac66"],
 ["chocolate","#6f4b3c"],["cocoa","#876352"],["cola","#745146"],["licorice","#51454d"],["cinnamon","#b98057"],
 ["praline","#c5a77e"],["burnt","#6f5c4b"],["nougatine","#caad7d"],["nougat","#dfc69d"],["icing","#eee5e4"],["snow","#e2e8ed"],["frost","#b9d9e9"],
 ["violet","#9b80bf"],["marshmallow","#f0c6d4"],["dragee","#d6a4c4"],["syrup","#c1819b"],["jam","#985f89"],
 ["dusk","#da9879"],["royal","#739bd1"],["spun","#eaceda"],["sugar","#e4d7b8"],["grenadine","#d8768b"],
];
const tint=(id:string)=>flavours.find(([flavour])=>id.includes(flavour))?.[1]??BISCUIT;
const material=(color:string)=>new T.MeshStandardNodeMaterial({color,roughness:.34,metalness:.02});
function mesh(g:T.Group,geo:T.BufferGeometry,color:string,x=0,y=0,z=0){const m=new T.Mesh(geo,material(color));m.position.set(x,y,z);g.add(m);return m;}
function ball(g:T.Group,color:string,x:number,y:number,z:number,sx:number,sy=sx,sz=sx){const m=mesh(g,new T.SphereGeometry(1,20,14),color,x,y,z);m.scale.set(sx,sy,sz);return m;}
function box(g:T.Group,color:string,x:number,y:number,z:number,sx:number,sy:number,sz:number){return mesh(g,new T.BoxGeometry(sx,sy,sz),color,x,y,z);}
function tube(g:T.Group,color:string,points:number[][],r=.035){return mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p as [number,number,number]))),32,r,8,false),color);}
function ring(g:T.Group,color:string,x:number,y:number,z:number,r:number,thick=.035){return mesh(g,new T.TorusGeometry(r,thick,8,40),color,x,y,z);}
function spiral(g:T.Group,color:string,x:number,y:number,z:number,r:number,turns=2){tube(g,color,Array.from({length:64},(_,n)=>{const a=n/63*Math.PI*2*turns,k=.08+.92*n/63;return [x+Math.cos(a)*r*k,y+Math.sin(a)*r*k,z];}),.035);}
function eye(g:T.Group,x:number,y:number,z:number){ball(g,CREAM,x,y,z,.052);ball(g,INK,x+.015,y,z+.04,.022);}

function fish(c:Critter){
 const g=new T.Group(),id=c.id,color=tint(id),long=/eel|lamprey/.test(id),flat=/flounder|sole|ray/.test(id);
 if(/octopus|squid|jellyfish/.test(id)){
  ball(g,color,0,.35,0,.38,/squid/.test(id)?.62:.4,.3);
  for(let n=0;n<8;n++){const x=(n-3.5)*.09;tube(g,color,[[x,.2,0],[x*1.3,-.25,0],[x*1.6,-.5,.15],[x*1.9,-.4,.25]],.045);}
  if(!id.includes("jellyfish")){eye(g,-.16,.34,.27);eye(g,.16,.34,.27);}return g;
 }
 if(id.includes("seahorse")){
  tube(g,color,[[.18,.45,0],[-.08,.1,0],[.1,-.2,0],[.18,-.55,0],[-.1,-.62,0],[-.17,-.45,0]],.14);
  ball(g,color,.14,.5,0,.25,.2,.18);tube(g,color,[[.24,.5,0],[.5,.45,0]],.07);eye(g,.2,.55,.15);return g;
 }
 if(long){tube(g,color,[[-.85,-.16,0],[-.45,.04,0],[0,-.1,0],[.43,.12,0],[.8,.1,0]],.13);eye(g,.7,.16,.11);return g;}
 ball(g,color,0,0,0,.65,flat?.12:.35,flat?.43:.23);
 const tail=mesh(g,new T.ConeGeometry(.32,.52,3),color,-.74,0,0);tail.rotation.z=Math.PI/2;tail.rotation.x=Math.PI/2;
 if(/sunfish/.test(id)){g.children[0]!.scale.set(.48,.58,.2);g.children[1]!.visible=false;}
 if(id.includes("ray")){ball(g,color,-.1,0,0,.68,.11,.65);tube(g,color,[[-.3,0,0],[-.9,-.1,0],[-1.3,-.05,0]],.035);}
 else{
  const fin=mesh(g,new T.ConeGeometry(.2,.35,3),color,-.03,.34,0);fin.scale.z=.22;
  ball(g,CREAM,.2,-.12,.19,.2,.08,.07).rotation.z=-.5;
  for(let n=0;n<2+hash(id)%3;n++)ball(g,new T.Color(color).lerp(new T.Color(CREAM),.45).getStyle(),-.3+n*.17,.1,.2,.04,.18,.025);
 }
 if(/shark/.test(id)){const fin=mesh(g,new T.ConeGeometry(.3,.5,3),color,0,.42,0);fin.scale.z=.15;}
 if(/swordfish/.test(id))tube(g,color,[[.5,.08,0],[1.15,.1,0]],.035);
 if(/catfish/.test(id))for(const side of [-1,1])tube(g,CREAM,[[.52,-.03,side*.12],[.8,-.17,side*.32]],.018);
 if(id.includes("coelacanth"))for(const side of [-1,1])ball(g,color,-.65,side*.2,0,.22,.12,.1);
 eye(g,.43,.12,.19);return g;
}

function bug(c:Critter){
 const g=new T.Group(),id=c.id,color=tint(id),butterfly=/butterfly|swallowtail|birdwing|moth/.test(id),dragon=/dragonfly|damselfly/.test(id);
 const slender=/stick|strider|mantis|longhorn/.test(id),round=/ladybird|shieldbug|chafer|beetle/.test(id),crawler=/caterpillar|ant/.test(id);
 const length=slender?.55:.36;
 ball(g,color,0,0,0,round?.31:.17,length,.18);ball(g,INK,0,length+.06,.02,.14);
 if(crawler)for(let n=0;n<4;n++)ball(g,color,0,-.12-n*.17,0,.17-n*.014);
 const legs=id.includes("spider")?4:3;
 for(const side of [-1,1])for(let n=0;n<legs;n++)tube(g,INK,[[side*.12,.2-n*.15,0],[side*(slender?.45:.34),.23-n*.2,-.07],[side*.46,.07-n*.25,-.03]],.022);
 for(const side of [-1,1])tube(g,INK,[[side*.07,length+.12,0],[side*.18,length+.38,0]],.018);
 if(butterfly||dragon||/bee|gnat|fly|cicada/.test(id)){
  for(const side of [-1,1])for(const upper of [-1,1]){
   const wing=ball(g,butterfly?color:CREAM,side*(dragon?.4:.3),upper*.19,.025,dragon?.46:.29,butterfly?.3:.115,.045);wing.rotation.z=side*upper*.28;
   if(butterfly)ball(g,CREAM,side*.36,upper*.2,.075,.09,.12,.02);
  }
 }
 if(/ladybird|bee|bumblebee|shieldbug/.test(id))for(let n=0;n<3;n++){
  if(id.includes("bee"))ball(g,INK,0,-.22+n*.17,.15,.16,.035,.03);
  else for(const side of [-1,1])ball(g,INK,side*.13,-.2+n*.17,.17,.043);
 }
 if(/cricket|grasshopper|sandhopper/.test(id))for(const side of [-1,1])tube(g,color,[[side*.1,-.15,0],[side*.45,.22,0],[side*.5,-.55,0]],.07);
 if(/stag-beetle|mantis|hermit-crab/.test(id))for(const side of [-1,1])tube(g,color,[[side*.1,.4,0],[side*.35,.7,0],[side*.18,.8,0]],.045);
 if(/snail|hermit-crab/.test(id)){ball(g,CREAM,0,-.1,.06,.35);spiral(g,BISCUIT,0,-.1,.4,.26);}
 if(id.includes("firefly"))ball(g,"#e9d96f",0,-.26,.12,.19);
 if(id.includes("diving-beetle"))ball(g,color,0,0,.05,.24,.43,.2);
 return g;
}

function shell(c:Critter){
 const g=new T.Group(),id=c.id,color=tint(id);
 if(/starfish|coral/.test(id)){
  const arms=id.includes("starfish")?5:4;
  for(let n=0;n<arms;n++){const a=n*Math.PI*2/arms;const p=[Math.sin(a)*.65,Math.cos(a)*.65,0];tube(g,color,[[0,0,0],[p[0]!*.6,p[1]!*.6,.04],p],.12);if(id.includes("coral"))tube(g,color,[[p[0]!*.6,p[1]!*.6,.04],[p[0]!*.8+.2,p[1]!*.75,0]],.06);}return g;
 }
 if(id.includes("razor")){ball(g,color,0,0,0,.16,.7,.15);tube(g,CREAM,[[0,-.6,.14],[0,.6,.14]],.025);return g;}
 if(/conch/.test(id)){ball(g,color,0,0,0,.35,.45,.26);spiral(g,CREAM,0,0,.26,.34);const tip=mesh(g,new T.ConeGeometry(.26,.65,20),color,0,.48,0);tip.rotation.z=-.35;return g;}
 ball(g,color,0,0,0,.52,.43,.18);
 if(id.includes("urchin"))for(let n=0;n<18;n++){const a=n*Math.PI*2/18;tube(g,color,[[Math.sin(a)*.4,Math.cos(a)*.35,0],[Math.sin(a)*.65,Math.cos(a)*.58,0]],.035);}
 else if(id.includes("cowrie"))tube(g,INK,[[0,-.3,.18],[0,.3,.18]],.025);
 else for(let n=0;n<9;n++){const a=(n/8-.5)*Math.PI*.85;tube(g,CREAM,[[0,-.36,.1],[Math.sin(a)*.28,.02,.19],[Math.sin(a)*.48,Math.cos(a)*.42-.05,.09]],.025);}
 return g;
}

function fossil(c:Critter){
 const g=new T.Group(),id=c.id,color=new T.Color(BISCUIT).lerp(new T.Color("#dfcdae"),(hash(id)%7)/20).getStyle();
 ball(g,color,0,0,0,.69,.58,.16);
 const relief=new T.Group();g.add(relief);relief.position.z=.18;
 const face=(points:number[][],ink=CREAM)=>{const shape=new T.Shape();shape.moveTo(points[0]![0]!,points[0]![1]!);for(const p of points.slice(1))shape.lineTo(p[0]!,p[1]!);shape.closePath();return mesh(relief,new T.ExtrudeGeometry(shape,{depth:.025,bevelEnabled:true,bevelThickness:.012,bevelSize:.012,bevelSegments:2,steps:1}),ink);};
 switch(id){
  case "nougat-ammonite":case "nougat-nautilus":case "giant-ammonite":
   spiral(relief,CREAM,0,0,0,.46,id==="giant-ammonite"?3:2);
   if(id==="nougat-nautilus")for(let n=0;n<8;n++){const a=n*Math.PI/4;tube(relief,CREAM,[[Math.cos(a)*.3,Math.sin(a)*.3,0],[Math.cos(a+.15)*.46,Math.sin(a+.15)*.46,0]],.022);}
   break;
  case "nougatine-trilobite":
   // A cephalon and a ribbed, three-lobed oval, rather than a fern's branching stem.
   ball(relief,CREAM,0,.33,0,.29,.16,.06);tube(relief,CREAM,[[0,-.4,0],[0,.32,0]],.055);
   for(let n=0;n<9;n++){const y=-.35+n*.075,w=.12+.17*Math.sin((n+1)/10*Math.PI);tube(relief,CREAM,[[-w,y+.03,0],[-w*.8,y-.025,.02],[0,y-.045,.035],[w*.8,y-.025,.02],[w,y+.03,0]],.027);}
   for(const x of [-.16,.16])ball(relief,color,x,.35,.065,.035);
   break;
  case "fossil-fern":
   tube(relief,CREAM,[[-.08,-.45,0],[0,.05,0],[.11,.45,0]],.025);
   for(let n=0;n<8;n++)for(const side of [-1,1]){const y=-.32+n*.09,w=.23*(1-n/10),leaf=ball(relief,CREAM,side*w/2+n*.015,y+.035,0,w/1.8,.042,.024);leaf.rotation.z=side*.48;}
   break;
  case "fossil-urchin":
   ring(relief,CREAM,0,0,0,.35);
   for(let n=0;n<5;n++){const a=n*Math.PI*2/5;for(let k=1;k<6;k++)ball(relief,CREAM,Math.sin(a)*k*.062,Math.cos(a)*k*.062,0,.025);}
   break;
  case "fossil-fish":
   tube(relief,CREAM,[[-.4,0,0],[.38,0,0]],.035);ball(relief,CREAM,.37,.035,0,.14,.13,.04);ball(relief,color,.42,.07,.045,.03);
   face([[-.36,0],[-.55,.2],[-.55,-.2]]);
   for(let n=0;n<6;n++)for(const side of [-1,1])tube(relief,CREAM,[[-.25+n*.09,0,0],[-.2+n*.09,side*.2,0],[-.29+n*.09,side*.23,0]],.022);
   break;
  case "sea-lily":
   tube(relief,CREAM,[[0,-.44,0],[0,.12,0]],.035);
   for(let n=0;n<7;n++){const x=(n-3)*.105;tube(relief,CREAM,[[0,.05,0],[x*.7,.3,0],[x,.44-Math.abs(x)*.35,0]],.028);}
   for(let n=0;n<5;n++)box(relief,color,0,-.35+n*.08,.035,.055,.015,.02);
   break;
  case "shark-tooth":
   face([[0,.45],[-.28,-.22],[-.19,-.27],[.19,-.27],[.28,-.22]]);tube(relief,CREAM,[[-.35,-.31,0],[0,-.25,.03],[.35,-.31,0]],.07);
   break;
  case "footprint":
   ball(relief,CREAM,0,-.15,0,.2,.23,.06);for(let n=0;n<3;n++)ball(relief,CREAM,(n-1)*.23,.2,0,.085,.17,.06);
   break;
  case "fossil-dragonfly":
   tube(relief,CREAM,[[0,-.44,0],[0,.33,0]],.035);ball(relief,CREAM,0,.34,0,.09);
   for(const side of [-1,1])for(const upper of [-1,1]){const wing=ball(relief,CREAM,side*.27,upper*.1+.08,0,.29,.085,.026);wing.rotation.z=side*upper*.25;}
   for(let n=0;n<5;n++)box(relief,color,0,-.39+n*.07,.035,.052,.018,.02);
   break;
  case "giant-tortoise-shell":
   ball(relief,CREAM,0,0,0,.35,.43,.08);
   for(const [x,y] of [[0,0],[-.2,.12],[.2,.12],[0,.29],[0,-.28]])tube(relief,color,Array.from({length:7},(_,n)=>[x!+Math.sin(n*Math.PI/3)*.12,y!+Math.cos(n*Math.PI/3)*.12,.08]),.018);
   break;
  case "dinosaur-egg":
   ball(relief,CREAM,0,0,0,.28,.43,.1);tube(relief,color,[[-.2,.08,.08],[-.08,.03,.105],[0,.14,.105],[.08,.04,.105],[.21,.1,.08]],.018);
   break;
  case "amber-gnat":{
   const amber=ball(relief,"#d9a044",0,0,0,.45,.45,.055);(amber.material as T.MeshStandardNodeMaterial).roughness=.15;
   ball(relief,INK,0,-.03,.07,.065,.17,.025);ball(relief,INK,0,.17,.07,.07);
   for(const side of [-1,1]){
    ball(relief,"#f9db96",side*.18,.1,.07,.17,.075,.018).rotation.z=side*.35;
    for(let n=0;n<3;n++)tube(relief,INK,[[side*.03,.06-n*.08,.07],[side*.2,.05-n*.12,.07],[side*.25,-.03-n*.12,.07]],.014);
   }
   tube(relief,INK,[[0,.21,.07],[.05,.34,.07]],.014);break;
  }
  case "raptor-claw":
   face([[-.27,.32],[-.1,.36],[.14,.21],[.2,-.08],[.08,-.31],[-.14,-.43],[.03,-.16],[.01,.08],[-.16,.18]]);
   break;
  case "stegosaurus-tail":
   tube(relief,CREAM,[[-.48,-.1,0],[0,-.06,0],[.48,.04,0]],.065);
   for(let n=0;n<4;n++){const x=-.18+n*.17,side=n%2?1:-1;face([[x-.05,-.06],[x+side*.14,side*.35],[x+.08,-.04]]);}
   break;
  case "pterosaur-wing":
   tube(relief,CREAM,[[-.44,-.2,0],[-.1,.32,0],[.45,.16,0]],.045);
   for(const end of [[.44,-.26],[.12,-.3],[-.15,-.26]])tube(relief,CREAM,[[-.1,.32,0],[end[0]!,end[1]!,0]],.025);
   tube(relief,CREAM,[[-.44,-.2,0],[-.15,-.26,0],[.12,-.3,0],[.44,-.26,0],[.45,.16,0]],.02);
   break;
  case "diplodocus-vertebra":
   ring(relief,CREAM,0,0,0,.16,.07);for(const side of [-1,1])tube(relief,CREAM,[[side*.1,-.07,0],[side*.4,-.16,0],[side*.43,-.02,0]],.055);
   tube(relief,CREAM,[[0,.14,0],[0,.43,0]],.07);ball(relief,CREAM,0,-.25,0,.2,.1,.05);
   break;
  case "mammoth-tusk":
   face([[-.42,-.35],[-.45,-.17],[-.25,.16],[.05,.34],[.4,.36],[.22,.26],[-.06,.16],[-.21,-.06],[-.22,-.3]]);
   break;
  case "triceratops-skull":
   ball(relief,CREAM,0,.16,0,.35,.26,.05);face([[-.25,.15],[.25,.15],[.12,-.35],[-.12,-.35]]);
   for(const side of [-1,1]){face([[side*.12,.16],[side*.28,.53],[side*.25,.12]]);ball(relief,color,side*.14,-.02,.07,.045);}
   face([[-.06,-.2],[.05,-.42],[.09,-.17]]);break;
  case "tyrannosaurus-jaw":
   tube(relief,CREAM,[[-.42,.15,0],[-.3,-.2,0],[.25,-.24,0],[.47,-.05,0]],.09);
   for(let n=0;n<6;n++){const x=-.27+n*.12;face([[x-.03,-.17],[x,.08+(n%2)*.06],[x+.05,-.17]]);}break;
  case "archaeopteryx":
   tube(relief,CREAM,[[.03,-.2,0],[0,.16,0],[.09,.3,0]],.035);ball(relief,CREAM,.13,.31,0,.1,.08,.035);face([[.2,.33],[.34,.31],[.21,.27]]);
   for(const side of [-1,1]){
    tube(relief,CREAM,[[0,.1,0],[side*.28,.34,0],[side*.48,.14,0]],.03);
    for(let n=0;n<5;n++)tube(relief,CREAM,[[side*(.19+n*.055),.27-n*.03,0],[side*(.25+n*.05),-.04-n*.035,0]],.021);
    tube(relief,CREAM,[[.03,-.18,0],[side*.15,-.31,0],[side*.3,-.31,0]],.026);
   }
   tube(relief,CREAM,[[.03,-.18,0],[-.15,-.37,0],[-.4,-.42,0]],.03);break;
  default:throw new Error(`No fossil portrait for ${id}`);
 }
 return g;
}

function item(id:string):T.Group {
 const g=new T.Group(),row=ITEMS.find(i=>i.id===id);
 if(id==="frostlantern")return frostLanternModel();
 if(id==="biscuit-leaf")return pralineLeafModel("river");
 if(id==="leafstamp"){
  mesh(g,new T.CylinderGeometry(.4,.44,.16,24),BISCUIT,0,-.35,0);mesh(g,new T.CylinderGeometry(.14,.23,.65,16),BISCUIT);
  const leaf=pralineLeafModel("tree");leaf.scale.setScalar(.65);leaf.position.set(0,.42,0);leaf.rotation.x=-Math.PI/2;g.add(leaf);return g;
 }
 if(id==="rod"||id==="net"||id==="shovel"){
  tube(g,BISCUIT,[[0,-.7,0],[0,.5,0]],.055);tube(g,INK,[[0,-.7,0],[0,-.4,0]],.07);
  if(id==="net"){
   ring(g,MINT,0,.65,0,.3);
   for(let n=-2;n<=2;n++){const x=n*.09,r=Math.sqrt(.28*.28-x*x);tube(g,CREAM,[[x,.65-r,0],[x,.65+r,0]],.009);tube(g,CREAM,[[-r,.65+x,0],[r,.65+x,0]],.009);}
  }else if(id==="rod"){tube(g,CREAM,[[0,.5,0],[.25,.7,0],[.48,.5,0],[.48,-.3,0]],.012);ball(g,"#e8839c",.48,-.3,0,.09);}
  else {ball(g,"#adbcae",0,.55,0,.23,.32,.07);ring(g,INK,0,-.65,0,.12);}
 }else if(id==="watering-can"){
  ball(g,MINT,0,-.1,0,.4,.35,.3);tube(g,MINT,[[.25,-.1,0],[.65,.3,0]],.09);ball(g,MINT,.67,.33,0,.16,.06,.15);ring(g,BISCUIT,-.3,.15,0,.3);
 }else if(id==="feather"){
  tube(g,CREAM,[[-.15,-.6,0],[.1,.55,0]],.025);
  for(let n=0;n<10;n++)for(const side of [-1,1])tube(g,row?.color??MINT,[[-.1+n*.022,-.4+n*.09,0],[side*(.28-n*.017),-.25+n*.09,0]],.04);
 }else if(id==="sugar")mesh(g,new T.OctahedronGeometry(.55),row!.color!);
 else if(id==="berlingot")mesh(g,new T.ConeGeometry(.55,.85,4),row!.color!);
 else if(id==="dragee")ball(g,row!.color!,0,0,0,.4,.52,.3);
 else if(id==="gum-shard"||id==="unassessed")mesh(g,new T.DodecahedronGeometry(.5,0),id==="unassessed"?"#c2a581":"#d7a6ce");
 else if(id==="cotton")for(let n=0;n<7;n++){const a=n*Math.PI*2/7;ball(g,"#ecd6e3",Math.cos(a)*.27,Math.sin(a)*.25,0,.25);}
 else if(id==="marshmallow")mesh(g,new T.CylinderGeometry(.38,.38,.65,24),"#f0d5df").rotation.z=.35;
 else if(id==="soft-caramel")box(g,"#c9955c",0,0,0,.8,.5,.5);
 else if(id==="lost-lollipop"){
  tube(g,CREAM,[[0,-.8,0],[0,.15,0]],.04);ball(g,"#e792ae",0,.25,0,.4,.4,.14);spiral(g,CREAM,0,.25,.14,.34);
 }else if(id==="licorice-boot"){
  tube(g,INK,[[-.1,.45,0],[-.1,-.25,0],[.35,-.3,0]],.22);ring(g,INK,-.1,.45,0,.2).rotation.x=Math.PI/2;
 }else if(id==="treasure"){
  box(g,"#b08150",0,-.1,0,.75,.55,.5);ball(g,"#d6b258",0,.2,0,.4,.15,.28);box(g,"#e5c975",0,0,.27,.1,.17,.04);
 }else if(id==="candied-cherry"||id==="marshmallow-peach"){
  ball(g,id==="candied-cherry"?"#d75461":"#edb5a3",0,0,0,.43);tube(g,MINT,[[0,.35,0],[.05,.7,0],[.28,.73,0]],.035);ball(g,MINT,.22,.63,0,.19,.06,.09);
 }else throw new Error(`No portrait model for ${id}`);
 return g;
}

export async function iconModels(){
 const furniture=await loadSalon(furnitureUrl);
 return {
  model(id:string):T.Group {
   const source=furniture.group.getObjectByName(`village_${id}`);
   if(source){const g=source.clone(true) as T.Group;g.visible=true;g.position.set(0,0,0);g.userData.shared=true;g.updateMatrix();return g;}
   const p=plantOf(id);
   if(p){const garden=new VillageGarden(FLOWERS.species.map(s=>s.id));garden.update(id,()=>[{x:0,y:0,z:0,...p,tint:plantTint(id),stage:"bloom",watered:false}]);garden.group.userData.dispose=()=>garden.dispose();return garden.group;}
   const c=CRITTERS.find(c=>c.id===id);
   return c?c.kind==="fish"?fish(c):c.kind==="bug"?bug(c):c.kind==="shell"?shell(c):fossil(c):item(id);
  },
  release(g:T.Group){
   g.removeFromParent();if(g.userData.shared)return;if(g.userData.dispose){g.userData.dispose();return;}
   const geos=new Set<T.BufferGeometry>(),mats=new Set<T.Material>();g.traverse(n=>{if(n instanceof T.Mesh||n instanceof T.LineSegments){geos.add(n.geometry);for(const m of Array.isArray(n.material)?n.material:[n.material])mats.add(m);}});for(const geo of geos)geo.dispose();for(const mat of mats)mat.dispose();
  },
  dispose:()=>furniture.dispose(),
 };
}
