import {readTextSnapshot} from '@/lib/file-snapshot';
import fs from 'node:fs';
import path from 'node:path';
import matter from './frontmatter';
import {contentPath,readPublicConfig} from './content';
export type PostSummary={slug:string;title:string;date:string;description:string;tags:string[];cover:string;featured?:boolean;outline?:boolean;pinned?:boolean;seriesId?:string};
/** Only headings and separators. Even a single sentence or formula counts as content. */
export function isOutline(content:string){
 return !content.replace(/<!--[\s\S]*?-->/g,'').split(/\r?\n/).some(line=>
  !/^(?:#{1,6}(?:\s.*)?|[-_*]{3,}|<br\s*\/?>|&nbsp;)?$/i.test(line.trim()));
}
export function readPosts(category:'posts'|'chapters'='posts'):PostSummary[]{
 const directory=contentPath(category),config=readPublicConfig();
 if(!fs.existsSync(directory))return [];
 return fs.readdirSync(directory).filter(file=>file.endsWith('.md')).map(file=>{
  const {data,content}=matter(readTextSnapshot(path.join(directory,file)));
  if(data.hidden===true)return null;
  return {pinned:data.pinned===true,slug:file.slice(0,-3),title:data.title||'无标题',date:data.date,description:data.description||'',tags:Array.isArray(data.tags)?data.tags:[],cover:data.cover||config.defaultPostCover,...(category==='chapters'?{
   seriesId:data.seriesId,outline:data.outline??isOutline(content)
  }:{featured:data.featured!==false})};
 }).filter(post=>post!==null).sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0)||b.slug.localeCompare(a.slug));
}
