'use client';
import {useEffect,useState} from 'react';
import {cmsFetch} from './cms-client';
import {useFeedback} from '../ToastProvider';
export default function FriendApplicationSettings(){
 const [format,setFormat]=useState(''),[ready,setReady]=useState(false),[busy,setBusy]=useState(false);const notify=useFeedback();
 useEffect(()=>{let active=true;cmsFetch<{data:{friendLinkApplyFormat:string}}>('config').then(result=>{if(active){setFormat(result.data.friendLinkApplyFormat||'');setReady(true);}}).catch(error=>notify(error.message,'error'));return()=>{active=false;};},[notify]);
 return <details className="admin-disclosure mt-5"><summary>友链申请设置</summary><div className="admin-disclosure-body"><label>友链申请格式<textarea aria-label="友链申请格式" className="admin-input" rows={6} disabled={!ready||busy} value={format} onChange={event=>setFormat(event.target.value)}/></label><button className="admin-button mt-3" disabled={!ready||busy} onClick={async()=>{setBusy(true);try{await cmsFetch('config',{method:'PUT',body:JSON.stringify({friendLinkApplyFormat:format})});notify('友链申请设置已保存');}catch(error){notify((error as Error).message,'error');}finally{setBusy(false);}}}>保存友链申请设置</button></div></details>;
}
