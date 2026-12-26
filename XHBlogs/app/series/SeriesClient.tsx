'use client';
import {shelf,type Shelf} from '@/lib/reading';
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
export function SeriesDetail({series}:{series:ResolvedSeries}){
 const [query,setQuery]=useState('');
 const [progress,setProgress]=useState<Shelf>({});
 useEffect(()=>setProgress(shelf()),[series.id]);
 const paths=series.posts.map(p=>seriesArticleHref(series.id,p).split('?')[0]);
 const complete=paths.filter(href=>progress[href]?.done).length;
 const latest=paths.filter(href=>progress[href]?.progress>0&&!progress[href]?.done).sort((a,b)=>progress[b].updated-progress[a].updated)[0];
 const resume=latest||paths.find(href=>!progress[href]?.done);
 const visible=series.posts.filter(post=>[post.title,post.description,...post.tags].join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
 return <><PageHeader title={series.title} tools={<Link className="series-back" href="/series"><ArrowLeft size={16}/>全部专栏</Link>} search={<input type="search" aria-label="搜索专栏章节" placeholder="搜索本专栏章节…" value={query} onChange={event=>setQuery(event.target.value)}/>}/>
 <div className="series-intro"><BookOpen size={18}/><span>共 {series.posts.length} 章 · 已读 {complete} 章</span>
 <progress className="h-2 accent-indigo-500" max={series.posts.length||1} value={complete} aria-label="专栏阅读进度"/>
 {resume&&<Link prefetch={false} className="font-semibold text-indigo-700 dark:text-indigo-300" href={resume}>{latest||complete?'继续阅读':'开始阅读'} →</Link>}{series.description&&<p>{series.description}</p>}</div>
 <ol className="series-article-list">{visible.map(post=><li key={post.slug}><Link prefetch={false} href={seriesArticleHref(series.id,post)} className="series-article-row" data-testid="series-article"><span className="series-rank">{String(series.posts.findIndex(item=>item.slug===post.slug)+1).padStart(2,'0')}</span><div><h2 data-reading-font>{post.title}</h2>{progress[seriesArticleHref(series.id,post).split('?')[0]]?.done&&<small className="block text-center text-emerald-700 dark:text-emerald-300">✓ 已读</small>}</div><ArrowRight size={18}/></Link></li>)}</ol>
 {!visible.length&&<p role="status" className="series-empty">{query?'没有找到相关章节。':'这个专栏暂未发布章节。'}</p>}</>;
}
