/** Bounded per-process cache; pending entries are never evicted into duplicate upstream work. */
export function createMusicCache<T>(load:(id:string)=>Promise<T>, options:{maxEntries?:number;ttlMs?:number;errorTtlMs?:number;isError:(value:T)=>boolean}) {
 const entries=new Map<string,{expires:number;promise:Promise<T>}>();
 const max=options.maxEntries??256;
 return { async get(id:string):Promise<T> {
  const now=Date.now(),cached=entries.get(id);
  if(cached&&cached.expires>now)return cached.promise;
  for(const [key,value] of entries)if(value.expires<=now)entries.delete(key);
  if(entries.size>=max){
   const settled=[...entries].find(([,value])=>value.expires!==Infinity);
   if(settled)entries.delete(settled[0]);
   else throw new Error('music_busy');
  }
  const entry={expires:Infinity,promise:null as unknown as Promise<T>};
  entry.promise=Promise.resolve().then(()=>load(id)).then(value=>{
   entry.expires=Date.now()+(options.isError(value)?options.errorTtlMs??15000:options.ttlMs??300000);
   return value;
  },error=>{entries.delete(id);throw error;});
  entries.set(id,entry);return entry.promise;
 },get size(){return entries.size;}};
}
