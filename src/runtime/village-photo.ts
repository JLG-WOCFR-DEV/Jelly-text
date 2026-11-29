import type {PerspectiveCamera} from "three/webgpu";
import type {JellyApp} from "../app/index.ts";

export function photoMode(camera:PerspectiveCamera,app:()=>JellyApp,pose:(kind:"tickle"|"poke"|"eat")=>void) {
  let exit:(()=>void)|undefined;
  function open(){
    exit?.();
    const dialog=document.createElement("dialog");
    dialog.className="village-photo";
    dialog.setAttribute("aria-label","Cadrer la photo");
    const previous=camera.view?{...camera.view}:null;
    const status=document.createElement("output");
    function slider(name:string,min:number,max:number,value:number){
      const label=document.createElement("label"),input=document.createElement("input");
      label.textContent=name;input.type="range";input.min=String(min);input.max=String(max);input.value=String(value);
      label.append(input);dialog.append(label);input.oninput=frame;
      return input;
    }
    function frame(){
      const zoom=Number(scale.value)/100,w=1000*camera.aspect,h=1000;
      const width=w/zoom,height=h/zoom;
      camera.setViewOffset(w,h,(w-width)*Number(x.value)/100,(h-height)*Number(y.value)/100,width,height);
    }
    const scale=slider("Zoom",100,250,150),x=slider("Horizontal",0,100,50),y=slider("Vertical",0,100,50);
    function button(name:string,action:()=>void){
      const b=document.createElement("button");b.textContent=name;b.onclick=action;dialog.append(b);return b;
    }
    button("Sourire",()=>pose("tickle"));button("Surprise",()=>pose("poke"));button("Gourmandise",()=>pose("eat"));
    const save=button("Enregistrer le PNG",async()=>{
      save.disabled=true;
      try{
        const result=await app().dispatch({type:"exportImage",size:1080,ratio:camera.aspect});
        if(!result.ok)throw new Error(result.message);
        const data=result.data as {blob?:Blob}|undefined;
        if(!data?.blob)throw new Error("Image indisponible.");
        const url=URL.createObjectURL(data.blob),link=document.createElement("a");
        link.href=url;link.download="jelly-world.png";link.click();
        setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent="Photo enregistrée.";
      }catch(error){status.textContent=String(error);}finally{save.disabled=false;}
    });
    button("Revenir au village",()=>dialog.close());dialog.append(status);
    function close(){
      camera.view=previous;camera.updateProjectionMatrix();
      dialog.remove();exit=undefined;
    }
    dialog.addEventListener("close",close,{once:true});
    exit=close;document.body.append(dialog);dialog.showModal();frame();
  }
  return {open,dispose:()=>exit?.()};
}
