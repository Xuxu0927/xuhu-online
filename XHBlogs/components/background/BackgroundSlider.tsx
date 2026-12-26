"use client";
import {useDecorativeMotion} from './useDecorativeMotion';
import {useSiteData} from '@/components/SiteConfigProvider';
import {useState,useEffect,useRef} from 'react';
import {localImageVariants} from '@/lib/site-images';

// The reading paper is opaque. Share a soft tint from the loaded slide instead
// of drawing the full wallpaper underneath every code sample.
function glassTint(image:HTMLImageElement){
 if(!image.naturalWidth||new URL(image.currentSrc||image.src).origin!==location.origin)return;
 const canvas=document.createElement('canvas');
 canvas.width=3;canvas.height=2;
 const ctx=canvas.getContext('2d');
 if(!ctx)return;
 try{
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,0,0,3,2);
  const pixels=ctx.getImageData(0,0,3,2).data;
  const color=(i:number)=>'rgb('+pixels.slice(i,i+3).join(' ')+')';
  return 'linear-gradient(125deg,'+color(0)+','+color(16)+','+color(8)+')';
 }catch{/* The CSS tint also works when canvas readback is disabled. */}
}

export default function BackgroundSlider(){
 const active=useDecorativeMotion();
 const {bgImages:images}=useSiteData().config;
 const [slide,setSlide]=useState({current:0,previous:0}),[prefetch,setPrefetch]=useState(false);
 const loaded=useRef(new Set<string>());
 const current=slide.current%Math.max(images.length,1),next=(current+1)%Math.max(images.length,1);
 const wallpaper=useRef<HTMLImageElement>(null);
 const currentSource=images[current];
 useEffect(()=>{
  const image=wallpaper.current,host=image?.closest<HTMLElement>('#app-mount-root');
  if(!image||!host)return;
  const update=()=>{
   const tint=glassTint(image);
   if(tint)host.style.setProperty('--code-scene',tint);
   else host.style.removeProperty('--code-scene');
  };
  if(image.complete)update();
  image.addEventListener('load',update);
  return ()=>{image.removeEventListener('load',update);host.style.removeProperty('--code-scene');};
 },[currentSource]);
 useEffect(()=>{
  if(images.length<=1||!active)return;
  const preload=setTimeout(()=>setPrefetch(true),29*60*1000);
  const timer=setInterval(()=>{if(loaded.current.has(images[next])){setSlide({current:next,previous:current});setPrefetch(false);}},30*60*1000);
  return ()=>{clearTimeout(preload);clearInterval(timer);};
 },[images,current,next,active]);
 if(!images.length)return null;
 const visible=[...new Set([current,slide.previous%images.length,...(prefetch?[next]:[])])];
 return <div className="absolute inset-0 z-[-10] overflow-hidden" aria-hidden="true">{visible.map(index=><img ref={index===current?wallpaper:null} key={images[index]} src={images[index]} srcSet={localImageVariants(images[index])} sizes="100vw" alt="" decoding="async" loading="eager" fetchPriority={index===current?'high':'low'} onLoad={()=>loaded.current.add(images[index])} className="absolute inset-0 w-full h-full object-cover transition-opacity duration-[1800ms] ease-in-out motion-reduce:transition-none" style={{opacity:index===current?1:0}}/>)}</div>;
}

