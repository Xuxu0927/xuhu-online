import {seriesArticleHref} from '@/lib/series-view';
import {readSeries} from '@/lib/series';
import {readPosts} from './../lib/posts';
import type {MetadataRoute} from 'next';
import {readPublicConfig,contentPath} from '@/lib/content';
export const dynamic='force-dynamic';
export default function sitemap():MetadataRoute.Sitemap{
 const base=readPublicConfig().siteUrl.replace(/\/$/,'');
 const entries:MetadataRoute.Sitemap=['','/series','/about','/timeline','/posts','/moments','/photowall','/projects','/friends','/music'].map(route=>({url:base+route}));
 for(const post of readPosts()) entries.push({url:base+'/posts/'+encodeURIComponent(post.slug),...(Number.isFinite(Date.parse(post.date))?{lastModified:new Date(post.date)}:{})});
 for(const series of readSeries()){entries.push({url:`${base}/series/${encodeURIComponent(series.id)}`});for(const post of series.posts)if(post.seriesId)entries.push({url:base+seriesArticleHref(series.id,post),...(Number.isFinite(Date.parse(post.date))?{lastModified:new Date(post.date)}:{})});}
 return entries;
}
