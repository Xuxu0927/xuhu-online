import {readTextSnapshot} from './file-snapshot';
import {contentPath} from './content';
import matter from './frontmatter';
import {renderPublished} from './published-render';

export type PublishedItem={id:string;type:string;seriesId?:string};
export async function warmPublished(items:PublishedItem[]){
 for(const item of items){
  if(!['chapter','post'].includes(item.type))continue;
  try{
   // Always read the committed snapshot. No draft, form body or old revision is used.
   const {data,content}=matter(readTextSnapshot(contentPath(item.type==='chapter'?'chapters':'posts',item.id)));
   if(data.hidden||item.type==='chapter'&&data.seriesId!==item.seriesId)continue;
   await renderPublished(content,data.title);
  }catch{console.warn('Published article could not be pre-rendered. Will retry on read.');}
 }
}
