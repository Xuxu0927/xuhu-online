'use client';
import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {Plus,Upload,ChevronDown,ChevronUp,BookOpen,FileText} from 'lucide-react';
import DirectoryImport from './DirectoryImport';
import AdminActions from './AdminActions';
import ImageField from './ImageField';
import {cmsFetch} from './cms-client';
import {useFeedback} from '../ToastProvider';
import {parseMarkdownImport} from '@/lib/markdown-import';
import {formatArticleDate} from '@/lib/dates';
import type {ArticlePayload} from '@/lib/article-payload';
import type {SeriesRecord} from '@/lib/series-view';

type Chapter=ArticlePayload&{version?:string;hasDraft?:boolean;type:'chapter';seriesId:string};
type Result<T>={data:T};
const fresh=(seriesId:string):Chapter=>({id:`chapter-${crypto.randomUUID()}`,type:'chapter',seriesId,title:'',description:'',content:'',tags:[],cover:'',date:new Date().toISOString(),mood:'',commentsEnabled:true});
export default function SeriesManager({initialItemId='',onEdit,onDirty}:{initialItemId?:string;onEdit:(chapter:ArticlePayload,existing:boolean)=>void|Promise<void>;onDirty:(value:boolean)=>void}){
 const [ordinary,setOrdinary]=useState<ArticlePayload[]>([]),[search,setSearch]=useState('');
 const [series,setSeries]=useState<SeriesRecord[]>([]),[chapters,setChapters]=useState<Chapter[]>([]),[drafts,setDrafts]=useState<Chapter[]>([]);
 const [expanded,setExpanded]=useState(initialItemId),[ready,setReady]=useState(false),[busy,setBusy]=useState(false);
 const importer=useRef<HTMLInputElement>(null),importSeries=useRef('');
 const feedback=useFeedback(),router=useRouter();
 const [baseline,setBaseline]=useState<SeriesRecord[]>([]);
 const [loadError,setLoadError]=useState('');
 const dirty=JSON.stringify(series)!==JSON.stringify(baseline);
 useEffect(()=>onDirty(dirty),[dirty,onDirty]);
 async function load(){
  const [groups,posts,working,articles]=await Promise.all([cmsFetch<Result<SeriesRecord[]>>('collections/series'),cmsFetch<Result<Chapter[]>>('chapters?summary=true'),cmsFetch<Result<Chapter[]>>('drafts?type=chapter&summary=true'),cmsFetch<Result<ArticlePayload[]>>('articles?summary=true')]);
  setOrdinary(articles.data.filter(article=>article.type==='post'));
  setBaseline(groups.data);setSeries(groups.data);setLoadError('');setChapters(posts.data);setDrafts(working.data);
 }
 useEffect(()=>{let active=true;load().then(()=>{if(active)setReady(true);}).catch(error=>{if(active)setLoadError((error as Error).message)});return()=>{active=false;};},[feedback]);
 function patch(id:string,value:Partial<SeriesRecord>){setSeries(current=>current.map(item=>item.id===id?{...item,...value}:item));}
 function moveGroup(index:number,direction:number){setSeries(current=>{const next=[...current];[next[index],next[index+direction]]=[next[index+direction],next[index]];return next;});}
 function moveChapter(item:SeriesRecord,index:number,direction:number){const next=[...item.articleIds];[next[index],next[index+direction]]=[next[index+direction],next[index]];patch(item.id,{articleIds:next});}
 async function save(){
  if(!dirty)return;
  if(series.some(item=>!item.title.trim()))throw new Error('请填写每个专栏的名称');
  await cmsFetch('collections/series',{method:'PUT',body:JSON.stringify(series)});setBaseline(series);onDirty(false);router.refresh();
 }
 async function run(work:()=>Promise<void>){if(busy)return;setBusy(true);try{await work();}catch(error){feedback((error as Error).message,'error');}finally{setBusy(false);}}
 async function requireSaved(id?:string){
  if(!dirty)return;
  // Creating the first chapter of a new series may create its parent, never commit unrelated edits.
  const existing=series.filter(item=>item.id!==id);
  if(id&&!baseline.some(item=>item.id===id)&&series.some(item=>item.id===id)&&JSON.stringify(existing)===JSON.stringify(baseline)){
   await save();return;
  }
  throw new Error('专栏有未保存的修改，请先点击“保存专栏”。');
 }
 async function membership(articleId:string,seriesId:string|null){
  await run(async()=>{
   await requireSaved(seriesId||undefined);
   await cmsFetch('series-membership',{method:'POST',body:JSON.stringify({articleId,seriesId})});
   await load();router.refresh();
   feedback(seriesId?'文章已收录到专栏，可在专栏内继续完整编辑':'文章已移出专栏，已恢复到普通文章');
  });
 }
 async function upload(file:File){const form=new FormData();form.append('file',file);const result=await cmsFetch<{url:string}>('uploads',{method:'POST',body:form});feedback('封面已上传，保存专栏后生效');return result.url;}
 async function importFiles(files:File[]){
  const owner=importSeries.current;
  await run(async()=>{
   await requireSaved(owner);let count=0,relative=false;
   const prepared:Chapter[]=[];
   for(const file of files){
    if(!/\.(md|markdown)$/i.test(file.name)||file.size>2*1024*1024)throw new Error('请选择不超过 2 MB 的 Markdown 文件');
    let text:string;try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}catch{throw new Error(`${file.name} 需要使用 UTF-8 编码`);}
    const {hasRelativeImages,...parsed}=parseMarkdownImport(text,file.name);relative=relative||hasRelativeImages;
    prepared.push({...fresh(owner),...parsed,date:parsed.date||new Date().toISOString()});
   }
   try{for(const chapter of prepared){await cmsFetch('drafts',{method:'POST',body:JSON.stringify({...chapter,expectedVersion:'new'})});count++;}}
   finally{await load();}
   feedback(`已导入 ${count} 个章节草稿，可分别编辑并发布。${relative?'本地图片请在编辑器中上传替换。':''}`);
  });
 }
 async function remove(chapter:Chapter,draft=false){
  if(!confirm(draft?'删除这个章节草稿？':'删除这个章节及其独占图片？共享图片会保留。'))return;
  await run(async()=>{await requireSaved();await cmsFetch(draft?`drafts/${encodeURIComponent(chapter.id)}?type=chapter${chapter.version?'&expectedVersion='+encodeURIComponent(chapter.version):''}`:`chapters/${encodeURIComponent(chapter.id)}?seriesId=${encodeURIComponent(chapter.seriesId)}`,{method:'DELETE'});await load();router.refresh();feedback(draft?'章节草稿已删除':'章节已删除，共享图片已保留');});
 }
 if(loadError)return <div role="alert">{loadError} <button className="admin-secondary" onClick={()=>void run(async()=>{await load();setReady(true)})}>重试</button></div>;
 if(!ready)return <p role="status">正在读取专栏内容…</p>;
 return <section aria-label="专栏管理"><AdminActions><button className="admin-button" disabled={busy} onClick={()=>{const item={id:crypto.randomUUID(),title:'',description:'',cover:'',articleIds:[]};setSeries(current=>[...current,item]);setExpanded(item.id);}}><Plus size={16}/>新建专栏</button><button className="admin-secondary" disabled={busy} onClick={()=>void run(async()=>{await save();feedback('专栏已保存，前台已更新');})}>{busy?'处理中…':'保存专栏'}</button></AdminActions>
 
 <input ref={importer} type="file" multiple accept=".md,.markdown,text/markdown" className="hidden" aria-label="导入专栏 Markdown" disabled={busy} onChange={event=>{const files=Array.from(event.target.files||[]);if(files.length)void importFiles(files);event.target.value='';}}/>
 <fieldset disabled={busy}><div className="space-y-3">{series.map((item,index)=>{
  const working=drafts.filter(chapter=>chapter.seriesId===item.id),published=item.articleIds.flatMap(id=>{const chapter=chapters.find(value=>value.id===id&&value.seriesId===item.id);return chapter?[chapter]:[];});
  const edit=(chapter:Chapter,existing=true)=>void run(async()=>{
   if(existing){
    if(dirty&&!confirm('专栏还有未保存的调整。放弃调整并打开章节？'))return;
   }else await requireSaved(item.id);
   await onEdit(chapter,existing);onDirty(false);
  });
  return <details key={item.id} name="series-items" className="admin-disclosure" open={expanded===item.id} onToggle={event=>{if(event.currentTarget.open)setExpanded(item.id);else setExpanded(current=>current===item.id?'':current);}}><summary><BookOpen size={17}/><span className="admin-disclosure-title">{item.title||'未命名专栏'}</span><span className="admin-disclosure-meta">{published.length} 章 · {working.length} 草稿</span><ChevronDown size={16}/></summary><div className="admin-disclosure-body">
  <div className="config-fields"><label>专栏名称<input aria-label="专栏名称" className="admin-input" maxLength={120} value={item.title} onChange={event=>patch(item.id,{title:event.target.value})}/></label><label>专栏简介<textarea aria-label="专栏简介" className="admin-input" rows={3} maxLength={2000} value={item.description||''} onChange={event=>patch(item.id,{description:event.target.value})}/></label><ImageField label="专栏封面" value={item.cover||''} onChange={cover=>patch(item.id,{cover})} upload={upload} disabled={busy}/></div>
  <div className="series-chapter-heading"><h3>章节管理</h3><div className="admin-row-actions"><DirectoryImport seriesId={item.id} disabled={busy} beforeImport={()=>requireSaved(item.id)} onImported={load}/><button className="admin-secondary" type="button" onClick={()=>{importSeries.current=item.id;importer.current?.click();}}><Upload size={16}/>导入章节 MD</button><button className="admin-button" type="button" onClick={()=>edit(fresh(item.id),false)}><Plus size={16}/>新建章节</button></div></div>
  <section aria-label="收录普通文章" className="space-y-2 mb-5"><h4>从普通文章收录</h4><label>搜索普通文章<input type="search" className="admin-input" value={search} onChange={event=>setSearch(event.target.value)} placeholder="按标题或标签搜索"/></label><div className="max-h-64 overflow-y-auto space-y-2">{ordinary.filter(article=>`${article.title} ${article.tags.join(' ')}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).map(article=><div key={article.id} className="flex items-center justify-between gap-3"><span>{article.title}</span><button className="admin-secondary" type="button" aria-label={`收录文章 ${article.title}`} onClick={()=>void membership(article.id,item.id)}>收录到此专栏</button></div>)}{!ordinary.length&&<p className="admin-detail-hint">暂无可收录的普通文章，请先在文章管理中创建并发布。</p>}</div></section>
  {working.length>0&&<section aria-label="章节草稿" className="space-y-2 mb-5"><h4 className="admin-detail-hint">章节草稿 · {working.length}</h4>{working.map(chapter=><details key={chapter.id} className="admin-disclosure" name="chapter-items"><summary><FileText size={16}/><span className="admin-disclosure-title">{chapter.title||'未命名章节'}</span><span className="admin-disclosure-meta">草稿</span><ChevronDown size={15}/></summary><div className="admin-disclosure-body"><p className="admin-detail-hint">{chapter.description||''}</p><div className="admin-row-actions mt-3"><button className="admin-secondary" type="button" onClick={()=>edit(chapter)}>编辑草稿</button><button className="admin-delete" type="button" onClick={()=>void remove(chapter,true)}>删除草稿</button></div></div></details>)}</section>}
  <section aria-label="已发布章节" className="space-y-2"><h4 className="admin-detail-hint mb-3">已发布 · {published.length} 章（调整顺序后保存专栏）</h4>{published.map((chapter,chapterIndex)=><details key={chapter.id} name="chapter-items" className="admin-disclosure"><summary><span className="series-chapter-rank">{String(chapterIndex+1).padStart(2,'0')}</span><span className="admin-disclosure-title">{chapter.hasDraft?'[有草稿] ':''}{chapter.title}</span><span className="admin-disclosure-meta">{formatArticleDate(chapter.date)}</span><ChevronDown size={15}/></summary><div className="admin-disclosure-body"><p className="admin-detail-hint">{chapter.description||'专栏独立章节'}</p><div className="admin-row-actions mt-3"><button className="admin-secondary" type="button" onClick={()=>edit(chapter)}>编辑章节</button><a className="admin-secondary" href={`/series/${item.id}/${encodeURIComponent(chapter.id)}`} target="_blank" rel="noreferrer">查看章节</a><button className="admin-secondary" type="button" aria-label={`上移章节 ${chapter.title}`} disabled={chapterIndex===0} onClick={()=>moveChapter(item,chapterIndex,-1)}><ChevronUp size={15}/></button><button className="admin-secondary" type="button" aria-label={`下移章节 ${chapter.title}`} disabled={chapterIndex===published.length-1} onClick={()=>moveChapter(item,chapterIndex,1)}><ChevronDown size={15}/></button><button className="admin-secondary" type="button" onClick={()=>void membership(chapter.id,null)}>移回普通文章</button><button className="admin-delete" type="button" onClick={()=>void remove(chapter)}>删除章节</button></div></div></details>)}</section>
  <div className="admin-row-actions mt-5"><button className="admin-secondary" type="button" disabled={index===0} onClick={()=>moveGroup(index,-1)}><ChevronUp size={15}/>专栏上移</button><button className="admin-secondary" type="button" disabled={index===series.length-1} onClick={()=>moveGroup(index,1)}><ChevronDown size={15}/>专栏下移</button><button className="admin-delete" type="button" disabled={Boolean(published.length||working.length)} title={published.length||working.length?'请先删除章节和草稿，以免丢失内容':undefined} onClick={()=>{if(confirm('删除这个空专栏？保存后生效。'))setSeries(current=>current.filter(value=>value.id!==item.id));}}>删除专栏</button></div>
  </div></details>;
 })}</div></fieldset>{!series.length&&<div className="admin-empty"><BookOpen size={36}/><h3>还没有专栏</h3><p>点击右上角新建专栏，然后直接写作或导入章节。</p></div>}</section>;
}
