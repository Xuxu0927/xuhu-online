'use client';
import {useState,useRef,useEffect} from 'react';
import {Upload} from 'lucide-react';
import SiteImage from '../SiteImage';
import RandomImageButton from './RandomImageButton';
import {cmsFetch} from './cms-client';
import {useFeedback} from '../ToastProvider';
export default function ImageField({label,value,onChange,upload,disabled=false,previewAlt}:{label:string;value:string;onChange:(url:string)=>void;upload?:(file:File)=>Promise<string>;disabled?:boolean;previewAlt?:string}){
 const [busy,setBusy]=useState(false);
 const callback=useRef(onChange),mounted=useRef(true);
 useEffect(()=>{callback.current=onChange;},[onChange]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const feedback=useFeedback();
 async function handle(file:File){
  setBusy(true);
  try{
   let url:string;
   if(upload)url=await upload(file);
   else{const form=new FormData();form.append('file',file);url=(await cmsFetch<{url:string}>('uploads',{method:'POST',body:form})).url;feedback('图片已上传');}
   if(mounted.current)callback.current(url);
  }catch(error){feedback((error as Error).message,'error');}
  finally{if(mounted.current)setBusy(false);}
 }
 return <div className="config-field"><label>{label}<input aria-label={label} className="admin-input" placeholder="图片地址" value={value} disabled={disabled||busy} onChange={event=>onChange(event.target.value)}/></label><div className="config-image-field"><RandomImageButton current={value} onSelect={onChange} disabled={disabled||busy}/><label className="admin-secondary"><Upload size={15}/>{busy?'正在上传…':'上传图片'}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" disabled={disabled||busy} onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void handle(file);}}/></label></div>{value&&/^(https?:\/\/|\/(?!\/))/.test(value)&&<SiteImage src={value} alt={previewAlt||`${label}预览`} sizes="160px" className="config-image-preview mt-2"/>}</div>;
}
