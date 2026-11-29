import * as T from "three/webgpu";

/** Rounded, glazed lettering sampled from the browser's own Unicode font. Local coordinates span one unit. */
export class JellyInscription{
  readonly group=new T.Group();
  private shape=new T.SphereGeometry(1,7,5);
  private material=new T.MeshPhysicalMaterial({color:"#ac4567",roughness:.24,clearcoat:1,transmission:.15,thickness:.08});
  private letters?:T.InstancedMesh;
  private value="";
  set(word:string,tint:string){
    this.material.color.set(tint);if(this.value===word)return;this.value=word;
    if(this.letters){this.letters.removeFromParent();this.letters.dispose();this.letters=undefined;}
    if(!word)return;
    const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true})!;
    ctx.font="bold 19px system-ui";canvas.width=Math.min(320,Math.ceil(ctx.measureText(word).width)+4);canvas.height=26;
    ctx.font="bold 19px system-ui";ctx.textBaseline="middle";ctx.fillText(word,2,13,Math.max(1,canvas.width-4));
    const alpha=ctx.getImageData(0,0,canvas.width,canvas.height).data,points=[];
    for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++)if(alpha[(y*canvas.width+x)*4+3]!>90)points.push([x,y]);
    const mesh=new T.InstancedMesh(this.shape,this.material,points.length),dummy=new T.Object3D();
    const scale=1/Math.max(70,canvas.width);
    points.forEach(([x,y],i)=>{
      dummy.position.set((x!-canvas.width/2)*scale,(13-y!)*scale,0);dummy.scale.set(.84*scale,.84*scale,1.25*scale);
      dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
    });
    this.letters=mesh;this.group.add(mesh);
  }
  dispose(){this.group.removeFromParent();this.letters?.dispose();this.shape.dispose();this.material.dispose();}
}
