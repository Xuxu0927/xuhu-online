export type ArticlePayload={featured?:boolean;outline?:boolean;pinned?:boolean;hidden?:boolean;id:string;type:'post'|'about'|'chapter';seriesId?:string;title:string;content:string;description:string;date:string;tags:string[];cover:string;mood:string;commentsEnabled:boolean};
export function articlePayload(value:ArticlePayload):ArticlePayload{
 const {id,type,title,content,description,date,tags,cover,mood,commentsEnabled}=value;
 return {id,type,
  ...(type==='post'&&value.featured!==undefined?{featured:value.featured}:{}),
  ...(type==='chapter'&&value.outline!==undefined?{outline:value.outline}:{}),
  ...(value.pinned!==undefined?{pinned:value.pinned}:{}),...(value.hidden!==undefined?{hidden:value.hidden}:{}),title,content,description,date,tags,cover,mood,commentsEnabled,...(type==='chapter'?{seriesId:value.seriesId}:{})};
}
