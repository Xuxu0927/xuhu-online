'use client';
import {useEffect,useState} from 'react';
export function useDecorativeMotion(){
 const [active,setActive]=useState(false);
 useEffect(()=>{
  const media=window.matchMedia('(prefers-reduced-motion: reduce)');
  const sync=()=>setActive(!document.hidden&&!media.matches);
  sync();document.addEventListener('visibilitychange',sync);media.addEventListener('change',sync);
  return()=>{document.removeEventListener('visibilitychange',sync);media.removeEventListener('change',sync);};
 },[]);
 return active;
}
