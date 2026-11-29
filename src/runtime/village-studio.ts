import {JELLY_FLAVORS} from "../flavors.ts";
import {decodeShareLink,encodeShareLink} from "../services/share-link.ts";
import type {SceneDocument} from "../app/types.ts";
import type {VillageStore} from "#save/store.ts";

export function studioBridge(store:VillageStore,document:()=>Readonly<SceneDocument>){
  const dialog=window.document.createElement("dialog");dialog.className="biscuit-controls";dialog.setAttribute("aria-label","Studio Jelly Text");
  const label=window.document.createElement("label");label.textContent="Lien de composition du Studio";
  const field=window.document.createElement("input");field.type="url";label.append(field);
  const info=window.document.createElement("output");
  const button=(name:string,action:()=>void)=>{
    const b=window.document.createElement("button");b.textContent=name;b.onclick=action;return b;
  };
  const install=button("Poser le mot sur ma plaque",async()=>{
    try{
      if(!store.snapshot.address)throw Error("Choisis d’abord ta maison dans Mon adresse.");
      const source=await decodeShareLink(new URL(field.value.trim(),location.href).hash);
      const letters=source.objects.filter(o=>!o.prop&&!o.mascot&&o.char!=="blob").sort((a,b)=>a.position[0]-b.position[0]);
      const word=letters.map(o=>o.char).join("").trim().normalize("NFC");
      if(!word||word.length>24||/\p{Cc}/u.test(word))throw Error("Choisis une composition de 1 à 24 caractères.");
      store.change(s=>{if(s.address)s.address.inscription=word;});
      info.textContent="Plaque installée · "+word;
    }catch(e){info.textContent=e instanceof Error?e.message:String(e);}
  });
  const motif=button("Appliquer comme motif de façade",async()=>{
    try{
      if(!store.snapshot.address)throw Error("Choisis d’abord ta maison dans Mon adresse.");
      const scene=await decodeShareLink(new URL(field.value.trim(),location.href).hash),objects=scene.objects.filter(o=>!o.villager);
      if(!objects.length||objects.length>64)throw Error("Le motif doit comporter entre 1 et 64 éléments.");
      const xs=objects.map(o=>o.position[0]),ys=objects.map(o=>o.position[1]-o.position[2]*.5);
      const mid=(v:number[])=>(Math.min(...v)+Math.max(...v))/2,ox=mid(xs),oy=mid(ys);
      const span=Math.max(.05,...xs.map(x=>Math.abs(x-ox)),...ys.map(y=>Math.abs(y-oy)));
      const dots=objects.map((o,i)=>({x:(xs[i]!-ox)/span,y:(ys[i]!-oy)/span,color:JELLY_FLAVORS[o.flavor].surface}));
      store.change(s=>{if(s.address)s.address.motif=dots;});info.textContent="Motif installé sur la façade.";
    }catch(e){info.textContent=e instanceof Error?e.message:String(e);}
  });
  const studio=button("Ouvrir la scène du village dans le Studio",async()=>{
    try{const target=new URL("./apps/studio/",location.href);
      const link=await encodeShareLink(structuredClone(document()),target);
      location.assign(link);
    }catch(e){info.textContent=e instanceof Error?e.message:String(e);}
  });
  const close=button("Fermer",()=>dialog.close());
  dialog.append(label,install,motif,studio,info,close);
  dialog.onclose=()=>dialog.remove();window.document.body.append(dialog);dialog.showModal();
}
