import {remember} from "#sim/memories.ts";
import type {VillagerId} from "#sim/residents.ts";
import type {VillageStore} from "#save/store.ts";
import type {JellyCue} from "../jelly-sound.ts";

export const dropNotes=["Do","Mi","Sol","La"] as const;
export function ringDoor(notes:readonly number[],play:(cue:JellyCue)=>boolean){
  const timers=notes.map((note,i)=>setTimeout(()=>{
    const hz=[523.25,659.25,783.99,880][note]!;
    play({from:hz*1.03,to:hz,seconds:.24,gain:.027,wobble:4,wobbleDepth:.01});
  },i*275));
  return ()=>timers.forEach(clearTimeout);
}
export function signatureBook(store:VillageStore,play:(cue:JellyCue)=>boolean){
  let dialog:HTMLDialogElement|undefined,cancelSound:(()=>void)|undefined;
  function close(){cancelSound?.();dialog?.remove();dialog=undefined;}
  function open(resident?:VillagerId){
    close();
    dialog=document.createElement("dialog");dialog.className="biscuit-controls";
    dialog.setAttribute("aria-label",resident?"Atelier du confiseur":"Sonnette de ma maison");
    const heading=document.createElement("h2");heading.textContent=dialog.getAttribute("aria-label");
    const message=document.createElement("output");dialog.append(heading,message);
    function action(text:string,run:()=>void){const b=document.createElement("button");b.textContent=text;b.onclick=run;dialog!.append(b);}
    if(resident){
      const input=document.createElement("input");input.type="text";input.maxLength=24;input.value="MERCI";input.setAttribute("aria-label","Mot en gelée");dialog.append(input);
      action("Offrir mon mot",()=>{
        const word=input.value.trim().normalize("NFC");if(!word||/\p{Cc}/u.test(word))return;
        store.change(s=>remember(s,resident,"word",word));message.textContent="Mot offert · "+word;
      });
      const form=document.createElement("fieldset"),legend=document.createElement("legend");
      legend.textContent="Cachet du confiseur";form.append(legend);
      const choice=(caption:string,values:string[])=>{
        const label=document.createElement("label"),select=document.createElement("select");
        label.textContent=caption+" ";for(const value of values)select.add(new Option(value,value));
        label.append(select);form.append(label);return select;
      };
      const shape=choice("Dessin",["Étoile","Feuille","Spirale"]),glaze=choice("Glaçage",["Cacao","Fraise","Menthe"]);
      dialog.append(form);
      const cookie=document.createElement("button");cookie.type="button";cookie.className="signature-cookie";
      cookie.setAttribute("aria-label","Presser le cachet sur le biscuit");cookie.textContent="Presser";
      const reset=()=>{cookie.textContent="Presser";delete cookie.dataset.glaze;};
      shape.onchange=glaze.onchange=reset;
      cookie.onclick=()=>{
        const value=shape.value+" · "+glaze.value;
        store.change(s=>remember(s,resident,"stamp",value));
        cookie.textContent=({"Étoile":"★","Feuille":"❧","Spirale":"◎"})[shape.value]??"★";
        cookie.dataset.glaze=glaze.value;
        message.textContent="Biscuit offert · "+value;
      };
      dialog.append(cookie);
    }else{
      let notes:number[]=[];
      const show=()=>{message.textContent=notes.map(n=>dropNotes[n]).join(" · ")||"Choisis trois gouttes.";};
      dropNotes.forEach((name,i)=>action(name,()=>{
        if(notes.length===3)notes=[];notes.push(i);cancelSound?.();cancelSound=ringDoor([i],play);show();
      }));
      action("Écouter",()=>{cancelSound?.();cancelSound=ringDoor(notes,play);show();});
      action("Installer la sonnette",()=>{
        if(notes.length!==3){message.textContent="Il faut trois notes pour installer la sonnette.";return;}
        store.change(s=>{if(s.address)s.address.chime=[...notes];});
        message.textContent="Sonnette installée · "+notes.map(n=>dropNotes[n]).join(" · ");
      });
      notes=[...(store.snapshot.address?.chime??[])];show();
    }
    action("Fermer",close);dialog.addEventListener("cancel",e=>{e.preventDefault();close();});
    document.body.append(dialog);dialog.showModal();
  }
  return {open,close};
}
