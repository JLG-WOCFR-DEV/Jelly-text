export const glazes={fraise:"#ed8597",citron:"#eccb65",menthe:"#87caa7",cassis:"#a791cd",cacao:"#ac805f"} as const;
export function glazeOf(id:string){
  for(const [name,color] of Object.entries(glazes))
    if(id.endsWith(name))return {model:id.slice(0,-name.length),color};
  return {model:id,color:undefined};
}
