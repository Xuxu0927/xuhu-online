'use client';
import AdminActions from './AdminActions';
import {useState,useRef} from 'react';
import {cmsFetch} from './cms-client';
import {useFeedback} from '../ToastProvider';
export default function BackgroundLibraryImport({onImported}:{onImported:()=>Promise<void>}){
 const [busy,setBusy]=useState(false);
 const input=useRef<HTMLInputElement>(null);
 const feedback=useFeedback();
 async function importFiles(files:File[]){
  if(!files.length)return;setBusy(true);
  let added=0,errors=0;
  try{
   for(const file of files){
    if(file.size>24*1024*1024)throw new Error(`${file.name} 超过 24 MB，请分包或交给本地压缩。`);
    const form=new FormData();form.append('file',file);
    const result=await cmsFetch<{added:number;errors:unknown[]}>('uploads/scenery',{method:'POST',body:form});added+=result.added;errors+=result.errors.length;
   }
   feedback(`已导入 ${added} 张背景图片${errors?`，跳过 ${errors} 个无效或超限条目`:''}，重复图片不会重复加入。`,errors?'info':'success');
  }catch(error){feedback((error as Error).message,'error');}
  finally{try{await onImported();}finally{setBusy(false);}}
 }
 return <div className="admin-disclosure p-4 mb-5"><div className="flex flex-wrap items-center gap-3"><strong>背景图库</strong><AdminActions><button type="button" className="admin-secondary" disabled={busy} onClick={()=>input.current?.click()}>{busy?'正在压缩导入…':'导入图片 / ZIP'}</button></AdminActions><input ref={input} type="file" multiple accept=".jpg,.jpeg,.png,.webp,.zip" aria-label="导入背景图片或 ZIP" className="hidden" onChange={event=>{const files=Array.from(event.target.files||[]);event.target.value='';void importFiles(files);}}/></div><p className="config-hint mt-2">自动压缩、重命名并加入“背景”分类，供所有随机选图按钮使用。单张图片 8 MB，单个 ZIP 24 MB、最多 80 个条目；大型素材可在本地处理。</p></div>;
}
