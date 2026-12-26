/** Bounded, content-keyed work sharing; safe in both the server and editor preview. */
export class AsyncRenderCache {
 private entries=new Map<string,{promise:Promise<string>;bytes:number}>();
 private bytes=0;
 constructor(private maxEntries=24,private maxBytes=8*1024*1024){}
 clear(){this.entries.clear();this.bytes=0;}
 private trim(){while(this.entries.size>this.maxEntries||this.bytes>this.maxBytes){const key=this.entries.keys().next().value;if(key===undefined)break;this.bytes-=this.entries.get(key)!.bytes;this.entries.delete(key);}}
 get(key:string,render:()=>Promise<string>):Promise<string>{
  const existing=this.entries.get(key);
  if(existing){this.entries.delete(key);this.entries.set(key,existing);return existing.promise;}
  if(key.length*2>this.maxBytes)return render();
  const entry={promise:Promise.resolve(''),bytes:key.length*2};
  entry.promise=Promise.resolve().then(render).then(value=>{
   if(this.entries.get(key)===entry){entry.bytes+=value.length*2;this.bytes+=value.length*2;this.trim();}return value;
  },error=>{if(this.entries.get(key)===entry){this.bytes-=entry.bytes;this.entries.delete(key);}throw error;});
  this.entries.set(key,entry);this.bytes+=entry.bytes;this.trim();return entry.promise;
 }
}
export const markdownRenderCache=new AsyncRenderCache();
