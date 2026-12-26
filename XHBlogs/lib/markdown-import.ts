import matter from './frontmatter';
export function parseMarkdownImport(source:string,filename:string){
 if(source.length>1_000_000)throw new Error('Markdown 正文过大，请控制在 100 万字符以内。');
 if(source.includes('\0')||source.includes('\uFFFD'))throw new Error('文件编码不正确，请使用 UTF-8 编码的 Markdown 文件。');
 const normalized=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 let parsed:ReturnType<typeof matter>;
 try{parsed=matter(normalized);}catch{throw new Error('文件头部的 YAML 格式有误，请检查标题、标签等信息。');}
 const {data,content}=parsed;
 const heading=content.match(/^#\s+(.+)$/m)?.[1]?.trim();
 const title=data.title.trim()||heading||filename.replace(/\.(md|markdown)$/i,'');
 if(title.length>300||data.description.length>2000||data.tags.length>50)throw new Error('标题、摘要或标签过长，请精简后再导入。');
 const hasRelativeImages=/!\[[^\]]*\]\(\s*(?!https?:|data:|\/|#)[^)]*\)/i.test(content);
 return {title,content,date:data.date,tags:data.tags,description:data.description,cover:data.cover,mood:data.mood,commentsEnabled:data.commentsEnabled,hasRelativeImages};
}
