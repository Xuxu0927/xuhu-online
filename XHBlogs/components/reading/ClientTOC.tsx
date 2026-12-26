"use client";
import {useEffect,useState,useRef} from 'react';
import {createPortal} from 'react-dom';
import './toc.css';

type TocItem={level:number;text:string;id:string};
export default function ClientTOC({slug}:{slug:string}){
 const [mobile,setMobile]=useState(false);
 useEffect(()=>{const mq=matchMedia("(max-width:1023px)");const change=()=>setMobile(mq.matches);change();mq.addEventListener("change",change);return()=>mq.removeEventListener("change",change)},[]);
 const dialog=useRef<HTMLDialogElement>(null);
 const [items,setItems]=useState<TocItem[]>([]),[activeId,setActiveId]=useState('');
 useEffect(()=>{
  const content=document.getElementById('article-content');
  if(!content)return;
  let headings:HTMLElement[]=[];
  const update=()=>{
   const allHeadings=Array.from(content.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6'));
   headings=allHeadings.filter(heading=>heading.tagName==='H1'||heading.tagName==='H2');
   const used=new Set(Array.from(document.querySelectorAll<HTMLElement>('[id]')).filter(element=>!headings.includes(element)).map(element=>element.id));
   const entries=headings.map((heading,index)=>{
    const original=heading.id||`heading-${index+1}`;
    let id=original,suffix=1;
    while(used.has(id))id=`${original}-${suffix++}`;
    used.add(id);heading.id=id;
    const clone=heading.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('.katex-mathml').forEach(node=>node.remove());
    return {id,level:Number(heading.tagName.slice(1)),text:clone.textContent?.trim()||'无标题'};
   });
   setItems(entries);
  };
  const onScroll=()=>{
   let current=headings[0]?.id||'';
   for(const heading of headings){if(heading.getBoundingClientRect().top<=150)current=heading.id;else break;}
   setActiveId(current);
  };
  update();onScroll();
  const observer=new MutationObserver(()=>{update();onScroll();});
  observer.observe(content,{childList:true,subtree:true});
  window.addEventListener('scroll',onScroll,{passive:true});
  return ()=>{observer.disconnect();window.removeEventListener('scroll',onScroll);};
 },[slug]);
 if(!items.length)return null;
 const toc=<aside className="article-toc bg-white/60 dark:bg-slate-800/50 backdrop-blur-xl rounded-3xl p-5 border border-white/40 dark:border-white/10 shadow-xl sticky top-28 max-h-[75vh] overflow-y-auto custom-scrollbar">
  <header className="toc-heading"><h3>文章目录</h3></header>
  <nav aria-label="文章目录"><ol className="toc-list">{items.map(item=><li key={item.id} className="toc-entry" data-level={item.level}><a href={`#${encodeURIComponent(item.id)}`} aria-current={activeId===item.id?'location':undefined} className="toc-link" onClick={event=>{
   const target=document.getElementById(item.id);if(!target)return;
   event.preventDefault();dialog.current?.close();
   history.replaceState(null,'',`#${encodeURIComponent(item.id)}`);
   target.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
   setActiveId(item.id);
  }}>{item.text}</a></li>)}</ol></nav>
 </aside>;
 if(!mobile)return toc;
 return createPortal(<>
 <button className="mobile-toc lg:hidden" onClick={()=>dialog.current?.showModal()} aria-label="打开文章目录">目录</button>
 <dialog className="reader-toc-dialog" ref={dialog} aria-label="章节目录" onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}><button className="float-right m-4" onClick={()=>dialog.current?.close()}>关闭</button>{toc}</dialog></>,document.body);
}
