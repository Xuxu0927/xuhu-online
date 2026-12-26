'use client';
import {SearchResults} from '@/components/SearchBar';
import {useFeedback} from '@/components/ToastProvider';
import {shelf,resetReading,type Shelf} from '@/lib/reading';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {BookOpen,ArrowRight,ArrowLeft} from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import SiteImage from '@/components/SiteImage';
import PublicMasonry,{MasonryItem} from '@/components/PublicMasonry';
import type {ResolvedSeries} from '@/lib/series-view';
import {seriesArticleHref} from '@/lib/series-view';
import './series.css';

export function SeriesIndex({series,title}:{series:ResolvedSeries[];title:string}){
 const [query,setQuery]=useState('');
 const visible=series.filter(item=>[item.title,item.description,...item.posts.map(post=>post.title)].join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
 return <><PageHeader title={title} search={<input aria-label="搜索专栏" type="search" placeholder="搜索专栏或章节…" value={query} onChange={event=>setQuery(event.target.value)}/>}/>
 <PublicMasonry className="series-grid">{visible.map(item=><MasonryItem key={item.id}><Link href={`/series/${encodeURIComponent(item.id)}`} className={`series-card public-card ${item.cover?'has-background':''}`} data-testid="series-card">{item.cover?<SiteImage src={item.cover} alt="" className="series-card-cover"/>:<div className="series-card-cover series-cover-placeholder"><BookOpen size={40}/></div>}<div className="series-card-shade" aria-hidden="true"/><div className="series-card-body"><span className="series-count"><BookOpen size={15}/>{item.posts.length} 章</span><h2 data-reading-font>{item.title}</h2>{item.description&&<p data-reading-font>{item.description}</p>}<span className="series-open">进入专栏<ArrowRight size={16}/></span></div></Link></MasonryItem>)}</PublicMasonry>
 {!visible.length&&<p role="status" className="series-empty">{query?'没有找到相关专栏。':'专栏正在整理中，敬请期待。'}</p>}</>;
}
function ResetReading({path,title,onReset}:{path:string;title:string;onReset:()=>void}){
 const feedback=useFeedback();
 return <button type="button" className="series-reset" title={'重新学习 · '+title} onClick={()=>{
  if(!resetReading(path,title)){feedback('未能重置阅读进度','error');return;}
  onReset();feedback('已重置本章进度，收藏已保留');
 }}>重新学习</button>;
}
export function SeriesDetail({series}:{series:ResolvedSeries}){
 const [query,setQuery]=useState(''),[titlesOnly,setTitlesOnly]=useState(false);
 const [progress,setProgress]=useState<Shelf>({});
 useEffect(()=>{
  const read=()=>setProgress(shelf());
  read();window.addEventListener('pageshow',read);window.addEventListener('storage',read);
  return()=>{window.removeEventListener('pageshow',read);window.removeEventListener('storage',read);};
 },[series.id]);
 const chapters=series.posts.map((post,index)=>{
  const href=seriesArticleHref(series.id,post),path=href.split('?')[0];
  return {post,index,href,path,entry:progress[path]};
 });
 const study=chapters.filter(c=>!c.post.outline);
 const complete=study.filter(c=>c.entry?.done).length;
 const latest=study.filter(c=>c.entry?.progress>0&&!c.entry.done).sort((a,b)=>b.entry.updated-a.entry.updated)[0];
 const resume=latest||study.find(c=>!c.entry?.done);
 const search=query.trim().toLowerCase();
 const visible=chapters.filter(c=>c.post.title.toLowerCase().includes(search));
 return <>
  <PageHeader title={series.title} tools={<Link className="series-back" href="/series"><ArrowLeft size={16}/>全部专栏</Link>}
   search={<div className="relative"><input type="search" maxLength={100} aria-label="搜索专栏章节"
    style={{paddingRight:'6rem'}} placeholder={titlesOnly?'筛选章节名称…':'搜索本专栏全文…'} value={query} onChange={e=>setQuery(e.target.value)}/>
    <select aria-label="专栏搜索范围" className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium rounded-md py-1 px-1 bg-transparent dark:bg-slate-800" value={titlesOnly?'title':'all'} onChange={e=>setTitlesOnly(e.target.value==='title')}>
     <option value="all">全文</option><option value="title">章节名</option>
    </select></div>}/>
  <div className="series-intro">
   <BookOpen size={18}/><span>共 {chapters.length} 章{chapters.length>study.length&&' · 提纲 '+(chapters.length-study.length)+' 章'}{study.length>0&&' · 已读 '+complete+' / '+study.length+' 章'}</span>
   {study.length>0&&<progress className="h-2 accent-indigo-500" max={study.length} value={complete} aria-label="专栏阅读进度"/>}
   {resume&&<Link prefetch={false} className="font-semibold text-indigo-700 dark:text-indigo-300" href={resume.href}>{latest||complete?'继续阅读':'开始阅读'} →</Link>}
   {series.description&&<p>{series.description}</p>}
  </div>
  {search&&!titlesOnly?
   <section aria-label="专栏搜索结果" className="rounded-2xl bg-white/85 text-slate-900 dark:bg-slate-900/90 dark:text-slate-100 p-3">
    <SearchResults query={query} series={series.id}/>
   </section>:
   <>
    <ol className="series-article-list">{visible.map(({post,index,href,path,entry})=>
     <li key={post.slug} className="series-chapter">
      <Link prefetch={false} href={href} className="series-article-row" data-testid="series-article">
       <span className="series-rank">{String(index+1).padStart(2,'0')}</span>
       <div><h2 data-reading-font>{post.title}</h2>
        {post.outline?<small className="block text-center text-slate-600 dark:text-slate-300">提纲</small>:
         entry?.done?<small className="block text-center text-emerald-700 dark:text-emerald-300">✓ 已读</small>:
         entry?.progress>0&&<small className="block text-center">{Math.round(entry.progress*100)}%{entry.sectionTitle?' · '+entry.sectionTitle:''}</small>}
       </div><ArrowRight size={18}/>
      </Link>
      {!post.outline&&entry?.done&&<ResetReading path={path} title={post.title} onReset={()=>setProgress(shelf())}/>}
     </li>
    )}</ol>
    {!visible.length&&<p role="status" className="series-empty">{query?'没有找到相关章节。':'这个专栏暂未发布章节。'}</p>}
   </>}
 </>;
}
