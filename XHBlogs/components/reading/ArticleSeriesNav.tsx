import Link from 'next/link';
import {BookOpen,ArrowLeft,ArrowRight} from 'lucide-react';
import {readSeries} from '@/lib/series';
import {seriesPosition,seriesArticleHref} from '@/lib/series-view';
import '@/app/series/series.css';
export default function ArticleSeriesNav({slug,preferred,compact=false,chapter=false}:{slug:string;preferred?:string;compact?:boolean;chapter?:boolean}){
 const memberships=readSeries().filter(series=>(!chapter||series.id===preferred)&&series.posts.some(post=>post.slug===slug&&Boolean(post.seriesId)===chapter));
 if(!memberships.length)return null;
 if(compact)return <div className="series-memberships"><BookOpen size={15}/><span>{chapter?'所属专栏':'收录于'}</span>{memberships.map(series=><Link prefetch={false} key={series.id} href={`/series/${series.id}`}>{series.title}</Link>)}</div>;
 const active=memberships.find(series=>series.id===preferred)||memberships[0],position=seriesPosition(active,slug)!;
 const articleHref=(id:string)=>seriesArticleHref(active.id,active.posts.find(post=>post.slug===id)!);
 return <section aria-label="专栏阅读" className="series-reading-nav"><div className="series-reading-heading"><Link prefetch={false} href={`/series/${active.id}`}><BookOpen size={18}/>{active.title}</Link><span>第 {position.index+1} / {active.posts.length} 章</span></div>
 {memberships.length>1&&<div className="series-memberships">切换专栏：{memberships.map(series=><Link prefetch={false} key={series.id} aria-current={series.id===active.id?'page':undefined} scroll={false} href={`/posts/${encodeURIComponent(slug)}?series=${encodeURIComponent(series.id)}`}>{series.title}</Link>)}</div>}
 <div className="series-reading-links">{position.previous?<Link prefetch={false} aria-label={`上一篇：${position.previous.title}`} href={articleHref(position.previous.slug)}><ArrowLeft size={17}/><span><small>上一篇</small>{position.previous.title}</span></Link>:<span className="series-edge">这是专栏第一篇</span>}{position.next?<Link prefetch={false} aria-label={`下一篇：${position.next.title}`} href={articleHref(position.next.slug)}><span><small>下一篇</small>{position.next.title}</span><ArrowRight size={17}/></Link>:<span className="series-edge">已读到专栏最后一篇</span>}</div></section>;
}
