'use client';
import {shelf,type Shelf} from '@/lib/reading';
import {useState,useEffect} from 'react';
import Link from 'next/link';
import PageHeader from '@/components/PageHeader';
import SiteImage from '@/components/SiteImage';
import PublicMasonry,{MasonryItem} from '@/components/PublicMasonry';
import {formatArticleDate} from '@/lib/dates';
type Post={pinned?:boolean;slug:string;title:string;date:string;description:string;cover:string;tags:string[]};
export default function PostsClient({posts,title}:{posts:Post[];title:string}){
 const [query,setQuery]=useState('');
 const [tag,setTag]=useState(''),[order,setOrder]=useState('new'),[favorites,setFavorites]=useState(false);
 const [reading,setReading]=useState<Shelf>({});
 useEffect(()=>setReading(shelf()),[]);
 const tags=Array.from(new Set(posts.flatMap(p=>p.tags)));
 const chapters=favorites&&!tag?Object.entries(reading).filter(([href,v])=>
  href.startsWith('/series/')&&v.saved&&v.title.toLowerCase().includes(query.trim().toLowerCase())
 ).sort((a,b)=>b[1].updated-a[1].updated):[];
 const visible=posts.filter(p=>(!tag||p.tags.includes(tag))&&(!favorites||reading['/posts/'+encodeURIComponent(p.slug)]?.saved)&&[p.title,p.description,...p.tags].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  .sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||(order==='new'?1:-1)*(Date.parse(b.date)-Date.parse(a.date)));
 return <><PageHeader title={title} search={<input type="search" aria-label="搜索文章" placeholder="搜索标题、摘要或标签…" value={query} onChange={event=>setQuery(event.target.value)}/>}/>
 <div className="flex flex-wrap gap-3 mb-6 items-center text-sm">
 <select aria-label="按时间排序" value={order} onChange={e=>setOrder(e.target.value)} className="rounded-xl bg-white/80 dark:bg-slate-800 p-2"><option value="new">最新发布</option><option value="old">最早发布</option></select>
 <select aria-label="按标签筛选" value={tag} onChange={e=>setTag(e.target.value)} className="rounded-xl bg-white/80 dark:bg-slate-800 p-2"><option value="">全部标签</option>{tags.map(t=><option key={t}>{t}</option>)}</select>
 <button aria-pressed={favorites} className="rounded-xl px-3 py-2 bg-white/80 dark:bg-slate-800 aria-pressed:bg-indigo-600 aria-pressed:text-white" onClick={()=>setFavorites(!favorites)}>我的收藏</button>
 </div>
 {chapters.length>0&&<div className="mb-4 flex flex-wrap gap-3">{chapters.map(([href,v])=><Link key={href} prefetch={false} href={href} className="rounded-xl px-3 py-2 bg-white/70 dark:bg-slate-800">专栏 · {v.title}</Link>)}</div>}
 <PublicMasonry testId="post-list" className={"public-masonry-posts count-"+Math.min(3,visible.length)}>{visible.map(post=><MasonryItem key={post.slug}><article data-testid="post-card" data-post-slug={post.slug} className="post-card public-card rounded-2xl overflow-hidden bg-white/50 dark:bg-slate-800/50 backdrop-blur-xl border border-white/40 dark:border-white/10 shadow-lg"><Link prefetch={false} href={`/posts/${encodeURIComponent(post.slug)}`} className="post-card-link focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-500"><div className="post-card-cover" aria-hidden="true"><SiteImage src={post.cover} alt=""/></div><div className="post-card-shade" aria-hidden="true"/><div className="post-card-content" data-reading-font><p className="date-time text-sm text-slate-600 dark:text-slate-300 mb-2">{post.pinned&&'置顶 · '}{formatArticleDate(post.date)}</p><h2 className="font-bold text-lg leading-snug mb-2 break-words text-slate-900 dark:text-white">{post.title}</h2><p className="post-card-description text-sm leading-relaxed text-slate-700 dark:text-slate-200">{post.description}</p></div></Link></article></MasonryItem>)}</PublicMasonry>
 {!visible.length&&!chapters.length&&<p role="status" className="py-12 text-center text-slate-500">{favorites?'暂无符合条件的收藏':'没有找到相关的文章。'}</p>}</>;
}

