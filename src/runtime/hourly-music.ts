import type {JellyCue} from "../jelly-sound.ts";

const scales=[[0,2,4,7,9],[0,3,5,7,10],[0,2,5,7,10],[0,2,4,7,11]];
const phrases=[
  [0,2,1,3],[0,1,3,2],[2,1,0,3],[0,3,2,1],[1,0,3,4],[0,2,3,4],
  [0,1,2,4],[1,2,4,3],[0,4,2,1],[2,3,1,0],[0,3,4,2],[3,1,2,0],
  [0,4,3,1],[2,1,3,0],[1,4,2,3],[0,2,4,1],[4,3,2,0],[1,3,4,2],
  [0,3,1,4],[3,2,1,0],[0,1,4,2],[2,4,1,0],[1,2,0,3],[0,3,1,0],
];
export function hourlyMusic(play:(cue:JellyCue)=>boolean){
  let next=0,note=0;
  return (now:number,hour:number,rain:boolean,volume:number,active:boolean)=>{
    if(!active||volume<=0){next=now;note=0;return;}
    if(now<next&&next-now<10)return;
    const h=((Math.floor(hour)%24)+24)%24,phrase=phrases[h]!,scale=scales[Math.floor(h/6)]!;
    const root=([48,55,60,53] as const)[Math.floor(h/6)]!;
    const midi=root+scale[phrase[note]!]!+(rain?-5:0);
    const hz=440*2**((midi-69)/12);
    play({from:hz,to:hz,seconds:rain?.52:.38,gain:volume*(rain?.30:.46),wobble:3,wobbleDepth:.007});
    note=(note+1)%phrase.length;next=now+(note===0?5+h%3:.48+h%4*.08);
  };
}
