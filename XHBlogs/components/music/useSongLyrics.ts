import {useEffect,useRef,useState} from 'react';
import {parseLyrics,type LyricLine} from '@/lib/lyrics';

const EMPTY:LyricLine[]=[];
type Result={key:string;lines:LyricLine[];failed?:boolean};

// A small player-local cache survives client-side navigation, never a page reload.
export function useSongLyrics(key:string,requested:boolean){
 const recent=useRef(new Map<string,LyricLine[]>());
 const [result,setResult]=useState<Result>({key:'',lines:EMPTY});
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
   if(!requested||!key)return;
   const cached=recent.current.get(key);
   if(cached){setResult({key,lines:cached});return;}
   const controller=new AbortController();
   let active=true;
   const timeout=setTimeout(()=>controller.abort(),9000);
   fetch(key,{signal:controller.signal}).then(async response=>{
     if(!response.ok)throw Error('lyrics unavailable');
     const data=await response.json();
     if(!active)return;
     const lines=parseLyrics(typeof data.lrc==='string'?data.lrc:'');
     recent.current.set(key,lines);
     if(recent.current.size>6)recent.current.delete(recent.current.keys().next().value!);
     setResult({key,lines});
   }).catch(()=>{if(active)setResult({key,lines:EMPTY,failed:true})}).finally(()=>clearTimeout(timeout));
   return ()=>{active=false;clearTimeout(timeout);controller.abort()};
 },[key,requested,retry]);
 const current=result.key===key?result:undefined;
 return {
   lines:current?.lines||EMPTY,
   waiting:Boolean(key&&requested&&!current),
   failed:Boolean(key&&current?.failed),
   retry:()=>{setResult({key:'',lines:EMPTY});setRetry(value=>value+1)},
 };
}
