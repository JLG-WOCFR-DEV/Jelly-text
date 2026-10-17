import {spawnSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const base=process.argv[2],out=process.argv[3];if(!base||!out)throw new Error('URL et répertoire requis');
await mkdir(out,{recursive:true});const results=[];
for(const subject of ['ergonomie','play-first','salon-basin','chimere','video-chimera']){
 const start=Date.now(),result=spawnSync(process.execPath,[`scripts/review-${subject}.mjs`,base,join(out,subject)],{encoding:'utf8',timeout:240000});
 await writeFile(join(out,subject+'.log'),(result.stdout??'')+(result.stderr??''));
 results.push({subject,code:result.status,seconds:(Date.now()-start)/1000,error:result.error?.message});
 console.log(JSON.stringify(results.at(-1)));
}
await writeFile(join(out,'results.json'),JSON.stringify(results,null,2));
if(results.some(r=>r.code!==0))process.exitCode=1;
