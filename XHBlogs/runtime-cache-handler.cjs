/* Runtime-only ISR cache. Never imports build-time HTML or flattens scoped route keys. */
const entries=new Map();let total=0,epoch=0;
const MAX_BYTES=32*1024*1024,MAX_ITEM=8*1024*1024,MAX_ENTRIES=128;
const READING_RETENTION_MS = 30 * 60 * 1000;
const DEFAULT_RETENTION_MS = 5 * 60 * 1000;
function allowed(key){return /^\/route-cache\/APP_PAGE\/[a-f0-9]{64}\/\$(?:\/index|\/(?:posts|series|moments|projects|photowall|friends|about|music|timeline)(?:\/[^?#]*)?)$/.test(key);}
function size(value,seen=new Set()){
 if(value==null)return 0;if(typeof value==='string')return Buffer.byteLength(value);if(typeof value!=='object')return 8;
 if(seen.has(value))return 0;seen.add(value);if(Buffer.isBuffer(value)||ArrayBuffer.isView(value))return value.byteLength;
 if(value instanceof Map)return [...value].reduce((n,[k,v])=>n+size(k,seen)+size(v,seen),0);
 return Object.entries(value).reduce((n,[k,v])=>n+Buffer.byteLength(k)+size(v,seen),0);
}
function drop(key){const entry=entries.get(key);if(entry)total-=entry.bytes;entries.delete(key);}
module.exports=class RuntimeCacheHandler{
 constructor(){this.epoch=epoch;this.readEpochs=new Map();}
 async get(key){
  this.readEpochs.set(key,epoch);
  if(!allowed(key))return null;
  const entry=entries.get(key);if(!entry)return null;
  // Let ISR serve the retained response while refreshing it, even after quiet periods.
  const retention = /\/\$\/(?:posts|series)(?:\/|$)/.test(key) ? READING_RETENTION_MS : DEFAULT_RETENTION_MS;
  if(Date.now()-entry.lastModified>retention){drop(key);return null;}
  entries.delete(key);entries.set(key,entry);return {value:entry.value,lastModified:entry.lastModified,cacheControl:entry.cacheControl};
 }
 async set(key,data,ctx={}){
  if(!allowed(key)||data?.kind!=='APP_PAGE'||(this.readEpochs.get(key)??this.epoch)!==epoch)return;
  const headers=data.headers||{};
  if(Object.keys(headers).some(k=>k.toLowerCase()==='set-cookie')||data.status>=400||/private|no-store/i.test(headers['cache-control']||''))return;
  const bytes=size(data);if(bytes>MAX_ITEM)return;
  drop(key);entries.set(key,{value:data,lastModified:Date.now(),bytes,cacheControl:ctx.cacheControl});total+=bytes;
  while(entries.size>MAX_ENTRIES||total>MAX_BYTES)drop(entries.keys().next().value);
 }
 async revalidateTag(tags){
  epoch++;
  const list=Array.isArray(tags)?tags:[tags];
  // Unknown tags and root layout changes affect all public pages.
  if(!list.length||list.some(tag=>typeof tag!=='string'||!tag.startsWith('_N_T_/')||tag==='_N_T_/layout')){
   entries.clear();total=0;return;
  }
  const decode=path=>{try{return decodeURIComponent(path)}catch{return path}};
  const paths=list.map(t=>decode(t.slice('_N_T_'.length)));
  for(const key of entries.keys()){
   const path=decode(key.split('/$').pop());
   if(paths.some(p=>p.endsWith('/layout')?(path===p.slice(0,-7)||path.startsWith(p.slice(0,-6))):path===p||path==='/index'&&p==='/'))drop(key);
  }
 }
 resetRequestCache(){}
};
