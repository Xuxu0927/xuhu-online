import fs from 'node:fs';
import path from 'node:path';
import {permanentRedirect} from 'next/navigation';
import ArticlePage from '@/components/reading/ArticlePage';
import {getContentRoot,contentPath,readCollection} from '@/lib/content';
import {articleMetadata} from '@/lib/article-metadata';
import type {SeriesRecord} from '@/lib/series-view';
export const revalidate=60;
export default async function Post({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params;
 if(/^[\p{L}\p{N}_-]{1,120}$/u.test(slug)&&!fs.existsSync(contentPath('posts',slug))){
  const file=path.join(getContentRoot(),'post-redirects.json');
  const redirects=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{};
  const target=Object.hasOwn(redirects,slug)?redirects[slug]:undefined;
  if(typeof target==='string'&&readCollection<SeriesRecord>('series').some(series=>(target===`/series/${series.id}`||series.articleIds.some(id=>target===`/series/${series.id}/${encodeURIComponent(id)}`&&fs.existsSync(contentPath('chapters',id))))))permanentRedirect(target);
 }
 return <ArticlePage slug={slug}/>;
}
export async function generateMetadata({params}:{params:Promise<{slug:string}>}){return articleMetadata((await params).slug);}

export function generateStaticParams(){return [];}
