export type MediaRef={category:string;id:string;label:string;section:'articles'|'moments'|'about'|'settings'|'music'|'albums'|'friends'|'drafts'|'projects'|'series'};
export type MediaItem={id:string;source:'upload'|'builtin'|'external';url:string;name:string;width:number|null;height:number|null;size:number|null;categories:string[];tags:string[];refs:MediaRef[];used:boolean;thumbnail:string;recycledAt?:string};
export function fullMediaUrl(url:string,configured:unknown,origin:string):string{
 let base=origin;
 if(typeof configured==='string')try{const parsed=new URL(configured);if(['http:','https:'].includes(parsed.protocol)&&!parsed.username&&!parsed.password&&!/^(localhost|127\.|0\.|\[?::1\]?|.*\.localhost$)/i.test(parsed.hostname))base=parsed.origin;}catch{}
 try{const parsed=new URL(url,base);return ['http:','https:'].includes(parsed.protocol)?parsed.href:'';}catch{return '';}
}
export function relativeMediaUrl(item:MediaItem):string{
 if(item.source==='external')return item.url;
 try{const parsed=new URL(item.url,'http://local.invalid');return parsed.pathname+parsed.search+parsed.hash;}catch{return item.url;}
}
export function canRecycle(item:MediaItem):boolean{return item.source==='upload'&&!item.used&&!item.recycledAt;}
export function mediaSize(size:number|null):string{if(size===null)return '大小未知';return size<1024?`${size} B`:size<1024*1024?`${(size/1024).toFixed(1)} KB`:`${(size/1024/1024).toFixed(1)} MB`;}
export async function copyMediaText(value:string):Promise<boolean>{
 if(window.isSecureContext&&navigator.clipboard)try{await navigator.clipboard.writeText(value);return true;}catch{}
 const previous=document.activeElement as HTMLElement|null,input=document.createElement('textarea');input.value=value;input.readOnly=true;input.style.cssText='position:fixed;left:-9999px;top:0;opacity:0';document.body.append(input);input.focus();input.select();
 try{return document.execCommand('copy');}catch{return false;}finally{input.remove();previous?.focus({preventScroll:true});}
}
