import {readPublicConfig} from '@/lib/content';
import {readPosts} from '@/lib/posts';
import {readSeries} from '@/lib/series';
import {seriesArticleHref} from '@/lib/series-view';
export const dynamic='force-dynamic';
const xml=(s:string)=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function GET(){
 const cfg=readPublicConfig(),url=cfg.siteUrl.replace(/\/$/,'');
 const posts=readPosts().map(p=>({...p,href:'/posts/'+encodeURIComponent(p.slug)}));
 for(const s of readSeries())for(const p of s.posts)if(p.seriesId)posts.push({...p,href:seriesArticleHref(s.id,p)});
 const items=posts.sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).slice(0,40).map(p=>{
  const href=xml(url+p.href);
  return '<item><title>'+xml(p.title)+'</title><link>'+href+'</link><guid>'+href+'</guid><description>'+xml(p.description||p.title)+'</description>'+(Number.isFinite(Date.parse(p.date))?'<pubDate>'+new Date(p.date).toUTCString()+'</pubDate>':'')+'</item>';
 });
 return new Response('<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>'+xml(cfg.title)+'</title><link>'+xml(url)+'</link><description>'+xml(cfg.bio||cfg.title)+'</description>'+items.join('')+'</channel></rss>',{headers:{'Content-Type':'application/rss+xml; charset=utf-8','Cache-Control':'no-cache'}});
}
