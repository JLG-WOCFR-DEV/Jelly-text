import {startVideoRecording} from '../src/services/video.ts';
let received=null,trackStopped=false;
class Recorder {
 static isTypeSupported(){return true;}
 state='inactive';ondataavailable=null;onstop=null;onerror=null;
 constructor(_stream,options){received=options;this.mimeType=options.mimeType;}
 start(){this.state='recording';}
 stop(){this.state='inactive';this.ondataavailable?.({data:new Blob(['video'],{type:'video/webm'})});this.onstop?.();}
}
const recording=startVideoRecording({captureStream:()=>({getTracks:()=>[{stop(){trackStopped=true;}}]})},{videoBitsPerSecond:3_000_000},{MediaRecorder:Recorder,setTimeout:()=>0,clearTimeout:()=>{}});
await recording.stop();
if(received.videoBitsPerSecond!==6_000_000||!trackStopped)throw new Error('Le diagnostic attendu du service vidéo doit être relu.');
console.log(JSON.stringify({requestedBitsPerSecond:3_000_000,receivedBitsPerSecond:received.videoBitsPerSecond,optionSupported:false,trackStopped,blocked:'startVideoRecording ignore videoBitsPerSecond et fixe 6 Mbit/s. video.ts est en lecture seule ; arrêt du lot 4.'},null,2));
