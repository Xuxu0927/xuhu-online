'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Grid2X2,ImageIcon,Columns3,ChevronLeft,ChevronRight,X} from 'lucide-react';
import SiteImage from '@/components/SiteImage';
import {galleryPhotoIndex,type GalleryViewMode} from '@/lib/gallery-view';
import {resolveSiteImage} from '@/lib/site-images';
import imageDimensions from '@/data/image-dimensions.json';
import './gallery-photo-view.css';
import type {Album} from '@/data/albums';
import {galleryHref,type GalleryLocation} from './gallery-location';
import {useToast} from '@/components/ToastProvider';
type Photo={url:string;caption?:string;albumName?:string;album?:Album;index?:number};

export function CopyGalleryLink({href,label}:{href:string;label:string}){
 const {showToast}=useToast();
 async function copy(){
   const url=new URL(href,location.origin).href;
   try{await navigator.clipboard.writeText(url);showToast('链接已复制');}
   catch{window.prompt('复制链接',url);}
 }
 return <button type="button" className="text-sm font-semibold underline underline-offset-4" onClick={()=>void copy()}>{label}</button>;
}

export function GalleryViewControls({mode,onChange}:{mode:GalleryViewMode;onChange:(mode:GalleryViewMode)=>void}){
 return <div className="gallery-mode-controls" role="group" aria-label="照片浏览方式">{([{mode:'grid',label:'网格',icon:Grid2X2},{mode:'single',label:'单图',icon:ImageIcon},{mode:'masonry',label:'瀑布流',icon:Columns3}] as const).map(({mode:value,label,icon:Icon})=><button key={value} type="button" aria-pressed={mode===value} onClick={()=>onChange(value)}><Icon size={16}/>{label}</button>)}</div>;
}
function PhotoNavigation({index,length,onChange}:{index:number;length:number;onChange:(index:number)=>void}){
 return <div className="gallery-single-navigation"><button type="button" aria-label="上一张照片" disabled={index<=0||length<=1} onClick={()=>onChange(index-1)}><ChevronLeft size={18}/>上一张</button><span aria-live="polite">{length?index+1:0} / {length}</span><button type="button" aria-label="下一张照片" disabled={index>=length-1||length<=1} onClick={()=>onChange(index+1)}>下一张<ChevronRight size={18}/></button></div>;
}
function PhotoLightbox({photos,index,onChange,onClose,href}:{href?:string;photos:Photo[];index:number;onChange:(index:number)=>void;onClose:()=>void}){
 const dialog=useRef<HTMLDivElement>(null),callbacks=useRef({index,onChange,onClose,length:photos.length});
 useEffect(()=>{callbacks.current={index,onChange,onClose,length:photos.length};},[index,onChange,onClose,photos.length]);
 useEffect(()=>{
  const previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow;document.body.style.overflow='hidden';dialog.current?.querySelector<HTMLButtonElement>('button')?.focus();
  function keydown(event:KeyboardEvent){const current=callbacks.current;if(event.key==='Escape'){event.preventDefault();current.onClose();}else if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();current.onChange(galleryPhotoIndex(current.index+(event.key==='ArrowLeft'?-1:1),current.length));}else if(event.key==='Tab'){
   const buttons=Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')||[]),first=buttons[0],last=buttons[buttons.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  }}
  document.addEventListener('keydown',keydown);return()=>{document.removeEventListener('keydown',keydown);document.body.style.overflow=overflow;previous?.focus({preventScroll:true});};
 },[]);
 const photo=photos[index];if(!photo)return null;
 return createPortal(<div ref={dialog} className="gallery-lightbox" role="dialog" aria-modal="true" aria-label="照片大图" onClick={event=>{if(event.target===event.currentTarget)onClose();}}><button type="button" className="gallery-lightbox-close" aria-label="关闭大图" onClick={onClose}><X size={24}/></button><SiteImage src={photo.url} alt={photo.caption||'全屏照片'} sizes="100vw" loading="eager" onClick={event=>event.stopPropagation()}/><div onClick={event=>event.stopPropagation()}><PhotoNavigation index={index} length={photos.length} onChange={onChange}/>{href&&<div className="text-center"><CopyGalleryLink href={href} label="复制照片链接"/></div>}</div>{photo.caption&&<p className="text-center text-sm max-w-3xl">{photo.caption}</p>}</div>,document.body);
}
export default function GalleryPhotoView({photos,mode,state,onSelect}:{photos:Photo[];mode:GalleryViewMode;state?:GalleryLocation;onSelect?:(index:number,zoom:boolean)=>void}){
 const [searchZoom,setSearchZoom]=useState<number|null>(null);
 const index=galleryPhotoIndex(state?.index||0,photos.length);
 const selected=state?(state.zoom?index:null):searchZoom;
 function select(i:number,zoom:boolean){
   if(onSelect)onSelect(i,zoom);
   else setSearchZoom(zoom?i:null);
 }
 function photoLink(i:number){
   const photo=photos[i];
   const album=state?.album||photo?.album;
   if(!album)return;
   return galleryHref({album,mode,index:photo.index??i,zoom:true});
 }
 function card(photo:Photo,photoIndex:number){const [width,height]=(imageDimensions as Record<string,number[]>)[resolveSiteImage(photo.url).split(/[?#]/)[0]]||[1200,800];return <button type="button" key={`${photo.url}-${photoIndex}`} className="gallery-photo-button" aria-label={`查看照片：${photo.caption||`照片 ${photoIndex+1}`}`} data-photo-index={photoIndex} onClick={()=>select(photoIndex,true)}><SiteImage src={photo.url} width={width} height={height} alt={photo.caption||`照片 ${photoIndex+1}`} sizes={mode==='single'?'(max-width:960px) 100vw, 960px':'(max-width:420px) 100vw, (max-width:768px) 50vw, (max-width:1024px) 33vw, 25vw'} loading={mode==='single'?'eager':'lazy'}/>{(photo.caption||photo.albumName)&&<span className="gallery-photo-caption">{photo.albumName&&<small>{photo.albumName}</small>}{photo.caption}</span>}</button>;}
 if(!photos.length)return <p className="text-center py-12 text-slate-500">这个相册还没有照片。</p>;
 return <section aria-label="照片列表" data-gallery-mode={mode}>{mode==='single'?<div className="gallery-photo-single">{card(photos[index],index)}<PhotoNavigation index={index} length={photos.length} onChange={i=>select(i,false)}/>{state&&<div className="text-center"><CopyGalleryLink href={photoLink(index)!} label="复制照片链接"/></div>}</div>:<div className={mode==='masonry'?'gallery-photo-masonry':'gallery-photo-grid'}>{photos.map(card)}</div>}{selected!==null&&<PhotoLightbox photos={photos} index={selected} href={photoLink(selected)} onChange={i=>select(i,true)} onClose={()=>select(selected,false)}/>}</section>;
}
