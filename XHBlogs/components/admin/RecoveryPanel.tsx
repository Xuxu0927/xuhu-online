'use client';
import {useState,useEffect} from 'react';
import {cmsFetch} from './cms-client';
import {useFeedback} from '../ToastProvider';
import type {ArticlePayload} from '@/lib/article-payload';
type Entry={title:string;id:string;type:string;token:string;event:'deleted'|'version';created:string};
export default function RecoveryPanel({onRestore}:{onRestore:(article:ArticlePayload)=>void}){
 const [rows,setRows]=useState<Entry[]>([]),[trash,setTrash]=useState(true),[busy,setBusy]=useState(false);
 const [preview,setPreview]=useState<{token:string;content:string}|null>(null);
 const feedback=useFeedback();
 useEffect(()=>{cmsFetch<{data:Entry[]}>('revisions').then(r=>setRows(r.data)).catch(e=>feedback(e.message,'error'))},[feedback]);
 const list=rows.filter(r=>r.event===(trash?'deleted':'version'));
 async function open(row:Entry,restore:boolean){
  if(restore&&!confirm('将此版本恢复为草稿？已发布内容不会改变。'))return;
  setBusy(true);
  try{
   const {data}=await cmsFetch<{data:ArticlePayload}>('revisions/'+row.token,{method:restore?'POST':'GET'});
   if(restore){onRestore(data);feedback('已恢复到草稿箱')}
   else setPreview({token:row.token,content:data.content});
  }catch(error){feedback((error as Error).message,'error')}finally{setBusy(false)}
 }
 return <section className="space-y-3">
 <div className="admin-row-actions"><button className={trash?'admin-button':'admin-secondary'} onClick={()=>setTrash(true)}>回收站</button><button className={!trash?'admin-button':'admin-secondary'} onClick={()=>setTrash(false)}>历史版本</button></div>
 <p className="admin-detail-hint">{trash?'删除后保留 30 天':'每篇保留最近 10 个发布前版本'}</p>
 {list.length===0&&<p className="py-8 text-center">{trash?'回收站为空':'暂无历史版本'}</p>}
 {list.map(row=><details key={row.token} className="admin-disclosure" name="versions">
 <summary><span className="admin-disclosure-title">{row.title||'无标题'}</span><time className="admin-disclosure-meta">{new Date(row.created).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})}</time></summary>
 <div className="admin-disclosure-body"><div className="admin-row-actions"><button disabled={busy} className="admin-secondary" onClick={()=>open(row,false)}>预览正文</button><button disabled={busy} className="admin-button" onClick={()=>open(row,true)}>恢复为草稿</button></div>
 {preview?.token===row.token&&<pre className="mt-4 max-h-96 overflow-auto whitespace-pre-wrap">{preview.content}</pre>}</div>
 </details>)}</section>
}
