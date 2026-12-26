import type {PostSummary} from './posts';
export type SeriesRecord={id:string;title:string;description?:string;cover?:string;articleIds:string[]};
export type ResolvedSeries=SeriesRecord&{description:string;cover:string;posts:PostSummary[]};
export function resolveSeries(records:SeriesRecord[],posts:PostSummary[]):ResolvedSeries[]{
 const byId=new Map(posts.map(post=>[post.slug,post]));
 return records.map(record=>{
  const selected=[...new Set(record.articleIds||[])].flatMap(id=>{const post=byId.get(id);return post?[post]:[];});
  return {...record,description:record.description||'',cover:record.cover||selected[0]?.cover||'',posts:selected};
 });
}
export function seriesPosition(series:ResolvedSeries,slug:string){
 const index=series.posts.findIndex(post=>post.slug===slug);
 return index<0?null:{index,previous:series.posts[index-1]||null,next:series.posts[index+1]||null};
}
export function seriesArticleHref(seriesId:string,post:PostSummary){
 return post.seriesId?`/series/${encodeURIComponent(seriesId)}/${encodeURIComponent(post.slug)}`:`/posts/${encodeURIComponent(post.slug)}?series=${encodeURIComponent(seriesId)}`;
}
