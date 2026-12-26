import fs from 'node:fs';
import {contentPath,readCollection} from './content';
import matter from './frontmatter';
import {readTextSnapshot} from './file-snapshot';
import {readPosts,type PostSummary} from './posts';
import {readSeries} from './series';
import {seriesArticleHref} from './series-view';
import type {Project} from '@/data/projects';

export type Match={title:string;href:string;kind:string;snippet:string;date?:string};
export function searchPublic(raw:string):Match[]{
 const q=raw.trim().toLowerCase();
 if(!q||q.length>100)return [];
 const hits:(Match&{rank:number})[]=[];
 function add(kind:string,title:string,href:string,text:string,date?:string){
  const body=text.replace(/\s+/g,' '),i=body.toLowerCase().indexOf(q),j=title.toLowerCase().indexOf(q);
  if(i<0&&j<0)return;
  const start=Math.max(0,i-35);
  hits.push({kind,title,href,date,rank:j===0?0:j>0?1:2,snippet:(start?'…':'')+body.slice(start,start+110)+(body.length>start+110?'…':'')});
 }
 function article(p:PostSummary,href:string,kind:string){
  const path=contentPath(p.seriesId?'chapters':'posts',p.slug);
  if(!fs.existsSync(path))return;
  const {content}=matter(readTextSnapshot(path));
  add(kind,p.title,href,[p.description,...p.tags,content].join(' '),p.date);
 }
 for(const p of readPosts())article(p,'/posts/'+encodeURIComponent(p.slug),'文章');
 for(const s of readSeries()){
  add('专栏',s.title,'/series/'+encodeURIComponent(s.id),s.description);
  for(const p of s.posts)if(p.seriesId)article(p,seriesArticleHref(s.id,p),s.title);
 }
 for(const p of readCollection<Project>('projects'))add('项目',p.name,'/projects#project-'+encodeURIComponent(p.id),[p.description,...p.tags].join(' '));
 const dir=contentPath('moments');
 if(fs.existsSync(dir))for(const file of fs.readdirSync(dir).filter(x=>/^[\p{L}\p{N}_-]{1,120}\.md$/u.test(x))){
  const id=file.slice(0,-3),{content,data}=matter(readTextSnapshot(contentPath('moments',id)));
  add('说说',content.trim().slice(0,30)||'说说','/moments#moment-'+encodeURIComponent(id),[data.location,content].join(' '));
 }
 return hits.sort((a,b)=>a.rank-b.rank).slice(0,40).map(({title,href,kind,snippet,date})=>({title,href,kind,snippet,date}));
}
