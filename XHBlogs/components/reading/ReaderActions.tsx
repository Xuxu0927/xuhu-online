'use client';
import {useEffect,useRef,useState} from 'react';
import {usePathname} from 'next/navigation';
import {Bookmark,Printer,Clock3,X,ZoomIn,ZoomOut} from 'lucide-react';
import {shelf,updateShelf} from '@/lib/reading';
import {useFeedback} from '../ToastProvider';
import './reader.css';

export default function ReaderActions({title,minutes}:{title:string;minutes:number}){
 const path=usePathname(),feedback=useFeedback();
 const [saved,setSaved]=useState(false),[zoom,setZoom]=useState(1);
 const dialog=useRef<HTMLDialogElement>(null),preview=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const content=document.getElementById('article-content');
  if(!content)return;
  const previous=shelf()[path];
  setSaved(!!previous?.saved);
  let timer=0,alive=true,scrolled=false;
  const save=()=>{
   if(!scrolled||!content.isConnected)return;
   const rect=content.getBoundingClientRect();
   const position=Math.max(0,scrollY);
   const progress=Math.max(0,Math.min(1,(innerHeight-rect.top)/Math.max(1,rect.height)));
   updateShelf(path,title,{position,progress,done:progress>=.97||!!shelf()[path]?.done});
   scrolled=false;
  };
  const scroll=()=>{scrolled=true;clearTimeout(timer);timer=window.setTimeout(save,220)};
  const leave=()=>save();
  document.addEventListener('click',leave,true);
  const restore=()=>{
   if(!alive||scrolled||!previous?.position||location.hash||scrollY>50||previous.progress>=.97)return;
   window.scrollTo({top:previous.position,behavior:'instant'});
  };
  document.fonts.ready.then(()=>requestAnimationFrame(restore));
  const show=(event:Event)=>{
   if(!(event.target instanceof Element)||event.target.closest('a,button')||window.getSelection()?.toString())return;
   const target=event.target.closest('img,.katex');
   if(!target||!preview.current||!dialog.current)return;
   event.preventDefault();const copy=target.cloneNode(true) as HTMLElement;
   copy.removeAttribute('id');copy.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
   preview.current.replaceChildren(copy);
   setZoom(target.tagName==='IMG'?1:1.5);dialog.current.showModal();
  };
  const key=(e:KeyboardEvent)=>{if(e.key==='Enter'||e.key===' ')show(e)};
  content.querySelectorAll<HTMLElement>('img,.katex').forEach(el=>{if(!el.closest('a')){el.tabIndex=0;el.title=el.tagName==='IMG'?'查看大图':'放大公式'}});
  content.addEventListener('click',show);content.addEventListener('keydown',key);
  window.addEventListener('scroll',scroll,{passive:true});window.addEventListener('pagehide',save);
  return ()=>{alive=false;clearTimeout(timer);save();document.removeEventListener('click',leave,true);content.removeEventListener('click',show);content.removeEventListener('keydown',key);window.removeEventListener('scroll',scroll);window.removeEventListener('pagehide',save)};
 },[path,title]);
 return <div className="reader-actions">
  <span><Clock3 size={15}/>{minutes} 分钟</span>
  <button aria-pressed={saved} onClick={()=>{if(updateShelf(path,title,{saved:!saved}))setSaved(!saved);else feedback('浏览器未允许保存收藏','error')}}><Bookmark size={15} fill={saved?'currentColor':'none'}/>{saved?'已收藏':'收藏'}</button>
  <button onClick={()=>window.print()}><Printer size={15}/>导出 PDF</button>
  <dialog ref={dialog} className="reader-preview" aria-label="放大查看" onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
   <div className="zoom-tools"><button aria-label="缩小" onClick={()=>setZoom(z=>Math.max(.5,z-.25))}><ZoomOut/></button>{Math.round(zoom*100)}%<button aria-label="放大" onClick={()=>setZoom(z=>Math.min(4,z+.25))}><ZoomIn/></button><button aria-label="关闭预览" onClick={()=>dialog.current?.close()}><X/></button></div>
   <div className="zoom-scroll"><div ref={preview} style={{zoom}}/></div>
  </dialog>
 </div>
}
