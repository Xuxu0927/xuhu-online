'use client';
import {useState,useRef,useEffect} from 'react';
import {useRouter} from 'next/navigation';
import {commentPageLabels,defaultCommentPages,type CommentPage,type CommentPages} from '@/lib/comment-policy';
import {useSiteConfig} from '../SiteConfigProvider';
import {useFeedback} from '../ToastProvider';
import {cmsFetch} from './cms-client';
export default function PageCommentToggle({page,onSaved}:{page:CommentPage;onSaved?:(pages:CommentPages)=>void}){
 const config=useSiteConfig(),router=useRouter(),feedback=useFeedback();
 const [saving,setSaving]=useState(false);
 const [enabled,setEnabled]=useState(config.commentPages?.[page]??defaultCommentPages[page]);
 const callback=useRef(onSaved);
 useEffect(()=>{callback.current=onSaved;},[onSaved]);
 useEffect(()=>{setEnabled(config.commentPages?.[page]??defaultCommentPages[page]);},[config.commentPages,page]);
 async function change(next:boolean){
  if(saving)return;setSaving(true);
  try{
   const pages={[page]:next};
   await cmsFetch('config',{method:'PATCH',body:JSON.stringify({commentPages:pages})});
   setEnabled(next);callback.current?.(pages);router.refresh();feedback('评论设置已保存');
  }catch(error){feedback(error instanceof Error?error.message:'评论设置保存失败');}finally{setSaving(false);}
 }
 return <div className="admin-glass rounded-2xl px-5 py-4 mb-4"><label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={enabled} disabled={saving} onChange={event=>void change(event.target.checked)}/><span>{commentPageLabels[page]}评论</span>{saving&&<span role="status">正在保存…</span>}</label><p className="admin-detail-hint mt-2">关闭仅隐藏评论，历史留言会保留。{page==='posts'?'文章详情使用各篇文章自己的开关。':''}{!config.giscusConfig.enabled?'全局评论已关闭，开启总开关后此设置生效。':''}</p></div>;
}
