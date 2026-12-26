import {cache} from 'react';
import {readCollection} from './content';
import {readPosts} from './posts';
import {resolveSeries,type SeriesRecord} from './series-view';
export const readSeries=cache(function readSeries(){
 const chapters=readPosts('chapters'),legacy=readPosts();
 return readCollection<SeriesRecord>('series').map(record=>resolveSeries([record],[...legacy,...chapters.filter(post=>post.seriesId===record.id)])[0]);
});
