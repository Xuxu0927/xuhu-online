'use client';
import AdminActions from './AdminActions';
import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {Upload,ChevronUp,ChevronDown,Music2} from 'lucide-react';
import ImageField from './ImageField';
import {cmsFetch} from './cms-client';
import {useFeedback} from '../ToastProvider';
import SiteImage from '../SiteImage';

type Track={id:string;title:string;artist:string;url:string;cover:string;lyric?:string};
export default function MusicManager({initialTrackId=''}:{initialTrackId?:string}={}){
 const setMessage=useFeedback();
 const router=useRouter(),mounted=useRef(true),input=useRef<HTMLInputElement>(null);
 const [tracks,setTracks]=useState<Track[]>([]),[cloudIds,setCloudIds]=useState(''),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[expanded,setExpanded]=useState(initialTrackId);
 useEffect(()=>{mounted.current=true;cmsFetch<{data:{uploadedMusic?:Track[];cloudMusicIds?:string[]}}>('config').then(result=>{if(mounted.current){setTracks(result.data.uploadedMusic||[]);setCloudIds((result.data.cloudMusicIds||[]).join('\n'));setReady(true);}}).catch(error=>{if(mounted.current)setMessage((error as Error).message);});return ()=>{mounted.current=false;};},[setMessage]);
 function patch(id:string,value:Partial<Track>){setTracks(current=>current.map(track=>track.id===id?{...track,...value}:track));}
 function move(index:number,direction:number){setTracks(current=>{const next=[...current];[next[index],next[index+direction]]=[next[index+direction],next[index]];return next;});}
 async function upload(file:File){
  if(file.size>30*1024*1024){setMessage('音乐文件不能超过 30 MB。');return;}
  setBusy(true);setMessage('正在上传音乐…');
  try{const form=new FormData();form.append('file',file);const result=await cmsFetch<{url:string;cover?:string}>('uploads/audio',{method:'POST',body:form});if(!mounted.current)return;
   const id=crypto.randomUUID();setTracks(current=>[...current,{id,title:file.name.replace(/\.[^.]+$/,''),artist:'',url:result.url,cover:result.cover||''}]);setExpanded(id);setMessage(result.cover?'音乐已上传，已自动识别封面。保存播放列表后生效。':'音乐已上传。补充信息后保存播放列表即可在前台播放。');
  }catch(error){if(mounted.current)setMessage((error as Error).message);}finally{if(mounted.current)setBusy(false);}
 }
 async function save(){setBusy(true);setMessage('');try{
  if(tracks.some(track=>!track.title.trim()))throw new Error('请填写每首音乐的曲名。');
  await cmsFetch('config',{method:'PUT',body:JSON.stringify({uploadedMusic:tracks,cloudMusicIds:cloudIds.split('\n').map(value=>value.trim()).filter(Boolean)})});if(mounted.current){router.refresh();setMessage('音乐列表已保存，前台播放列表已更新。');}
 }catch(error){if(mounted.current)setMessage((error as Error).message);}finally{if(mounted.current)setBusy(false);}}
 if(!ready)return <div><p>正在读取音乐配置…</p></div>;
 return <section aria-label="音乐管理"><fieldset disabled={busy}><AdminActions><button type="button" className="admin-button" onClick={()=>input.current?.click()} disabled={busy}><Upload size={16}/>{busy?'处理中…':'上传音乐'}</button><input ref={input} aria-label="上传音乐文件" type="file" className="hidden" accept=".mp3,.wav,.ogg,.m4a,.flac,audio/*" onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void upload(file);}}/><button type="button" className="admin-secondary" disabled={busy} onClick={()=>void save()}>保存音乐列表</button></AdminActions>
  <p className="config-hint mt-3">支持 MP3、WAV、OGG、M4A、FLAC，单个文件不超过 30 MB。</p>
  <div className="space-y-3 mt-4">{tracks.map((track,index)=><details key={track.id} name="uploaded-music" className="admin-disclosure" open={expanded===track.id} onToggle={event=>{if(event.currentTarget.open)setExpanded(track.id);else setExpanded(value=>value===track.id?'':value);}}><summary><Music2 size={17}/><span className="admin-disclosure-title">{track.title||'未命名音乐'}</span><span className="admin-disclosure-meta">{track.artist||'未设置歌手'}</span><ChevronDown size={16}/></summary><div className="admin-disclosure-body"><div className="config-fields"><label>曲名<input aria-label="曲名" className="admin-input" value={track.title} onChange={event=>patch(track.id,{title:event.target.value})}/></label><label>歌手<input aria-label="歌手" className="admin-input" value={track.artist} onChange={event=>patch(track.id,{artist:event.target.value})}/></label><ImageField previewAlt="音乐封面预览" label="封面地址" value={track.cover} onChange={cover=>patch(track.id,{cover})} disabled={busy}/><label className="config-field-wide">歌词<textarea aria-label="歌词" className="admin-input" rows={7} placeholder="粘贴 LRC 时间轴歌词，或普通文本歌词" value={track.lyric||''} onChange={event=>patch(track.id,{lyric:event.target.value})}/></label><label className="admin-secondary">导入歌词<input aria-label="导入歌词" type="file" accept=".lrc,.txt,text/plain" className="hidden" onChange={async event=>{const file=event.target.files?.[0];event.target.value='';if(!file)return;if(file.size>100000){setMessage('歌词文件不能超过 100 KB。','error');return;}try{const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());patch(track.id,{lyric:text.replace(/^\uFEFF/,'')});setMessage('歌词已导入，保存音乐列表后生效');}catch{setMessage('歌词文件需要使用 UTF-8 编码。','error');}}}/></label></div><audio className="music-upload-preview" controls preload="none" src={track.url}/><div className="admin-row-actions"><button type="button" className="admin-secondary" aria-label={`上移音乐 ${index+1}`} disabled={index===0} onClick={()=>move(index,-1)}><ChevronUp size={15}/>上移</button><button type="button" className="admin-secondary" aria-label={`下移音乐 ${index+1}`} disabled={index===tracks.length-1} onClick={()=>move(index,1)}><ChevronDown size={15}/>下移</button><button type="button" className="admin-delete" onClick={()=>setTracks(current=>current.filter(item=>item.id!==track.id))}>移出列表</button></div></div></details>)}</div>
  {!tracks.length&&<p className="admin-empty">还没有上传的音乐。</p>}
  <details className="admin-disclosure mt-4"><summary><span className="admin-disclosure-title">网易云歌曲</span><span className="admin-disclosure-meta">{cloudIds.split('\n').filter(Boolean).length} 首</span><ChevronDown size={16}/></summary><div className="admin-disclosure-body"><label>网易云歌曲 ID（每行一个）<textarea aria-label="网易云歌曲 ID（每行一个）" className="admin-input" rows={4} value={cloudIds} onChange={event=>setCloudIds(event.target.value)}/></label></div></details>
  
 </fieldset></section>;
}
