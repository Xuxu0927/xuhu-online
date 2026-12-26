'use client';
import {useState,useRef,useEffect} from 'react';
import {Shuffle} from 'lucide-react';
import {cmsFetch} from './cms-client';
import {useFeedback} from '../ToastProvider';
type BackgroundAlbum={id:string;title:string;photos:{url:string}[]};
export default function RandomImageButton({onSelect,current='',disabled=false}:{onSelect:(url:string)=>void;current?:string;disabled?:boolean}){
 const [busy,setBusy]=useState(false);
 const callback=useRef(onSelect),mounted=useRef(true);
 useEffect(()=>{callback.current=onSelect;},[onSelect]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const feedback=useFeedback();
 async function choose(){
  setBusy(true);
  try{
   const response=await cmsFetch<{data:BackgroundAlbum[]}>('collections/albums');
   const urls=[...new Set(response.data.filter(album=>album.id==='backgrounds').flatMap(album=>album.photos.map(photo=>photo.url)).filter(Boolean))];
   if(!urls.length)throw new Error('背景图库为空，请先在照片墙管理中导入图片。');
   const choices=urls.length>1?urls.filter(url=>url!==current):urls;
   const random=new Uint32Array(1);crypto.getRandomValues(random);
   if(mounted.current)callback.current(choices[random[0]%choices.length]);
  }catch(error){feedback((error as Error).message,'error');}
  finally{if(mounted.current)setBusy(false);}
 }
 return <button type="button" className="admin-secondary" disabled={disabled||busy} onClick={()=>void choose()}><Shuffle size={15}/>{busy?'选择中…':'随机'}</button>;
}
