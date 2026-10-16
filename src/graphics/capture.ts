import * as THREE from "three/webgpu";
import { checkAbort } from "../services/comparison.ts";

export function exportDimensions(size:1080|2160,ratio:number):{width:number;height:number}{
  if(![1080,2160].includes(size)||!Number.isFinite(ratio)||ratio<.25||ratio>4)throw new Error("Dimensions d’export invalides.");
  return ratio>=1?{width:size,height:Math.round(size/ratio)}:{width:Math.round(size*ratio),height:size};
}
/** The caller freezes simulation. Only the dedicated canvas is encoded, including its background. */
export async function capturePng(renderer:THREE.WebGPURenderer,camera:THREE.PerspectiveCamera,render:()=>void,width:number,height:number,signal:AbortSignal):Promise<Blob>{
  checkAbort(signal);
  if (![width,height].every(value=>Number.isSafeInteger(value)&&value>0)) throw new Error("Les dimensions de capture doivent être des entiers strictement positifs.");
  const device=(renderer.backend as unknown as {device:GPUDevice}).device;
  if(Math.max(width,height)>device.limits.maxTextureDimension2D||width*height>16_000_000)throw new Error("Cette taille dépasse le budget de capture du périphérique.");
  const oldSize=renderer.getSize(new THREE.Vector2()),oldDpr=renderer.getPixelRatio(),oldAspect=camera.aspect,target=renderer.getRenderTarget();
  try{
    renderer.setRenderTarget(null);renderer.setPixelRatio(1);renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();
    render();
    const blob=await new Promise<Blob>((resolve,reject)=>renderer.domElement.toBlob(b=>b?resolve(b):reject(new Error("L’image n’a pas pu être encodée.")),"image/png"));
    checkAbort(signal);if(!blob.size)throw new Error("L’image produite est vide.");return blob;
  }finally{renderer.setPixelRatio(oldDpr);renderer.setSize(oldSize.x,oldSize.y,false);renderer.setRenderTarget(target);camera.aspect=oldAspect;camera.updateProjectionMatrix();}
}

export const pngUrl=(blob:Blob):Promise<string>=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(r.error);r.readAsDataURL(blob);});
