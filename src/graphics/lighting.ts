import * as THREE from "three/webgpu";
import type { SceneDocument } from "../app/types.ts";
import type { CausticField } from "./caustics.ts";
export class SceneLighting {
  readonly light=new THREE.DirectionalLight(0xfff6e7,1);
  readonly target=new THREE.Object3D();
  constructor(private readonly scene:THREE.Scene,private readonly caustics:CausticField){
    this.light.target=this.target;this.light.castShadow=true;
    this.light.shadow.mapSize.set(512,512);this.light.shadow.intensity=.22;
    this.light.shadow.bias=-.0001;this.light.shadow.normalBias=.0002;
    Object.assign(this.light.shadow.camera,{left:-.6,right:.6,top:.6,bottom:-.6,near:.01,far:2});
    this.light.shadow.camera.updateProjectionMatrix();this.light.shadow.autoUpdate=false;
    scene.add(this.light,this.target);
  }
  invalidateShadow():void{this.light.shadow.needsUpdate=true;}
  apply(settings:SceneDocument["light"]):void{
    const az=THREE.MathUtils.degToRad(settings.azimuth),el=THREE.MathUtils.degToRad(settings.elevation);
    this.light.position.set(Math.sin(az)*Math.cos(el)*.7,Math.sin(el)*.7,Math.cos(az)*Math.cos(el)*.7);
    this.light.intensity=settings.intensity;this.caustics.setLight(this.light.position,this.target.position,settings.intensity);
    this.scene.environmentIntensity=settings.preset==="back"?.65:settings.preset==="side"?.75:.85;
    this.scene.environmentRotation.y=az;this.invalidateShadow();
  }
  dispose():void{this.scene.remove(this.light,this.target);this.light.dispose();}
}
