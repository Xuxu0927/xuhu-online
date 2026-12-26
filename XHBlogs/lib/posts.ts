import {readTextSnapshot} from '@/lib/file-snapshot';
import fs from 'node:fs';
import path from 'node:path';
import matter from './frontmatter';
import {contentPath,readPublicConfig} from './content';
export type PostSummary={slug:string;title:string;date:string;description:string;tags:string[];cover:string;pinned?:boolean;seriesId?:string};
export function readPosts(category:'posts'|'chapters'='posts'):PostSummary[]{
 const directory=contentPath(category),config=readPublicConfig();
 if(!fs.existsSync(directory))return [];
 return fs.readdirSync(directory).filter(file=>file.endsWith('.md')).map(file=>{
  const {data}=matter(readTextSnapshot(path.join(directory,file)));
  if(data.hidden===true)return null;
  return {pinned:data.pinned===true,slug:file.slice(0,-3),title:data.title||'无标题',date:data.date,description:data.description||'',tags:Array.isArray(data.tags)?data.tags:[],cover:data.cover||config.defaultPostCover,...(category==='chapters'?{seriesId:data.seriesId}:{})};
 }).filter(post=>post!==null).sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0)||b.slug.localeCompare(a.slug));
}
