import * as THREE from "three/webgpu";
import type { SceneDocument } from "../app/types.ts";
import type { CausticField } from "./caustics.ts";
export class SceneLighting {
  readonly light=new THREE.DirectionalLight(0xeef2f8,1);
  readonly rim=new THREE.DirectionalLight(0xd7e4ff,.26);
  readonly target=new THREE.Object3D();
  constructor(private readonly scene:THREE.Scene,private readonly caustics:CausticField){
    this.light.target=this.target;this.light.castShadow=true;
    this.light.shadow.mapSize.set(512,512);this.light.shadow.intensity=.14;
    this.light.shadow.bias=-.0001;this.light.shadow.normalBias=.0002;
    Object.assign(this.light.shadow.camera,{left:-.6,right:.6,top:.6,bottom:-.6,near:.01,far:2});
    this.light.shadow.camera.updateProjectionMatrix();this.light.shadow.autoUpdate=false;
    this.rim.target=this.target;this.rim.castShadow=false;
    scene.add(this.light,this.rim,this.target);
  }
  invalidateShadow():void{this.light.shadow.needsUpdate=true;}
  apply(settings:SceneDocument["light"]):void{
    const az=THREE.MathUtils.degToRad(settings.azimuth),el=THREE.MathUtils.degToRad(settings.elevation);
    this.light.position.set(Math.sin(az)*Math.cos(el)*.7,Math.sin(el)*.7,Math.cos(az)*Math.cos(el)*.7);
    this.light.intensity=settings.intensity;
    const back=az+Math.PI;
    this.rim.position.set(Math.sin(back)*Math.cos(el*.45)*.75,Math.max(.12,Math.sin(el)*.32),Math.cos(back)*Math.cos(el)*.75);
    this.rim.intensity=settings.preset==="back"?0.06:settings.preset==="side"?0.18:0.26;
    this.caustics.setLight(this.light.position,this.target.position,settings.intensity);
    this.scene.environmentIntensity=settings.preset==="back"?.65:settings.preset==="side"?.75:.88;
    this.scene.environmentRotation.y=az;this.invalidateShadow();
  }
  dispose():void{this.scene.remove(this.light,this.rim,this.target);this.light.dispose();this.rim.dispose();}
}
