import fs from 'node:fs';
import type {Metadata} from 'next';
import {readTextSnapshot} from './file-snapshot';
import matter from './frontmatter';
import {contentPath,readPublicConfig} from './content';
import {readSeries} from './series';

export function shareSummary(text:string,description:string,title:string){
 const custom=description.trim();
 // Older notebook imports used a generated label that only repeated the title.
 const generated=custom.match(/^.+笔记\s*[·•]\s*(.+)$/u);
 if(custom&&(!generated||!title.endsWith(generated[1])))return custom;
 const headings:string[]=[],paragraphs:string[]=[];
 let fence='';
 for(const raw of text.split(/\r?\n/)){
  const line=raw.trim();
  if(fence){if(line.startsWith(fence))fence='';continue;}
  const open=line.match(/^(`{3,}|~{3,}|\$\$)/)?.[0];
  if(open){if(line===open||!line.endsWith(open))fence=open;continue;}
  if(!line||/[<>$\\]/.test(line))continue;
  const clean=line.replace(/!?\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/[*`~]/g,'').trim();
  const heading=clean.match(/^#{1,6}\s+(.+)/)?.[1];
  if(heading&&heading!==title&&!headings.includes(heading))headings.push(heading);
  else if(!heading&&clean.length>=12&&paragraphs.length<2)paragraphs.push(clean);
  if(headings.length>=7)break;
 }
 return (headings.length>1?headings.join('、'):paragraphs[0]||headings[0]||custom||title).slice(0,150);
}

export function articleMetadata(slug:string,seriesId?:string):Metadata{
 const missing={title:'内容不存在',robots:{index:false}};
 let file:string;
 try{file=contentPath(seriesId?'chapters':'posts',slug);}catch{return missing;}
 if(!fs.existsSync(file))return missing;
 const {data,content}=matter(readTextSnapshot(file));
 if(data.hidden||seriesId&&(data.seriesId!==seriesId||!readSeries().some(s=>s.id===seriesId&&s.articleIds.includes(slug))))return missing;
 const config=readPublicConfig(),base=config.siteUrl.replace(/\/$/,'');
 const url=base+(seriesId?'/series/'+encodeURIComponent(seriesId):'/posts')+'/'+encodeURIComponent(slug);
 const title=data.title+' | '+config.title,description=shareSummary(content,data.description,data.title);
 const image=data.cover||config.defaultPostCover;
 const images:string[]=[];
 try{const cover=new URL(image,base);if(image&&/^https?:$/.test(cover.protocol))images.push(cover.href);}catch{/* A malformed cover should not prevent reading. */}
 return {title,description,alternates:{canonical:url,types:{'application/rss+xml':base+'/feed.xml'}},
  openGraph:{type:'article',title:data.title,description,siteName:config.title,url,images},
  twitter:{card:'summary_large_image',title:data.title,description,images}};
}
