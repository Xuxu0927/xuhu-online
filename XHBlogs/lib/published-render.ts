import {createHash,randomUUID} from 'node:crypto';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {prepareMarkdown} from './prepare-markdown';
import {markdownRenderCache} from './render-cache';
import {renderUncached} from './markdown';

// Bump when changing the server renderer, sanitization rules or image rewrite rules.
// This private directory is recreated with each release, outside public/ and uploads/.
const revision='article-v1';
const directory=()=>path.join(/* turbopackIgnore: true */ process.cwd(),'.next','cache','published');
const fileLimit=8*1024*1024;
let pending=Promise.resolve();
let warned=false;

async function trim(folder:string){
 const entries=[];
 for(const entry of await fs.readdir(folder)){
  if(!/^[a-f0-9]{64}\.html$/.test(entry))continue;
  const file=path.join(folder,entry);
  const stat=await fs.stat(file).catch(()=>null);
  if(stat)entries.push({file,size:stat.size,time:stat.mtimeMs});
 }
 entries.sort((a,b)=>b.time-a.time);
 let total=0;
 for(const [i,item] of entries.entries()){
  if(i>=96||total+item.size>48*1024*1024)await fs.unlink(item.file).catch(()=>{});
  else total+=item.size;
 }
}

export function renderPublished(source:string,title:string,folder=directory()){
 const hash=createHash('sha256').update(JSON.stringify([revision,title,source])).digest('hex');
 const start=performance.now();
 let layer='memory';
 const html=markdownRenderCache.get('published:'+folder+':'+hash,async()=>{
  const target=path.join(folder,hash+'.html');
  try{
   const cached=await fs.readFile(target,'utf8');
   if(cached){layer='disk';return cached;}
  }catch{/* Disk caching is optional. */}
  layer='render';
  // Serialize only misses. Other readers can still use either cache.
  const job=pending.then(async()=>{
   const value=await renderUncached(prepareMarkdown(source,title));
   if(Buffer.byteLength(value)>fileLimit||!value)return value;
   const temporary=target+'.'+randomUUID()+'.tmp';
   try{
    await fs.mkdir(folder,{recursive:true});
    await fs.writeFile(temporary,value,{flag:'wx',mode:0o600});
    await fs.rename(temporary,target);
    await trim(folder);
   }catch{
    await fs.unlink(temporary).catch(()=>{});
    if(!warned){console.warn('Published HTML cache unavailable, using memory only');warned=true;}
   }
   return value;
  });
  pending=job.then(()=>{},()=>{});
  return job;
 });
 return html.then(value=>{
  const elapsed=Math.round(performance.now()-start);
  if(layer!=='memory'||elapsed>=100)console.info('[article-render]',layer,elapsed+'ms');
  return value;
 });
}
