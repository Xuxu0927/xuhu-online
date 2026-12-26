'use client';

import {useEffect,useRef,type ReactNode} from 'react';
import './public-masonry.css';

/** Natural-height columns; source order remains the keyboard and reading order. */
export default function PublicMasonry({children,className='',testId}:{children:ReactNode;className?:string;testId?:string}){
 return <div className={`public-masonry ${className}`} data-testid={testId}>{children}</div>;
}

// One observer for every public list. Its first report replaces a forced layout
// read per card. Nothing is ever hidden while hydration or observation is pending.
let observer:IntersectionObserver | undefined;
function observeItem(node:HTMLDivElement){
 const shared=observer??=new IntersectionObserver((entries,watch)=>{
  for(const entry of entries){
   const item=entry.target as HTMLDivElement;
   if(!item.isConnected)continue;
   if(!entry.isIntersecting && entry.boundingClientRect.top>=window.innerHeight){
    item.dataset.reveal='below';
    continue;
   }
   watch.unobserve(item);
   if(entry.isIntersecting && item.dataset.reveal==='below' &&
    !item.matches(':focus-within') && !window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    item.dataset.reveal='enter';
   }else{
    delete item.dataset.reveal;
   }
  }
 });
 shared.observe(node);
 return ()=>shared.unobserve(node);
}

export function MasonryItem({children}:{children:ReactNode}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const node=ref.current;
  if(!node||!('IntersectionObserver' in window)||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  return observeItem(node);
 },[]);
 return <div ref={ref} className="public-masonry-item" onAnimationEnd={event=>{
  if(event.target===event.currentTarget)delete event.currentTarget.dataset.reveal;
 }}>{children}</div>;
}
