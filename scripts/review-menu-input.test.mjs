import assert from 'node:assert/strict';
import * as controls from '../src/ui/controls.ts';
import {TOOLS} from '#sim/tools.ts';

// The real input rules must load under Node, without a document, image glob or renderer.
for(const name of ['pocketNext','panelGamepad','wheelPositions','wheelNext'])assert.equal(typeof controls[name],'function',`${name} is importable without a browser`);
const {pocketNext,panelGamepad,wheelPositions,wheelNext}=controls;
const {menuNext}=controls;
assert.equal(typeof menuNext,'function','the launcher navigation loads without a browser');
for(const [from,key,to] of [[0,'ArrowLeft',0],[1,'ArrowRight',1],[1,'ArrowUp',1],[6,'ArrowDown',6],[0,'ArrowRight',1],[1,'ArrowDown',3],[3,'ArrowLeft',2],[7,'ArrowUp',5],[5,'Home',0],[0,'End',7]])assert.equal(menuNext(from,key,8),to,`${key} from launcher entry ${from}`);
assert.equal(menuNext(3,'ArrowDown',5),3,'an incomplete last row does not change column');
assert.equal(menuNext(0,'ArrowRight',0),null,'empty menu has no destination');
assert.equal(menuNext(0,'Escape',8),null,'closing is not directional navigation');
for(const [from,key,to] of [[0,'ArrowLeft',0],[4,'ArrowRight',4],[0,'ArrowUp',0],[19,'ArrowDown',19],[4,'ArrowDown',9],[5,'ArrowUp',0],[13,'ArrowLeft',12],[13,'ArrowRight',14],[17,'Home',0],[2,'End',19]])assert.equal(pocketNext(from,key),to,`${key} from pocket ${from}`);
assert.equal(pocketNext(3,'Escape'),null);let cell=0;
for(const key of ['ArrowDown','ArrowDown','ArrowDown','ArrowRight','ArrowRight','ArrowRight','ArrowRight'])cell=pocketNext(cell,key);
assert.equal(cell,19,'the bottom right pocket is reachable');

let time=0,pads=[];const read=panelGamepad(()=>pads,()=>time);
const pad=(mapping='standard',connected=true)=>({mapping,connected,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false}))});
const standard=pad();pads=[standard];standard.axes[0]=1;
assert.equal(read(true),null,'a held stick does not navigate when opening');standard.axes[0]=0;assert.equal(read(true),null);
standard.axes[0]=.54;assert.equal(read(true),null,'dead zone');standard.axes[0]=.8;assert.equal(read(true),'ArrowRight');
time=349;assert.equal(read(true),null);time=350;assert.equal(read(true),'ArrowRight','first repeat');time=509;assert.equal(read(true),null);time=510;assert.equal(read(true),'ArrowRight','following repeat');
standard.axes=[0,-.9];assert.equal(read(true),'ArrowUp','changing direction moves immediately');standard.buttons[15].pressed=true;assert.equal(read(true),'ArrowRight','D-pad wins over the stick');
assert.equal(read(false),null);assert.equal(read(true),null,'reopening needs neutral again');standard.axes=[0,0];standard.buttons[15].pressed=false;assert.equal(read(true),null);
const generic=pad('');generic.axes[0]=-1;pads=[pad('standard',false),generic,standard];assert.equal(read(true),null,'connected standard controller is preferred');
pads=[generic];assert.equal(read(true),'ArrowLeft','generic controller fallback');pads=[];assert.equal(read(true),null,'disconnect releases direction');

const catalogue=TOOLS.map(t=>t.id),positions=wheelPositions(catalogue);
assert.deepEqual(positions.empty,[1,1]);assert.deepEqual(catalogue.map(id=>positions[id]),[[1,0],[2,1],[1,2],[0,1]],'the existing four positions stay unchanged');
for(const [from,key,to] of [['empty','ArrowUp',catalogue[0]],['empty','ArrowRight',catalogue[1]],['empty','ArrowDown',catalogue[2]],['empty','ArrowLeft',catalogue[3]],[catalogue[0],'ArrowDown','empty']])assert.equal(wheelNext(from,key,catalogue,catalogue),to);
assert.equal(wheelNext('empty','ArrowUp',[],catalogue),'empty');assert.equal(wheelNext('empty','End',[],catalogue),'empty');assert.equal(wheelNext('empty','Escape',catalogue,catalogue),null);
assert.equal(wheelNext(catalogue[1],'Home',[catalogue[1]],catalogue),'empty');assert.equal(wheelNext('empty','ArrowUp',[catalogue[1]],catalogue),'empty','an absent rod is not offered');
const future=[...catalogue,'future-tool'],expanded=wheelPositions(future);assert.deepEqual(expanded['future-tool'],[0,0]);assert.equal(wheelNext('future-tool','ArrowRight',future,future),catalogue[0]);
const many=[...future,...Array.from({length:8},(_,i)=>`future-${i}`)],layout=wheelPositions(many);
assert.equal(new Set(Object.values(layout).map(p=>p.join(','))).size,many.length+1,'every tool has its own cell');
for(const id of many){assert(layout[id].every(Number.isInteger));assert.equal(wheelNext(id,'Home',many,many),'empty');}
console.log('review-menu-input: pocket edges, controller admission/repeat/disconnect, sparse and expanded wheel passed');
