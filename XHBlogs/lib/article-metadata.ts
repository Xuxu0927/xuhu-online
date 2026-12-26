import fs from 'node:fs';
import {readTextSnapshot} from './file-snapshot';
import matter from './frontmatter';
import {contentPath,readPublicConfig} from './content';
export function articleMetadata(slug:string,seriesId?:string){
 let file:string;try{file=contentPath(seriesId?'chapters':'posts',slug);}catch{return {title:'内容不存在'};}
 if(!fs.existsSync(file))return {title:'内容不存在'};
 const {data}=matter(readTextSnapshot(file)),config=readPublicConfig();
 if(data.hidden===true||seriesId&&data.seriesId!==seriesId)return {title:'内容不存在'};
 return {title:`${data.title} | ${config.title}`,description:data.description||config.bio};
}
