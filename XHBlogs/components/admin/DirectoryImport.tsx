'use client';
import {useRef,useState} from 'react';
import {FolderOpen} from 'lucide-react';
import {cmsFetch} from './cms-client';
import {useFeedback} from '../ToastProvider';
import {inspectDirectory,rewriteDirectoryImages,type DirectoryNote} from '@/lib/markdown-import';

type Props={seriesId?:string;disabled?:boolean;onImported:()=>Promise<void>;beforeImport?:()=>Promise<void>};
type Titles={data:{title:string;type:string;seriesId?:string}[]};
export default function DirectoryImport({seriesId,disabled,onImported,beforeImport}:Props){
 const input=useRef<HTMLInputElement>(null),dialog=useRef<HTMLDialogElement>(null);
 const [items,setItems]=useState<DirectoryNote[]>([]),[selected,setSelected]=useState<string[]>([]);
 const [progress,setProgress]=useState(''),[error,setError]=useState('');
 const feedback=useFeedback();
 async function inspect(files:File[]){
  setProgress('检查中…');setError('');
  try{
   const [live,drafts]=await Promise.all([
    cmsFetch<Titles>((seriesId?'chapters':'articles')+'?summary=true'),
    cmsFetch<Titles>('drafts?summary=true'+(seriesId?'&type=chapter':''))
   ]);
   const titles=[...live.data,...drafts.data].filter(row=>seriesId?row.seriesId===seriesId:row.type==='post').map(row=>row.title||'');
   const notes=await inspectDirectory(files,titles);
   setItems(notes);setSelected(notes.filter(note=>!note.duplicate&&!note.missing.length).map(note=>note.path));
   dialog.current?.showModal();
  }catch(e){feedback((e as Error).message,'error')}finally{setProgress('')}
 }
 async function importSelected(){
  setProgress('准备导入…');setError('');
  const done:string[]=[];
  try{
   await beforeImport?.();
   for(const item of items.filter(n=>selected.includes(n.path))){
    const type=seriesId?'chapter':'post',id=type+'-'+crypto.randomUUID();
    setProgress('正在导入 '+(done.length+1)+' / '+selected.length+' · '+item.path);
    const parsed=await rewriteDirectoryImages(item,async file=>{
     const form=new FormData();form.append('file',file);
     return (await cmsFetch<{url:string}>('uploads?category='+(seriesId?'chapters':'articles')+'&owner='+id,{method:'POST',body:form})).url;
    });
    const draft={...parsed,date:parsed.date||new Date().toISOString(),type,id,seriesId,expectedVersion:'new'};
    await cmsFetch('drafts',{method:'POST',body:JSON.stringify(draft)});
    done.push(item.path);
   }
   await onImported();
   dialog.current?.close();feedback('已导入 '+done.length+' 篇'+(seriesId?'章节':'文章')+'草稿');
  }catch(e){
   setItems(rows=>rows.filter(row=>!done.includes(row.path)));
   setSelected(rows=>rows.filter(path=>!done.includes(path)));
   setError('已保存 '+done.length+' 篇，'+(e as Error).message);
  }finally{setProgress('')}
 }
 return <>
  <button type="button" className="admin-secondary" disabled={disabled||!!progress} onClick={()=>input.current?.click()}><FolderOpen size={16}/>{progress==='检查中…'?'检查中…':'导入文件夹'}</button>
  <input type="file" multiple hidden aria-label="选择 Markdown 与配图文件夹" ref={node=>{input.current=node;node?.setAttribute('webkitdirectory','')}} onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';if(files.length)void inspect(files)}}/>
  <dialog ref={dialog} aria-label="导入预览" onCancel={e=>{if(progress)e.preventDefault()}} onClose={()=>{setItems([]);setSelected([])}} className="m-auto w-[min(94vw,640px)] max-h-[85dvh] overflow-auto rounded-2xl bg-white text-slate-800 dark:bg-slate-900 dark:text-slate-100 p-5 backdrop:bg-black/40">
   <h3 className="font-bold text-lg">导入预览 · {items.length} 篇</h3>
   <p className="text-sm my-2">只上传勾选稿件引用的本地配图，同名稿件会另存。</p>
   <div className="max-h-[49dvh] overflow-auto divide-y divide-slate-400/20">
    {items.map(item=><label key={item.path} className="flex items-start gap-3 py-3">
     <input type="checkbox" disabled={!!progress} checked={selected.includes(item.path)} onChange={e=>setSelected(e.target.checked?[...selected,item.path]:selected.filter(p=>p!==item.path))}/>
     <span className="min-w-0 break-words"><strong>{item.note.title}</strong> · {item.images.size} 张图
      <small className="block">{item.path}</small>
      {item.duplicate&&<small className="block text-amber-700 dark:text-amber-300">标题重复</small>}
      {!!item.missing.length&&<small className="block text-amber-700 dark:text-amber-300">缺图或格式不支持，保留原路径 · {item.missing.join('、')}</small>}
      {!!item.warnings.length&&<small className="block text-amber-700 dark:text-amber-300">{item.warnings.join('、')}</small>}
     </span>
    </label>)}
   </div>
   {error&&<p role="alert">{error}</p>}
   {progress&&<p role="status">{progress}</p>}
   <div className="admin-row-actions mt-4"><button type="button" disabled={!!progress} className="admin-secondary" onClick={()=>dialog.current?.close()}>取消</button><button type="button" className="admin-button" disabled={!!progress||!selected.length} onClick={()=>void importSelected()}>生成 {selected.length} 篇草稿</button></div>
  </dialog>
 </>;
}
