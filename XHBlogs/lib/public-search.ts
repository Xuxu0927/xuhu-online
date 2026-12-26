import fs from 'node:fs';
import {contentPath,readCollection} from './content';
import matter from './frontmatter';
import {readTextSnapshot} from './file-snapshot';
import {readPosts,type PostSummary} from './posts';
import {readSeries} from './series';
import {seriesArticleHref} from './series-view';
import {prepareMarkdown} from './prepare-markdown';
import {buildSearchSections,searchExcerpt,type SearchSection} from './search-sections';
import type {Project} from '@/data/projects';

export type Match={title:string;href:string;kind:string;snippet:string;date?:string;section?:string};
type Cached={raw:string;title:string;sections:SearchSection[];size:number};
const cache=new Map<string,Cached>();
let bytes=0;
function articleSections(file:string,title:string){
 const raw=readTextSnapshot(file);
 const prev=cache.get(file);
 if(prev?.raw===raw&&prev.title===title)return prev.sections;
 if(prev){cache.delete(file);bytes-=prev.size;}
 const source=matter(raw);
 if(source.data.hidden===true)return [];
 const sections=buildSearchSections(prepareMarkdown(source.content,title));
 const size=2*(raw.length+JSON.stringify(sections).length);
 if(size<=8*1024*1024){
  cache.set(file,{raw,title,sections,size});
  bytes+=size;
  while(cache.size>200||bytes>8*1024*1024){
   const key=cache.keys().next().value!;
   bytes-=cache.get(key)!.size;
   cache.delete(key);
  }
 }
 return sections;
}

export function searchPublic(raw:string,seriesId?:string):Match[]{
 const q=raw.trim().toLowerCase();
 if(!q||q.length>100)return [];
 const hits=new Map<string,Match&{rank:number}>();
 function record(hit:Match,rank:number){
  if(rank<(hits.get(hit.href)?.rank??Infinity))hits.set(hit.href,{...hit,rank});
 }
 function rankTitle(title:string){
  const heading=title.toLowerCase();
  return heading===q?0:heading.startsWith(q)?1:heading.includes(q)?2:Infinity;
 }
 function add(kind:string,title:string,href:string,text:string,date?:string){
  const rank=Math.min(rankTitle(title),text.toLowerCase().includes(q)?4:Infinity);
  if(Number.isFinite(rank))record({kind,title,href,date,snippet:searchExcerpt(text,q)},rank);
 }
 function article(p:PostSummary,href:string,kind:string){
  const file=contentPath(p.seriesId?'chapters':'posts',p.slug);
  if(!fs.existsSync(file))return;
  add(kind,p.title,href,[p.description,...p.tags].join(' '),p.date);
  for(const section of articleSections(file,p.title)){
   const rank=Math.min(rankTitle(section.title),section.text.toLowerCase().includes(q)?3:Infinity,section.terms.toLowerCase().includes(q)?4:Infinity);
   if(!Number.isFinite(rank))continue;
   const target=section.id?href+'#'+encodeURIComponent(section.id):href;
   record({kind,title:p.title,section:section.title||undefined,href:target,date:p.date,snippet:searchExcerpt(section.text,q)},rank);
  }
 }
 if(seriesId===undefined)for(const p of readPosts())article(p,'/posts/'+encodeURIComponent(p.slug),'文章');
 for(const series of readSeries()){
  if(seriesId!==undefined&&series.id!==seriesId)continue;
  if(seriesId===undefined)add('专栏',series.title,'/series/'+encodeURIComponent(series.id),series.description);
  for(const p of series.posts)if(p.seriesId||seriesId!==undefined)article(p,seriesArticleHref(series.id,p),series.title);
 }
 if(seriesId===undefined){
  for(const p of readCollection<Project>('projects'))add('项目',p.name,'/projects#project-'+encodeURIComponent(p.id),[p.description,...p.tags].join(' '));
  const dir=contentPath('moments');
  if(fs.existsSync(dir))for(const file of fs.readdirSync(dir).filter(x=>/^[\p{L}\p{N}_-]{1,120}\.md$/u.test(x))){
   const id=file.slice(0,-3),{content,data}=matter(readTextSnapshot(contentPath('moments',id)));
   if(data.hidden===true)continue;
   add('说说',content.trim().slice(0,30)||'说说','/moments#moment-'+encodeURIComponent(id),[data.location,content].join(' '));
  }
 }
 return [...hits.values()].sort((a,b)=>a.rank-b.rank).slice(0,40).map(({title,href,kind,snippet,date,section})=>({title,href,kind,snippet,date,section}));
}
