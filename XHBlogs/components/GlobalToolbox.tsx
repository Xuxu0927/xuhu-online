'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {usePathname} from 'next/navigation';
import {ArrowUp,BookOpen,Minus,Plus,RotateCcw,X} from 'lucide-react';
import {FontSelector} from './FontPreference';
import {useSiteConfig} from './SiteConfigProvider';
const STORAGE_KEY='blog-reading-scale';
const EQUATION_KEY='xh-equation-offset';
const control='rounded-lg px-3 py-2 hover:bg-indigo-500/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:opacity-40';

function SizeControl({label,value,min,max,step,initial,onChange,children}:{
 label:string; value:number; min:number; max:number; step:number; initial:number;
 onChange:(value:number)=>void; children:ReactNode;
}){
 return <fieldset className="border-t border-slate-400/20 pt-2">
  <legend className="px-1">{label}</legend>
  <div className="flex items-center justify-between tabular-nums">
   <button type="button" className={control} aria-label={'缩小'+label} disabled={value<=min} onClick={()=>onChange(value-step)}><Minus size={16}/></button>
   {children}
   <button type="button" className={control} aria-label={'放大'+label} disabled={value>=max} onClick={()=>onChange(value+step)}><Plus size={16}/></button>
   <button type="button" className={control} aria-label={'恢复'+label} title={'恢复默认'+label} onClick={()=>onChange(initial)}><RotateCcw size={16}/></button>
  </div>
 </fieldset>;
}

export default function GlobalToolbox(){
 const {desktopEquationPx,mobileEquationPx}=useSiteConfig();
 const pathname=usePathname(),article=/^\/(?:posts|series\/[^/]+)\/[^/]+\/?$/.test(pathname);
 const [open,setOpen]=useState(false),[scale,setScale]=useState(100),[ready,setReady]=useState(false);
 const [equationOffset,setEquationOffset]=useState(0);
 const [readingPath,setReadingPath]=useState<string|null>(null);
 const reading=article&&readingPath===pathname,trigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  try{
   const saved=Number(localStorage.getItem(STORAGE_KEY));
   if(saved>=90&&saved<=125&&saved%5===0)setScale(saved);
   const offset=Number(localStorage.getItem(EQUATION_KEY));
   if(offset>=-4&&offset<=6&&offset%2===0)setEquationOffset(offset);
  }catch{/* Storage can be unavailable; controls remain usable. */}
  setReady(true);
 },[]);
 useEffect(()=>{
  if(!ready||!article)return;
  const root=document.documentElement;
  root.style.setProperty('--equation-offset',equationOffset+'px');
  try{localStorage.setItem(EQUATION_KEY,String(equationOffset));}catch{/* Use the current session. */}
  return ()=>{root.style.removeProperty('--equation-offset');};
 },[article,ready,equationOffset]);
 useEffect(()=>{if(!ready)return;document.documentElement.style.setProperty('--reading-scale',String(scale/100));try{localStorage.setItem(STORAGE_KEY,String(scale));}catch{/* Storage can be unavailable; controls remain usable. */}return ()=>{document.documentElement.style.removeProperty('--reading-scale');};},[scale,ready]);
 useEffect(()=>{document.documentElement.toggleAttribute('data-article-reading',reading);return ()=>document.documentElement.removeAttribute('data-article-reading');},[reading]);
 useEffect(()=>{setReadingPath(null);setOpen(false);},[pathname]);
 useEffect(()=>{if(!open&&!reading)return;const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){setOpen(false);setReadingPath(null);trigger.current?.focus();}};window.addEventListener('keydown',escape);return ()=>window.removeEventListener('keydown',escape);},[open,reading]);
 return <div className="reader-toolbox fixed bottom-6 left-4 md:left-6 z-[80] flex flex-col items-start gap-3 text-sm text-slate-700 dark:text-slate-100">
  {open&&<section id="reading-tools" aria-label="阅读工具" className="w-64 max-h-[calc(100dvh-110px-env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain rounded-2xl bg-white/85 dark:bg-slate-800/90 backdrop-blur-2xl border border-white/50 dark:border-white/15 shadow-xl p-3 space-y-3">
   <button type="button" className={`${control} w-full text-left`} onClick={()=>window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}><ArrowUp size={17} className="inline mr-2" aria-hidden="true"/>回到顶部</button>
   <SizeControl label="正文字号" value={scale} min={90} max={125} step={5} initial={100} onChange={setScale}>
    <output aria-live="polite">{scale}%</output>
   </SizeControl>
   {article&&<SizeControl label="公式字号" value={equationOffset} min={-4} max={6} step={2} initial={0} onChange={setEquationOffset}>
    <span aria-live="polite"><span className="equation-desktop">{desktopEquationPx+equationOffset}</span><span className="equation-mobile">{mobileEquationPx+equationOffset}</span> px</span>
   </SizeControl>}
   <FontSelector className={`${control} w-full flex items-center gap-2 text-left`}/>
   <button type="button" className={`${control} w-full text-left`} aria-pressed={reading} disabled={!article} onClick={()=>setReadingPath(reading?null:pathname)}><BookOpen size={17} className="inline mr-2" aria-hidden="true"/>{reading?'退出阅读模式':'阅读模式'}{!article&&<span className="block pl-6 text-xs opacity-70">在文章详情页使用</span>}</button>
  </section>}
  <button ref={trigger} type="button" aria-label={open?'关闭阅读工具':'打开阅读工具'} aria-expanded={open} aria-controls="reading-tools" onClick={()=>setOpen(value=>!value)} className="w-12 h-12 rounded-full bg-white/80 dark:bg-slate-800/85 backdrop-blur-xl border border-white/40 shadow-xl flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-500">{open?<X size={21}/>:<BookOpen size={21}/>}</button>
 </div>;
}
