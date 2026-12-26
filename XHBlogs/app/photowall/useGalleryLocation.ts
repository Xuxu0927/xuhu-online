import {useEffect,useRef,useState} from 'react';
import type {Album} from '@/data/albums';
import {GALLERY_VIEW_KEY,galleryViewMode,type GalleryViewMode} from '@/lib/gallery-view';
import {galleryRoot,galleryHref,readGalleryLocation,type GalleryLocation} from './gallery-location';

type WallHistory={fromIndex?:boolean;fromAlbum?:boolean;scroll?:number};
function readPreference(){
 try{return galleryViewMode(localStorage.getItem(GALLERY_VIEW_KEY));}
 catch{return 'grid' as const;}
}
function navigation():WallHistory{return history.state?.gallery||{};}

export function useGalleryLocation(albums:Album[]){
 const [state,setState]=useState(()=>galleryRoot('grid'));
 const updated=useRef(state);
 function display(next:GalleryLocation){
   updated.current=next;
   setState(next);
 }
 useEffect(()=>{
   let frame=0;
   function read(){
     if(location.pathname!=='/photowall')return;
     const last=updated.current;
     const next=readGalleryLocation(albums,location.search,readPreference());
     const memory=navigation();
     // Retain the last photo reached by swiping/using arrows inside the lightbox.
     if(last.zoom&&!next.zoom&&last.album===next.album&&next.album){
       next.index=last.index;
       history.replaceState({gallery:memory},'',galleryHref(next));
     }
     display(next);
     cancelAnimationFrame(frame);
     if(!next.zoom)frame=requestAnimationFrame(()=>{
       if(Number.isFinite(memory.scroll))window.scrollTo({top:memory.scroll,behavior:'instant'});
       else if(next.album&&next.index>0)document.querySelector('[data-photo-index="'+next.index+'"]')?.scrollIntoView({block:'center',behavior:'instant'});
     });
   }
   read();
   addEventListener('popstate',read);
   return ()=>{cancelAnimationFrame(frame);removeEventListener('popstate',read);};
 },[albums]);

 function update(next:GalleryLocation,push=false){
   const prior=navigation();
   if(push){
     history.replaceState({...history.state,gallery:{...prior,scroll:scrollY}},'');
     history.pushState({gallery:next.zoom?{fromAlbum:true,fromIndex:prior.fromIndex}:{fromIndex:true}},'',galleryHref(next));
   }else{
     history.replaceState({gallery:next.album?{...prior,fromAlbum:next.zoom&&prior.fromAlbum}:{}},'',galleryHref(next));
   }
   display(next);
 }
 function openAlbum(album:Album){
   update({...galleryRoot(state.mode),album},true);
   window.scrollTo({top:0,behavior:'instant'});
 }
 function closeAlbum(){
   if(navigation().fromIndex){history.back();return;}
   update(galleryRoot(state.mode));
   window.scrollTo({top:0,behavior:'instant'});
 }
 function changeMode(mode:GalleryViewMode){
   try{localStorage.setItem(GALLERY_VIEW_KEY,mode);}catch{/* unavailable */}
   update({...state,mode});
 }
 function select(index:number,zoom:boolean){
   if(state.zoom&&!zoom&&navigation().fromAlbum){history.back();return;}
   update({...state,index,zoom},zoom&&!state.zoom);
   if(state.zoom&&!zoom)requestAnimationFrame(()=>document.querySelector('[data-photo-index="'+index+'"]')?.scrollIntoView({block:'center',behavior:'instant'}));
 }
 return {state,openAlbum,closeAlbum,changeMode,select};
}
