export type ReadingSpot={sectionId?:string;sectionTitle?:string;paragraph?:number;fraction?:number};
export type ReadingEntry=ReadingSpot&{title:string;progress:number;position:number;saved:boolean;updated:number;done:boolean};
export type Shelf=Record<string,ReadingEntry>;
const key='xh-reading-v1';
export function shelf():Shelf{
 try{const values=JSON.parse(localStorage.getItem(key)||'{}');return Object.fromEntries(Object.entries<ReadingEntry>(values).filter(([path,v])=>/^\/(posts|series)\//.test(path)&&typeof v?.title==='string'&&Number.isFinite(v.progress)))}catch{return {}}
}
export function updateShelf(path:string,title:string,patch:Partial<ReadingEntry>){
 const entries=shelf();
 entries[path]={...{saved:false,done:false,position:0,progress:0},...entries[path],title,updated:Date.now(),...patch};
 const recent=Object.entries(entries).sort((a,b)=>b[1].updated-a[1].updated);
 try{localStorage.setItem(key,JSON.stringify(Object.fromEntries(recent.filter(([,v],i)=>i<300||v.saved))))}catch{return false}
 return true;
}
export function resetReading(path:string,title:string){
 return updateShelf(path,title,{position:0,progress:0,done:false,sectionId:undefined,sectionTitle:undefined,paragraph:undefined,fraction:undefined});
}
