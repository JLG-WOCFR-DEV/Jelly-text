import {createHash} from "node:crypto";
import {readFileSync,readdirSync} from "node:fs";
import {join} from "node:path";

export function offlineBuild() {
  return {name:"jelly-world-offline",apply:"build",enforce:"post",
    generateBundle(_,bundle){
      const hash=createHash("sha256"),files=new Set(Object.keys(bundle));
      for(const [name,entry] of Object.entries(bundle)){
        hash.update(name);
        hash.update(entry.type==="chunk"?entry.code:entry.source);
      }
      function publicFiles(dir){
        for(const file of readdirSync(join("public",dir),{withFileTypes:true})){
          const name=join(dir,file.name);
          if(file.isDirectory())publicFiles(name);
          else if(file.isFile()&&!file.name.startsWith(".")){files.add(name);hash.update(name);hash.update(readFileSync(join("public",name)));}
        }
      }
      publicFiles("");
      const version=hash.digest("hex").slice(0,20);
      this.emitFile({type:"asset",fileName:"sw.js",source:`
const root=new URL("./",self.location.href);
const prefix="jelly-world:"+root.pathname+":";
const version=prefix+"${version}";
const files=${JSON.stringify([...files])}.map(name=>new URL(name,root).href);
const urls=new Set(files);
self.addEventListener("install",event=>event.waitUntil((async()=>{
  const cache=await caches.open(version);
  try{
    for(let i=0;i<files.length;i+=8)await cache.addAll(files.slice(i,i+8).map(url=>new Request(url,{cache:"reload"})));
  }catch(error){await caches.delete(version);throw error;}
})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==version)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener("fetch",event=>{
  const req=event.request;
  if(req.method!=="GET")return;
  const u=new URL(req.url);if(u.origin!==root.origin)return;
  u.search="";if(u.pathname.endsWith("/"))u.pathname+="index.html";
  if(!urls.has(u.href))return;
  event.respondWith(caches.open(version).then(async c=>(await c.match(u.href))??fetch(req)));
});
`});
    }};
}
