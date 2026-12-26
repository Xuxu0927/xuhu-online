'use client';
import {formatArticleDate} from '@/lib/dates';
import Link from 'next/link';
import {Search,X} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import type {Match} from '@/lib/public-search';
function Highlight({value,q}:{value:string;q:string}){
 const i=value.toLowerCase().indexOf(q.toLowerCase());
 if(!q||i<0)return value;
 return <>{value.slice(0,i)}<mark className="rounded bg-amber-200 text-slate-900">{value.slice(i,i+q.length)}</mark>{value.slice(i+q.length)}</>;
}

export function usePublicSearch(query:string,series?:string){
 const [results,setResults]=useState<Match[]>([]),[status,setStatus]=useState('');
 const q=query.trim();
 useEffect(()=>{
  setResults([]);
  if(!q){setStatus('');return;}
  const controller=new AbortController();
  setStatus('搜索中…');
  const timer=setTimeout(async()=>{
   try{
    const params=new URLSearchParams({q});
    if(series!==undefined)params.set('series',series);
    const response=await fetch('/api/search?'+params.toString(),{signal:controller.signal});
    if(!response.ok)throw Error();
    const list:Match[]=await response.json();
    if(!controller.signal.aborted){setResults(list);setStatus(list.length?'':'没有找到相关内容');}
   }catch{if(!controller.signal.aborted)setStatus('搜索失败，请重试');}
  },220);
  return()=>{controller.abort();clearTimeout(timer);};
 },[q,series]);
 return {results,status,q};
}

export function SearchResults({query,series,onChoose}:{query:string;series?:string;onChoose?:()=>void}){
 const {q,results,status}=usePublicSearch(query,series);
 return <>
  {status&&<p role="status" className="py-5 text-center">{status}</p>}
  {results.map(r=><Link key={r.href} prefetch={false} href={r.href} onClick={onChoose}
   className="block rounded-xl p-3 hover:bg-indigo-400/10 focus:bg-indigo-400/10 break-words">
   <small className="text-indigo-700 dark:text-indigo-300">{r.kind}</small>
   {r.date&&<time className="date-time float-right text-xs">{formatArticleDate(r.date)}</time>}
   <h3 className="font-bold"><Highlight value={r.title} q={q}/>{r.section&&<> › <Highlight value={r.section} q={q}/></>}</h3>
   {r.snippet&&<p className="text-sm opacity-80 line-clamp-2"><Highlight value={r.snippet} q={q}/></p>}
  </Link>)}
 </>;
}

export default function SearchBar({shortcutOnly=false}:{shortcutOnly?:boolean}){
 const [query,setQuery]=useState('');
 const box=useRef<HTMLDialogElement>(null),field=useRef<HTMLInputElement>(null);
 const open=()=>{box.current?.showModal();field.current?.focus()};
 useEffect(()=>{
  function key(e:KeyboardEvent){if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();open()}}
  window.addEventListener('keydown',key);
  window.addEventListener('xh:search',open);
  return()=>{window.removeEventListener('keydown',key);window.removeEventListener('xh:search',open);};
 },[]);
 return <>
 {!shortcutOnly&&<button type="button" onClick={open} className="flex gap-3 items-center text-left w-full max-w-2xl mx-auto mb-10 px-5 py-4 bg-white/50 dark:bg-slate-800/50 backdrop-blur-xl border border-white/40 dark:border-white/10 rounded-3xl shadow-xl text-slate-600 dark:text-slate-300 text-lg"><Search size={19}/>搜索全站<kbd className="hidden sm:block ml-auto text-sm">Ctrl K</kbd></button>}
 <dialog ref={box} aria-label="全站搜索" onClick={e=>{if(e.target===box.current)box.current.close()}} onClose={()=>setQuery('')} className="m-auto mt-[12dvh] w-[92vw] max-w-2xl max-h-[74dvh] rounded-3xl bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-2xl backdrop:bg-slate-950/45 backdrop:backdrop-blur-sm">
 <div className="p-4"><div className="flex items-center gap-3 border-b border-slate-400/20 pb-3"><Search size={20}/><input ref={field} type="search" aria-label="搜索全站" maxLength={100} placeholder="搜索文章、专栏、正文、项目和说说" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing)box.current?.querySelector('a')?.click()}} className="w-full min-w-0 bg-transparent outline-none"/><button aria-label="关闭搜索" onClick={()=>box.current?.close()}><X size={20}/></button></div>
 <SearchResults query={query} onChoose={()=>box.current?.close()}/>
 </div></dialog></>
}
