'use client';
import defaultSettings from '@/data/default-site.json';
import {useEffect,useState,useRef} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {cmsFetch} from './cms-client';
import MarkdownEditor from './MarkdownEditor';
import ImageField from './ImageField';
import RandomImageButton from './RandomImageButton';
import BackgroundLibraryImport from './BackgroundLibraryImport';
import RecoveryPanel from './RecoveryPanel';
import InsightsPanel from './InsightsPanel';
import PasswordSettings from './PasswordSettings';
import VisualConfigEditor from './VisualConfigEditor';
import MusicManager from './MusicManager';
import GpuConsole from './GpuConsole';
import SeriesManager from './SeriesManager';
import MediaManager from './media/MediaManager';
import type {MediaRef} from './media/media-utils';
import FriendApplicationSettings from './FriendApplicationSettings';
import {useFeedback} from '../ToastProvider';
import {useSiteConfig} from '../SiteConfigProvider';
import {useTheme} from '../ThemeProvider';
import {Sun,Moon} from 'lucide-react';
import {articlePayload} from '@/lib/article-payload';
import {formatArticleDate,toBeijingDateTimeLocal,fromBeijingDateTimeLocal} from '@/lib/dates';
import {parseMarkdownImport} from '@/lib/markdown-import';
import {momentPayload} from '@/lib/moment-payload';
import AdminNavigation,{type AdminSection} from './AdminNavigation';
import {Plus,Upload,ArrowLeft,FileText,ChevronDown} from 'lucide-react';
type Article={pinned?:boolean;hidden?:boolean;id:string;type:'post'|'about'|'chapter';seriesId?:string;title:string;content:string;description:string;date:string;tags:string[];cover:string;mood:string;commentsEnabled:boolean};
type Moment={id:string;date:string;content:string;location:string;images:string[]};
type Section=AdminSection;
type Result<T>={data:T;success:boolean};
const emptyArticle=(type:Article['type']='post'):Article=>({id:type==='about'?'about':`article-${crypto.randomUUID()}`,type,title:'',content:'',description:'',date:new Date().toISOString(),tags:[],cover:'',mood:'',commentsEnabled:true});
export default function AdminDashboard({initialSection='articles'}:{initialSection?:Section}){
 const router=useRouter();
 const setMessage=useFeedback();
 const {giscusConfig}=useSiteConfig();
 const {isDark,toggleTheme}=useTheme();
 const [ready,setReady]=useState(false),[section,setSection]=useState<Section>(initialSection);
 const [articles,setArticles]=useState<Article[]>([]),[drafts,setDrafts]=useState<Article[]>([]),[moments,setMoments]=useState<Moment[]>([]);
 const [article,setArticle]=useState<Article|null>(null),[moment,setMoment]=useState<Moment|null>(null);
 const [tagsInput,setTagsInput]=useState('');
 const [busy,setBusy]=useState(false),[imageUploading,setImageUploading]=useState(false);
 const [publishing,setPublishing]=useState(false);
 const draftQueue=useRef<Promise<void>>(Promise.resolve());
 const lastEdit=useRef<Article|null>(null);
 const [saving,setSaving]=useState('');
 function storeDraft(value:Article){
  const task=draftQueue.current.catch(()=>{}).then(async()=>{await cmsFetch('drafts',{method:'POST',body:JSON.stringify(articlePayload(value))})});
  draftQueue.current=task;return task;
 }
 useEffect(()=>{
  if(section!=='editor'||!article||imageUploading||publishing||busy||article===lastEdit.current||!article.date)return;
  let pending=false,active=true;
  const save=()=>{
   if(pending||article===lastEdit.current)return;
   pending=true;
   setSaving('保存中…');
   void storeDraft(article).then(()=>{
    pending=false;
    if(active){lastEdit.current=article;setSaving('草稿已自动保存');}
    if(article.type!=='chapter')setDrafts(rows=>[...rows.filter(r=>r.id!==article.id||r.type!==article.type),article]);
   }).catch(()=>{pending=false;if(active)setSaving('自动保存失败，请手动保存')});
  };
  setSaving('有未保存的修改');
  const timer=setTimeout(save,2500);
  function flush(){if(document.hidden)save()}
  function protect(event:BeforeUnloadEvent){if(lastEdit.current!==article){event.preventDefault();event.returnValue=true}}
  document.addEventListener('visibilitychange',flush);window.addEventListener('beforeunload',protect);
  return()=>{active=false;clearTimeout(timer);document.removeEventListener('visibilitychange',flush);window.removeEventListener('beforeunload',protect)};
 },[article,section,imageUploading,publishing,busy]);
 const configRequest=useRef(0);
 const importInput=useRef<HTMLInputElement>(null);
 const [json,setJson]=useState('');
 const [configLoading,setConfigLoading]=useState(false);
 const [mediaTarget,setMediaTarget]=useState('');
 async function refresh(){
  const [a,d,m]=await Promise.all([cmsFetch<Result<Article[]>>('articles'),cmsFetch<Result<Article[]>>('drafts'),cmsFetch<Result<Moment[]>>('moments')]);
  setArticles(a.data.filter(item=>['post','about'].includes(item.type)));setDrafts(d.data.filter(item=>['post','about'].includes(item.type)));setMoments(m.data);
 }
 useEffect(()=>{
  let active=true;
  cmsFetch('auth/session').then(async()=>{await refresh();if(initialSection==='editor'){lastEdit.current=emptyArticle();setArticle(lastEdit.current);}if(initialSection==='settings')await changeSection('settings');if(active){setReady(true);try{const saved=JSON.parse(localStorage.getItem('xh-publish-queue')||'[]');if(Array.isArray(saved)&&saved.length){for(const op of saved){if(op.payload&&['post','about'].includes(op.payload.type))await cmsFetch('drafts',{method:'POST',body:JSON.stringify(articlePayload({...emptyArticle(op.payload.type),...op.payload}))});}localStorage.removeItem('xh-publish-queue');await refresh();setMessage('原待发布内容已转存到草稿箱，可直接编辑并发布。');}}catch{setMessage('旧待发布内容尚未转存，请稍后刷新重试。','error');}}}).catch(()=>router.replace('/admin/login'));
  return ()=>{active=false;};
 },[router,initialSection]);
 async function action(run:()=>Promise<void>){setBusy(true);setMessage('');try{await run();}catch(error){setMessage(error instanceof Error?error.message:'操作失败');}finally{setBusy(false);}}
 function edit(item:Article){if(publishing)return;const normalized=articlePayload({...emptyArticle(item.type),...item});lastEdit.current=normalized;setSaving('');setArticle(normalized);setTagsInput((item.tags||[]).join(', '));setSection('editor');}
 async function editMediaReference(ref:MediaRef){
  await action(async()=>{
   if(['articles','drafts','about'].includes(ref.section)){
    const resource=ref.section==='drafts'?'drafts':'articles';
    const result=await cmsFetch<Result<Article[]>>(resource);
    const item=result.data.find(value=>ref.section==='about'?value.type==='about':value.id===ref.id);
    if(!item)throw new Error('引用内容已变更，请刷新图库。');edit(item);
   }else if(ref.section==='moments'){
    const result=await cmsFetch<Result<Moment[]>>('moments'),item=result.data.find(value=>value.id===ref.id);
    if(!item)throw new Error('引用说说已变更，请刷新图库。');await changeSection('moments');setMoment({...item});
   }else{await changeSection(ref.section);setMediaTarget(ref.id);setMessage(`已打开${ref.label}所在的管理栏目。`);}
  });
 }
 async function changeSection(next:Section){
  if(section==='editor'&&article&&!publishing&&next!=='editor'&&article!==lastEdit.current){
   try{await storeDraft(article);lastEdit.current=article;await refresh()}
   catch{setMessage('草稿未保存，请重试','error');return}
  }
  setMediaTarget('');
  const request=++configRequest.current;
  setSection(next);setMessage('');
  const needsConfig=['settings','albums','friends','projects'].includes(next);
  setConfigLoading(needsConfig);if(needsConfig)setJson('');
  try{
  if(next==='settings'){
   const data=await cmsFetch<Result<Record<string,unknown>>>('config');if(request===configRequest.current)setJson(JSON.stringify({...defaultSettings,...data.data,giscusConfig:data.data.giscusConfig||giscusConfig},null,2));
  }else if(['albums','friends','projects'].includes(next)){
   const data=await cmsFetch<Result<unknown[]>>(`collections/${next}`);if(request===configRequest.current)setJson(JSON.stringify(data.data,null,2));
  }
  }finally{if(request===configRequest.current)setConfigLoading(false);}
 }
 async function publishArticle(value:Article|null=article){
  if(!value||publishing||busy||imageUploading)return;
  if(!value.title.trim()&&value.type!=='about'){setMessage('请填写文章标题。','error');return;}
  if(!toBeijingDateTimeLocal(value.date)){setMessage('请选择有效的北京时间。','error');return;}
  setPublishing(true);setMessage('正在发布…','info');
  try{await draftQueue.current.catch(()=>{});const response=await cmsFetch<{results:{success:boolean;message?:string}[]}>('operations',{method:'POST',body:JSON.stringify({operations:[{operationId:crypto.randomUUID(),kind:'publish',resourceId:value.id,payload:articlePayload(value)}]})});
   if(!response.results[0]?.success)throw new Error(response.results[0]?.message||'发布失败，内容已保留');
   lastEdit.current=article;await refresh();setArticle(null);await changeSection(value.type==='chapter'?'series':value.type==='about'?'about':'articles');if(value.type==='chapter')setMediaTarget(value.seriesId||'');router.refresh();setMessage('发布成功，网站内容已更新');
  }catch(error){setMessage(error instanceof Error?error.message:'发布失败','error');}finally{setPublishing(false);}
 }
 async function uploadArticleImage(file:File){
  if(!article)throw new Error('请先打开文章编辑器');
  setMessage('正在上传图片…','info');
  try{const form=new FormData();form.append('file',file);const result=await cmsFetch<{url:string}>(`uploads?category=${article.type==='chapter'?'chapters':article.type==='about'?'about':'articles'}&owner=${encodeURIComponent(article.id)}`,{method:'POST',body:form});setMessage('图片已上传并插入正文');return result.url;}catch(error){setMessage((error as Error).message,'error');throw error;}
 }
 async function upload(file:File){setMessage('正在上传图片…','info');try{const form=new FormData();form.append('file',file);const result=await cmsFetch<{url:string}>('uploads',{method:'POST',body:form});setMessage('图片已上传');return result.url;}catch(error){setMessage((error as Error).message,'error');throw error;}}
 async function saveDraft(){if(!article||busy||imageUploading||publishing)return;if(!toBeijingDateTimeLocal(article.date)){setMessage('请选择有效的北京时间。','error');return;}await action(async()=>{await storeDraft(article);lastEdit.current=article;setSaving('已保存');await refresh();setMessage('草稿已保存');});}
 async function importMarkdown(file:File,type:'post'){
  await action(async()=>{
   if(!/\.(md|markdown)$/i.test(file.name))throw new Error('请选择 .md 或 .markdown 文件。');
   if(file.size>2*1024*1024)throw new Error('Markdown 文件不能超过 2 MB。');
   let text:string;try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}catch{throw new Error('文件编码不正确，请另存为 UTF-8 后导入。');}
   const {hasRelativeImages,...parsed}=parseMarkdownImport(text,file.name);
   const imported={...emptyArticle(type),...parsed,date:parsed.date||new Date().toISOString()};
   await cmsFetch('drafts',{method:'POST',body:JSON.stringify(imported)});await refresh();edit(imported);
   setMessage(hasRelativeImages?'已导入并保存草稿。文件包含本地图片路径，请上传图片并替换链接。':'已导入并保存草稿，可以继续编辑或预览。');
  });
 }
 const contentItems=section==='drafts'?drafts:articles.filter(item=>item.type===('post'));
 const sectionTitles:Record<Section,string>={articles:'文章',series:'专栏',moments:'说说',drafts:'草稿箱',about:'关于',settings:'网站设置',albums:'相册',friends:'友链',projects:'项目',music:'音乐',media:'图库管理',editor:'内容编辑',gpu:'GPU实验台',recovery:'版本与回收站',insights:'运行统计'};
 const activeNav:Section=section==='editor'?(article?.type==='chapter'?'series':article?.type==='about'?'about':'articles'):section;
 if(!ready)return <p className="p-10 text-slate-500">正在验证登录…</p>;
 return <div className="admin-workspace max-w-[1440px] mx-auto p-4 md:p-6"><header className="flex flex-wrap justify-between items-center gap-4 mb-6"><div><h1 className="text-3xl font-black">网站管理</h1></div><div className="flex gap-3"><button className="admin-secondary" aria-label="切换明暗模式" onClick={toggleTheme}>{isDark?<Sun size={17}/>:<Moon size={17}/>}</button><Link href="/" target="_blank" className="admin-secondary">查看网站</Link><button className="admin-secondary" onClick={()=>action(async()=>{await cmsFetch('auth/logout',{method:'POST'});localStorage.removeItem('xh-publish-queue');router.replace('/admin/login');})}>退出登录</button></div></header>
 <div className="admin-shell"><AdminNavigation section={activeNav} onSelect={next=>{if(!publishing&&!imageUploading)void action(()=>changeSection(next));}}/><div className="admin-main">
 <div className="admin-section-header"><div><p className="admin-breadcrumb">{activeNav==='gpu'?'研究工具':['settings','albums','friends','projects','music','media','insights'].includes(activeNav)?'网站管理':'内容管理'}</p><h2>{sectionTitles[activeNav]}</h2></div>
 <div id="admin-section-actions-slot" className="admin-section-actions">
 {section==='moments'&&<button disabled={busy} className="admin-button" onClick={()=>setMoment({id:`moment-${crypto.randomUUID()}`,date:new Date().toISOString(),content:'',location:'',images:[]})}><Plus size={16}/>新建说说</button>}
 {section==='drafts'&&<button disabled={busy} className="admin-button" onClick={()=>edit(emptyArticle('post'))}><Plus size={16}/>新建文章</button>}
 {['articles'].includes(section)&&<div className="admin-section-actions"><button type="button" disabled={busy} className="admin-secondary admin-import-button" onClick={()=>importInput.current?.click()}><Upload size={16}/>导入 MD</button><input ref={importInput} aria-label="导入 Markdown 文件" type="file" accept=".md,.markdown,text/markdown" disabled={busy} className="hidden" onChange={e=>{const file=e.target.files?.[0];if(file)void importMarkdown(file,'post');e.target.value='';}}/><button disabled={busy} className="admin-button" onClick={()=>edit(emptyArticle('post'))}><Plus size={16}/>新建文章</button></div>}
 {section==='editor'&&<button className="admin-secondary" onClick={()=>changeSection(activeNav)}><ArrowLeft size={16}/>返回列表</button>}
 </div>
 </div>

 <div className={section==='editor'?'':'admin-glass rounded-3xl p-5 md:p-8 shadow-lg'}>
 {(['articles','drafts'].includes(section))&&<section aria-label={`${sectionTitles[section]}列表`} className="admin-content-list">
 {contentItems.map(item=><details key={`${item.type}-${item.id}`} name="content-items" className="admin-disclosure"><summary aria-label={`展开 ${item.title||'无标题'}`}><FileText size={17}/><span className="admin-disclosure-title">{item.hidden?'[隐藏] ':item.pinned?'[置顶] ':''}{item.title||'无标题'}</span><span className="admin-disclosure-meta">{formatArticleDate(item.date)}</span><ChevronDown size={16}/></summary><div className="admin-disclosure-body"><p className="admin-detail-hint line-clamp-3">{item.description}</p><div className="admin-row-actions mt-3"><button aria-label={`编辑 ${item.title}`} className="admin-secondary" onClick={()=>edit(item)}>编辑正文</button>{section==='drafts'&&<button className="admin-button" disabled={busy||publishing} onClick={()=>void publishArticle(item)}>发布草稿</button>}<button className="admin-delete" onClick={()=>{if(confirm(section==='drafts'?'删除这篇草稿？':'移入回收站？30 天内可恢复正文和独占配图。'))action(async()=>{const result=await cmsFetch<{warnings?:string[]}>(`${section==='drafts'?'drafts':'articles'}/${encodeURIComponent(item.id)}?type=${item.type}`,{method:'DELETE'});await refresh();setMessage(result.warnings?.length?result.warnings.join('；'):'已删除，共享图片已保留');});}}>删除</button></div></div></details>)}
 {!contentItems.length&&<div className="admin-empty"><FileText size={36}/><h3>{section==='drafts'?'还没有草稿':`还没有${sectionTitles[section]}`}</h3></div>}
 </section>}
 {section==='about'&&<div className="admin-about-start"><h3>关于页面</h3><button className="admin-button" onClick={()=>edit(articles.find(a=>a.type==='about')||emptyArticle('about'))}>编辑关于</button></div>}
 {section==='editor'&&article&&<div className="admin-editor-layout" onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();void saveDraft();}}}>
  <section className="admin-writing"><div className="admin-writing-heading"><h2>{article.title||'开始新的写作'}</h2><p>{({post:'文章',chapter:'专栏章节',about:'关于页面'})[article.type]} · 正文支持 Markdown、代码与数学公式</p></div>
   <MarkdownEditor key={`${article.type}-${article.id}`} content={article.content} upload={uploadArticleImage} onUploadState={setImageUploading} onChange={content=>{if(!publishing)setArticle(previous=>previous?.id===article.id?{...previous,content}:previous);}}/>
  </section>
  <aside className="admin-article-details" aria-label="文章信息"><h2>文章信息</h2>
   {article.type!=='about'&&<label className="config-checkbox"><input type="checkbox" checked={article.commentsEnabled!==false} onChange={event=>setArticle({...article,commentsEnabled:event.target.checked})}/>开启文章评论</label>}
   {article.type==='post'&&<div className="flex flex-wrap gap-4"><label className="config-checkbox"><input type="checkbox" checked={!!article.pinned} onChange={e=>setArticle({...article,pinned:e.target.checked})}/>置顶文章</label>
   <label className="config-checkbox"><input type="checkbox" checked={!!article.hidden} onChange={e=>setArticle({...article,hidden:e.target.checked})}/>前台隐藏</label></div>}
   <label>标题<input className="admin-input" placeholder="输入标题" value={article.title} onChange={e=>setArticle({...article,title:e.target.value})}/></label>
   <label>标签（逗号分隔）<input className="admin-input" placeholder="技术, 随笔" value={tagsInput} onChange={e=>{setTagsInput(e.target.value);setArticle({...article,tags:e.target.value.split(/[,，]/).map(v=>v.trim()).filter(Boolean)});}}/></label>
   <label>发布日期（北京时间）<input type="datetime-local" className="admin-input" value={toBeijingDateTimeLocal(article.date)} aria-invalid={!toBeijingDateTimeLocal(article.date)} onChange={e=>setArticle({...article,date:e.target.value?fromBeijingDateTimeLocal(e.target.value):''})}/>{!toBeijingDateTimeLocal(article.date)&&<span role="alert" className="text-sm text-red-500">请选择有效的北京时间。</span>}</label>
   <label>心情<input className="admin-input" value={article.mood} onChange={event=>setArticle({...article,mood:event.target.value})}/></label>
   <label>摘要<textarea className="admin-input min-h-24" placeholder="简要介绍这篇内容" value={article.description} onChange={e=>setArticle({...article,description:e.target.value})}/></label>
   <ImageField label="封面地址" value={article.cover} upload={uploadArticleImage} onChange={cover=>setArticle(previous=>previous?.id===article.id?{...previous,cover}:previous)} disabled={busy||imageUploading}/>

   
  </aside>
  <div className="admin-editor-actions"><span role="status">{saving||"Ctrl / ⌘ + S 保存草稿"}</span><div><button disabled={busy||imageUploading||publishing} className="admin-secondary" onClick={()=>void saveDraft()}>保存草稿</button><button className="admin-button" disabled={busy||publishing||imageUploading||(!article.title.trim()&&article.type!=='about')} onClick={()=>void publishArticle()}>{publishing?'正在发布…':article.type==='chapter'?'发布章节':'发布文章'}</button></div></div>
 </div>}
 {section==='albums'&&<BackgroundLibraryImport onImported={async()=>{await changeSection('albums');router.refresh();}}/>}
 {section==='moments'&&<div className="space-y-3">{moment&&<details open className="admin-disclosure"><summary>编辑说说<ChevronDown size={16}/></summary><div className="admin-disclosure-body space-y-3"><label className="block">说说内容<textarea className="admin-input min-h-32" value={moment.content} onChange={e=>setMoment({...moment,content:e.target.value})}/></label><label className="block">位置<input className="admin-input" value={moment.location} onChange={e=>setMoment({...moment,location:e.target.value})}/></label><ImageField label="卡片背景图片地址" value={moment.images[0]||''} disabled={busy} upload={upload} onChange={url=>setMoment(previous=>previous?{...previous,images:url?[url,...previous.images.slice(1)]:[]}:previous)}/><p className="admin-detail-hint">图片作为卡片背景；明暗模式自动加遮罩，保证文字清晰。原有其他图片可通过前台“查看图片”浏览。</p><div className="admin-row-actions"><button disabled={busy} className="admin-button" onClick={()=>action(async()=>{await cmsFetch('moments',{method:'POST',body:JSON.stringify(momentPayload(moment))});setMoment(null);await refresh();setMessage('说说已发布');})}>发布说说</button><button className="admin-secondary" onClick={()=>setMoment(null)}>收起编辑</button></div></div></details>}{moments.map(item=><details key={item.id} name="moment-items" className="admin-disclosure"><summary><span className="admin-disclosure-title">{item.content.replace(/\s+/g,' ').slice(0,60)||'无内容'}</span><span className="admin-disclosure-meta">{item.date.slice(0,10)}</span><ChevronDown size={16}/></summary><div className="admin-disclosure-body"><p className="whitespace-pre-wrap text-sm leading-7">{item.content}</p><div className="admin-row-actions mt-3"><button className="admin-secondary" onClick={()=>setMoment({...item})}>编辑</button><button className="admin-delete" onClick={()=>{if(confirm('删除这条说说？'))action(async()=>{await cmsFetch(`moments/${item.id}`,{method:'DELETE'});await refresh();});}}>删除</button></div></div></details>)}</div>}
 {section==='series'&&<SeriesManager key={mediaTarget} initialItemId={mediaTarget} onChanged={refresh} onEdit={item=>edit({...emptyArticle('chapter'),...item})}/>}
 {section==='recovery'&&<RecoveryPanel onRestore={data=>{void refresh();edit(data)}}/>}
 {section==='insights'&&<InsightsPanel/>}
 {section==='gpu'&&<GpuConsole/>}
 {section==='music'&&<MusicManager key={mediaTarget} initialTrackId={mediaTarget}/>}
 {section==='media'&&<MediaManager onReference={ref=>void editMediaReference(ref)}/>}
 {configLoading&&<p role="status">正在读取配置…</p>}
 {['settings','albums','friends','projects'].includes(section)&&!configLoading&&<VisualConfigEditor key={`${section}-${mediaTarget}`} initialItemId={mediaTarget} kind={section as 'settings'|'albums'|'friends'|'projects'} json={json} onChange={setJson} busy={busy} upload={upload} onSave={value=>action(async()=>{
  await cmsFetch(section==='settings'?'config':`collections/${section}`,{method:'PUT',body:JSON.stringify(value)});router.refresh();setMessage('配置已保存，网站已更新');
 })}/>}

 </div>
 {section==='friends'&&<FriendApplicationSettings/>}
 {section==='settings'&&!configLoading&&json&&<details className="admin-disclosure mt-5"><summary>配置导入与导出<ChevronDown size={16}/></summary><div className="admin-disclosure-body flex flex-wrap gap-3">
 <button className="admin-secondary" onClick={()=>void action(async()=>{const file=new Blob([JSON.stringify(JSON.parse(json),null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download='site-settings.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)})}>导出网站设置</button>
 <label className="admin-secondary cursor-pointer">导入 JSON<input type="file" hidden accept=".json,application/json" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void action(async()=>{
  if(file.size>5000000)throw Error('文件过大');
  const settings=JSON.parse(await file.text());
  if(!settings||typeof settings!=='object'||Array.isArray(settings)||Object.keys(settings).some(key=>!Object.hasOwn(defaultSettings,key)&&!['chatterTitle','chatterDescription','enableLevelSystem','danmakuList'].includes(key)))throw Error('请使用本站导出的网站设置文件');
  if(!confirm('导入到编辑区？点击保存后生效。'))return;
  setJson(JSON.stringify({...JSON.parse(json),...settings},null,2));setMediaTarget(crypto.randomUUID());setMessage('已导入，请检查并保存')
 })}}/></label></div></details>}
 {section==='settings'&&<details className="admin-disclosure mt-5"><summary>账号与密码<ChevronDown size={16}/></summary><div className="admin-disclosure-body"><PasswordSettings/></div></details>}

 </div></div>
 </div>;
}
