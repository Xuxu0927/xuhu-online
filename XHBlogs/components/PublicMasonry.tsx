'use client';

import {useEffect,useRef,type ReactNode} from 'react';
import './public-masonry.css';

/** Natural-height columns; source order remains the keyboard and reading order. */
export default function PublicMasonry({children,className='',testId}:{children:ReactNode;className?:string;testId?:string}){
 return <div className={`public-masonry ${className}`} data-testid={testId}>{children}</div>;
}

export function MasonryItem({children}:{children:ReactNode}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const node=ref.current;
  if(!node||!('IntersectionObserver' in window)||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  // Keep the initial viewport visible, including when JavaScript loads slowly.
  if(node.getBoundingClientRect().top<window.innerHeight)return;
  node.dataset.reveal='waiting';
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting)){node.dataset.reveal='visible';observer.disconnect();}
  },{threshold:0,rootMargin:'0px 0px -24px 0px'});
  observer.observe(node);
  return()=>observer.disconnect();
 },[]);
 return <div ref={ref} className="public-masonry-item">{children}</div>;
}
